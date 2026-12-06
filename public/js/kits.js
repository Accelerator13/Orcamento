// ==========================================================================
// KITS PRONTOS
// Conjuntos de itens adicionados com um clique ("PC Office", "Upgrade SSD"...).
// Os preços vêm sempre do catálogo atual, então o kit nunca fica com preço velho.
// ==========================================================================
const KITS_PADRAO = [
  {
    nome: "Upgrade: SSD 1TB + 16GB RAM",
    itens: [
      { nome: "SSD Kingston NV2 1TB NVMe M.2", qtd: 1 },
      { nome: "Memória RAM Kingston Fury Beast 16GB DDR4 3200MHz", qtd: 1 }
    ]
  },
  {
    nome: "PC Office (Ryzen 5 5600G)",
    itens: [
      { nome: "Processador AMD Ryzen 5 5600G 3.9GHz", qtd: 1 },
      { nome: "Memória RAM Kingston Fury Beast 8GB DDR4 3200MHz", qtd: 2 },
      { nome: "SSD Kingston NV2 500GB NVMe M.2", qtd: 1 }
    ]
  },
  {
    nome: "PC Gamer de entrada (RTX 3060)",
    itens: [
      { nome: "Processador AMD Ryzen 7 5700X 3.4GHz", qtd: 1 },
      { nome: "Placa de Vídeo NVIDIA RTX 3060 12GB", qtd: 1 },
      { nome: "Memória RAM Kingston Fury Beast 16GB DDR4 3200MHz", qtd: 1 },
      { nome: "SSD Kingston NV2 1TB NVMe M.2", qtd: 1 },
      { nome: "Fonte XPG Core Reactor 850W 80 Plus Gold Modular", qtd: 1 }
    ]
  }
];

function kitValido(k) {
  return k && typeof k.nome === "string" && k.nome.trim() && Array.isArray(k.itens) && k.itens.length > 0;
}

function obterKits() {
  if (lerTexto("app_kits") === null) {
    escreverArmazenamento("app_kits", KITS_PADRAO);
    return KITS_PADRAO.map(k => ({ ...k, itens: k.itens.map(i => ({ ...i })) }));
  }
  const kits = lerArmazenamento("app_kits", []);
  return Array.isArray(kits) ? kits.filter(kitValido) : [];
}

function salvarKits(kits) {
  escreverArmazenamento("app_kits", kits);
}

function produtoDoCatalogoPorNome(nome) {
  const alvo = String(nome || "").trim().toLowerCase();
  return obterCatalogo().find(p => p.nome.trim().toLowerCase() === alvo) || null;
}

// Preço do item no catálogo de hoje (ou o valor guardado no kit, se o produto saiu do catálogo)
function precoAtualDoItem(item) {
  const p = produtoDoCatalogoPorNome(item.nome);
  if (p) return Number(p.preco) || 0;
  return lerMoedaBR(item.valor);
}

function totalDoKit(kit) {
  return kit.itens.reduce((soma, i) => soma + precoAtualDoItem(i) * (parseFloat(i.qtd) || 1), 0);
}

// Linha vazia (sem nome e sem valor) é reaproveitada em vez de sobrar no orçamento
function removerLinhasVazias() {
  document.querySelectorAll("#tabela-produtos tr").forEach(linha => {
    const nome = linha.querySelector(".prod-nome").textContent.trim();
    const valor = lerMoedaBR(linha.querySelector(".valor-unitario").value);
    if (!nome && !valor && !linha.querySelector(".prod-obs").value.trim()) linha.remove();
  });
}

// Adiciona itens ao orçamento usando preço/custo/estoque do catálogo atual
function adicionarItensAoOrcamento(itens) {
  carregandoRascunho = true;
  let faltando = 0;
  try {
    removerLinhasVazias();
    itens.forEach(item => {
      const qtd = parseFloat(item.qtd) || 1;
      const p = produtoDoCatalogoPorNome(item.nome);
      if (!p) faltando++;
      const preco = p ? Number(p.preco) : lerMoedaBR(item.valor);
      const estoque = p ? lerEstoque(p) : null;
      const obs = item.obs || (estoque === null ? "" : estoque >= qtd ? "Pronta entrega" : "Sob encomenda");
      adicionarNovaLinha(p ? p.nome : item.nome, qtd, formatarNumeroBR(preco), obs, p ? p.custo : item.custo);
    });
    if (!document.querySelector("#tabela-produtos tr")) adicionarNovaLinha();
  } finally {
    carregandoRascunho = false;
  }
  calcular();
  return faltando;
}

