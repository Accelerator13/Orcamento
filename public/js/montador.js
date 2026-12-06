// ==========================================================================
// MONTADOR DE PC
// Escolhe as peças do catálogo por categoria e confere a compatibilidade
// (soquete, tipo de memória, potência da fonte, vídeo integrado).
// ==========================================================================
const SLOTS_MONTADOR = [
  { cat: "cpu", qtd: false },
  { cat: "placa-mae", qtd: false },
  { cat: "memoria", qtd: true },
  { cat: "gpu", qtd: false, opcional: true },
  { cat: "armazenamento", qtd: true },
  { cat: "fonte", qtd: false },
  { cat: "gabinete", qtd: false, opcional: true }
];

// { categoria: { nome, qtd } }
let montagemAtual = {};

function abrirMontador() {
  abrirModal("modal-montador");
  renderizarMontador();
}

function fecharMontador() {
  fecharModal("modal-montador");
}

function limparMontador() {
  montagemAtual = {};
  renderizarMontador();
}

function pecaEscolhida(cat) {
  const escolha = montagemAtual[cat];
  return escolha ? produtoDoCatalogoPorNome(escolha.nome) : null;
}

// Filtro "só compatíveis": esconde peças que dariam erro com o que já foi escolhido
function pecaCompativel(cat, produto) {
  const spec = especificacoesDaPeca(produto);
  const cpu = pecaEscolhida("cpu") && especificacoesDaPeca(pecaEscolhida("cpu"));
  const placa = pecaEscolhida("placa-mae") && especificacoesDaPeca(pecaEscolhida("placa-mae"));
  if (cat === "placa-mae" && cpu && cpu.soquete && spec.soquete) return spec.soquete === cpu.soquete;
  if (cat === "cpu" && placa && placa.soquete && spec.soquete) return spec.soquete === placa.soquete;
  if (cat === "memoria" && placa && placa.memoria && spec.tipo) return spec.tipo === placa.memoria;
  return true;
}

function renderizarMontador() {
  const area = document.getElementById("montador-slots");
  const soCompativeis = document.getElementById("montador-so-compativeis").checked;
  const catalogo = obterCatalogo();
  area.innerHTML = "";

  SLOTS_MONTADOR.forEach(slot => {
    const doTipo = catalogo.filter(p => especificacoesDaPeca(p).categoria === slot.cat);
    const escolha = montagemAtual[slot.cat];
    const opcoes = doTipo.filter(p => !soCompativeis || pecaCompativel(slot.cat, p) || (escolha && escolha.nome === p.nome));

    const bloco = document.createElement("div");
    bloco.className = "montador-slot";
    const idSelect = `montador-${slot.cat}`;
    let html = `<label for="${idSelect}">${escapeHTML(CATEGORIAS_PECA[slot.cat])}${slot.opcional ? " <small>(opcional)</small>" : ""}</label><div class="montador-linha">`;
    if (!doTipo.length) {
      html += `<span class="montador-vazio">Nenhum produto desta categoria no catálogo.</span></div>`;
      bloco.innerHTML = html;
      area.appendChild(bloco);
      return;
    }
    html += `<select id="${idSelect}"><option value="">— Escolher —</option>`;
    opcoes.forEach(p => {
      const est = textoEstoque(p);
      html += `<option value="${escapeHTML(p.nome)}" ${escolha && escolha.nome === p.nome ? "selected" : ""}>${escapeHTML(p.nome)} — R$ ${formatarNumeroBR(p.preco)}${est ? ` (${escapeHTML(est)})` : ""}</option>`;
    });
    html += `</select>`;
    if (slot.qtd) {
      html += `<input type="number" min="1" max="8" step="1" value="${escolha ? escolha.qtd : 1}" class="montador-qtd" aria-label="Quantidade de ${escapeHTML(CATEGORIAS_PECA[slot.cat])}">`;
    }
    html += `</div>`;
    if (soCompativeis && opcoes.length < doTipo.length) {
      html += `<small class="montador-filtro">${doTipo.length - opcoes.length} opção(ões) escondida(s) por incompatibilidade.</small>`;
    }
    bloco.innerHTML = html;

    const select = bloco.querySelector("select");
    const inputQtd = bloco.querySelector(".montador-qtd");
    select.addEventListener("change", () => {
      if (select.value) montagemAtual[slot.cat] = { nome: select.value, qtd: inputQtd ? Math.max(1, parseInt(inputQtd.value, 10) || 1) : 1 };
      else delete montagemAtual[slot.cat];
      renderizarMontador();
    });
    if (inputQtd) {
      inputQtd.addEventListener("input", () => {
        if (montagemAtual[slot.cat]) montagemAtual[slot.cat].qtd = Math.max(1, parseInt(inputQtd.value, 10) || 1);
        atualizarResumoMontador();
      });
    }
    area.appendChild(bloco);
  });
  atualizarResumoMontador();
}

function avisosDaMontagem() {
  const pecas = {};
  SLOTS_MONTADOR.forEach(slot => { pecas[slot.cat] = pecaEscolhida(slot.cat); });
  return verificarCompatibilidade(pecas);
}

function atualizarResumoMontador() {
  const lista = document.getElementById("montador-avisos");
  const temPeca = Object.keys(montagemAtual).length > 0;
  lista.innerHTML = "";
  if (!temPeca) {
    lista.innerHTML = `<li class="aviso">Escolha as peças ao lado. A compatibilidade é conferida automaticamente.</li>`;
  } else {
    const icone = { erro: "⛔", aviso: "⚠️", ok: "✅" };
    avisosDaMontagem().forEach(a => {
      const li = document.createElement("li");
      li.className = a.nivel;
      li.textContent = `${icone[a.nivel]} ${a.texto}`;
      lista.appendChild(li);
    });
  }
  let total = 0;
  for (const [cat, escolha] of Object.entries(montagemAtual)) {
    const p = pecaEscolhida(cat);
    if (p) total += Number(p.preco) * escolha.qtd;
  }
  document.getElementById("montador-total").textContent = formatarMoeda(total);
}

function itensDaMontagem() {
  return SLOTS_MONTADOR
    .filter(slot => montagemAtual[slot.cat] && pecaEscolhida(slot.cat))
    .map(slot => ({ nome: montagemAtual[slot.cat].nome, qtd: montagemAtual[slot.cat].qtd }));
}

function adicionarMontagemAoOrcamento() {
  const itens = itensDaMontagem();
  if (!itens.length) { alert("Escolha ao menos uma peça."); return; }
  const erros = avisosDaMontagem().filter(a => a.nivel === "erro");
  if (erros.length && !confirm(`Atenção, há ${erros.length} incompatibilidade(s):\n\n• ${erros.map(e => e.texto).join("\n• ")}\n\nAdicionar ao orçamento mesmo assim?`)) return;
  adicionarItensAoOrcamento(itens);
  fecharMontador();
}

function salvarMontagemComoKit() {
  const cpu = pecaEscolhida("cpu");
  const gpu = pecaEscolhida("gpu");
  const sugestao = cpu ? `PC ${cpu.nome.replace(/^processador\s*/i, "").split(" ").slice(0, 4).join(" ")}${gpu ? " + " + (gpu.nome.match(/(rtx|gtx|rx|arc)\s*\w+/i) || [""])[0] : ""}` : "";
  if (salvarItensComoKit(itensDaMontagem(), sugestao)) alert("Kit salvo! Ele aparece no botão 📦 Kits prontos.");
}