function adicionarKitAoOrcamento(indice) {
  const kit = obterKits()[indice];
  if (!kit) return;
  fecharMenuKits();
  const faltando = adicionarItensAoOrcamento(kit.itens);
  if (faltando) alert(`${faltando} item(ns) do kit não estão mais no catálogo e entraram com o último preço salvo. Confira!`);
}

function salvarItensComoKit(itens, nomeSugerido) {
  if (!itens.length) { alert("Não há itens com descrição para salvar como kit."); return false; }
  const nome = (prompt("Nome do kit (ex.: PC Gamer RTX 4060):", nomeSugerido || "") || "").trim();
  if (!nome) return false;
  const kits = obterKits();
  const existente = kits.findIndex(k => k.nome.toLowerCase() === nome.toLowerCase());
  if (existente >= 0 && !confirm(`Já existe um kit "${kits[existente].nome}". Substituir?`)) return false;
  const kit = { nome, itens };
  if (existente >= 0) kits[existente] = kit; else kits.push(kit);
  salvarKits(kits);
  return true;
}

function itensDoOrcamentoAtual() {
  const itens = [];
  document.querySelectorAll("#tabela-produtos tr").forEach(linha => {
    const nome = linha.querySelector(".prod-nome").textContent.trim();
    if (!nome) return;
    itens.push({
      nome,
      qtd: parseFloat(linha.querySelector(".qtd-input").value) || 1,
      valor: linha.querySelector(".valor-unitario").value
    });
  });
  return itens;
}

function salvarOrcamentoComoKit() {
  if (salvarItensComoKit(itensDoOrcamentoAtual())) renderizarMenuKits();
}

function removerKit(indice) {
  const kits = obterKits();
  if (!kits[indice] || !confirm(`Excluir o kit "${kits[indice].nome}"?`)) return;
  kits.splice(indice, 1);
  salvarKits(kits);
  renderizarMenuKits();
}

function renderizarMenuKits() {
  const menu = document.getElementById("menu-kits");
  const kits = obterKits();
  menu.innerHTML = "";
  if (!kits.length) {
    menu.innerHTML = `<p class="menu-kits-vazio">Nenhum kit salvo ainda.</p>`;
  }
  kits.forEach((kit, i) => {
    const linha = document.createElement("div");
    linha.className = "menu-kit-item";
    linha.innerHTML = `
      <button type="button" class="menu-kit-usar" role="menuitem">
        <strong>${escapeHTML(kit.nome)}</strong>
        <small>${kit.itens.length} itens · ${formatarMoeda(totalDoKit(kit))}</small>
      </button>
      <button type="button" class="menu-kit-remover" aria-label="Excluir kit ${escapeHTML(kit.nome)}" title="Excluir kit">✕</button>`;
    linha.querySelector(".menu-kit-usar").addEventListener("click", () => adicionarKitAoOrcamento(i));
    linha.querySelector(".menu-kit-remover").addEventListener("click", (e) => { e.stopPropagation(); removerKit(i); });
    menu.appendChild(linha);
  });
  const salvar = document.createElement("button");
  salvar.type = "button";
  salvar.className = "menu-kit-salvar";
  salvar.textContent = "💾 Salvar itens do orçamento como kit";
  salvar.addEventListener("click", salvarOrcamentoComoKit);
  menu.appendChild(salvar);
}

function alternarMenuKits() {
  const menu = document.getElementById("menu-kits");
  if (menu.style.display === "block") { fecharMenuKits(); return; }
  renderizarMenuKits();
  menu.style.display = "block";
  document.getElementById("btn-kits").setAttribute("aria-expanded", "true");
}

function fecharMenuKits() {
  document.getElementById("menu-kits").style.display = "none";
  document.getElementById("btn-kits").setAttribute("aria-expanded", "false");
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".kits-wrapper")) fecharMenuKits();
});
