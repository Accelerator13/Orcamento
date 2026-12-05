// ==========================================================================
// CONFIGURAÇÕES E DADOS PADRÃO
// ==========================================================================
const CATALOGO_PADRAO = [
  { nome: "SSD Kingston NV2 1TB NVMe M.2", preco: "389.90" },
  { nome: "SSD Kingston NV2 500GB NVMe M.2", preco: "249.00" },
  { nome: "Memória RAM Kingston Fury Beast 8GB DDR4 3200MHz", preco: "179.00" },
  { nome: "Memória RAM Kingston Fury Beast 16GB DDR4 3200MHz", preco: "320.00" },
  { nome: "Processador AMD Ryzen 5 5600G 3.9GHz", preco: "890.00" },
  { nome: "Processador AMD Ryzen 7 5700X 3.4GHz", preco: "1250.00" },
  { nome: "Placa de Vídeo NVIDIA RTX 3060 12GB", preco: "1999.00" },
  { nome: "Placa de Vídeo NVIDIA RTX 4060 8GB", preco: "2250.00" },
  { nome: "Fonte XPG Core Reactor 850W 80 Plus Gold Modular", preco: "649.00" }
];

const OPCOES_PAGAMENTO = {
  "vista":    { acrescimo: 0.00, texto: "Pagamento único sem acréscimo", parcelas: 1 },
  "2x_sem":   { acrescimo: 0.00, texto: "sem juros", parcelas: 2 },
  "3x_sem":   { acrescimo: 0.00, texto: "sem juros", parcelas: 3 },
  "6x_juros": { acrescimo: 0.05, texto: "c/ acréscimo", parcelas: 6 },
  "10x_juros":{ acrescimo: 0.08, texto: "c/ acréscimo", parcelas: 10 },
  "boleto":   { acrescimo: 0.00, texto: "Pagamento único sem acréscimo", parcelas: 1 },
  "outro":    { acrescimo: 0.00, texto: "", parcelas: 1 }
};

const LIMITE_DESCONTO = 0.20; // 20%
const STATUS = { PENDENTE: "🟡 Pendente", APROVADO: "🟢 Aprovado", CANCELADO: "🔴 Cancelado" };
const CAMPOS_LOJA = ["header-endereco", "header-telefone", "header-site"];

// Texto padrão das observações (lido do HTML antes de qualquer rascunho ser carregado)
const OBS_PADRAO = document.getElementById("obs-gerais").value;

let divAtivaAutocompletar = null;
let controleBuscaCNPJ = null;
let ultimoCnpjBuscado = "";
// Enquanto um rascunho está sendo montado na tela, calcular() não roda a cada
// linha. Antes, ao restaurar um orçamento com desconto em R$, o desconto era
// comparado com o subtotal parcial (só da 1ª linha), disparava o alerta de
// 20% e era reduzido sem querer.
let carregandoRascunho = false;

// ==========================================================================
// UTILITÁRIOS
// ==========================================================================
function lerArmazenamento(chave, fallback) {
  try {
    const valor = localStorage.getItem(chave);
    return valor ? JSON.parse(valor) : fallback;
  } catch (erro) {
    console.error(`Dados inválidos em ${chave}. Usando valor padrão.`, erro);
    return fallback;
  }
}

function escreverArmazenamento(chave, valor) {
  try {
    localStorage.setItem(chave, typeof valor === "string" ? valor : JSON.stringify(valor));
    return true;
  } catch (erro) {
    console.error(`Não foi possível salvar ${chave}.`, erro);
    return false;
  }
}

function lerTexto(chave) {
  try { return localStorage.getItem(chave); } catch { return null; }
}

function removerArmazenamento(chave) {
  try { localStorage.removeItem(chave); } catch { /* ignora */ }
}

// Evita injeção de HTML/script quando nomes de produtos, clientes ou itens
// importados de um backup .json (ou digitados com caracteres como < > " )
// são inseridos na página via innerHTML.
function escapeHTML(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatarMoeda(numero) {
  return (Number(numero) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarNumeroBR(numero) {
  return (Number(numero) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// "R$ 1.234,56" / "1.234,56" → 1234.56
function lerMoedaBR(texto) {
  const limpo = String(texto ?? '').replace(/[^\d,]/g, '').replace(',', '.');
  return parseFloat(limpo) || 0;
}

function arredondar(valor) {
  return Math.round(valor * 100) / 100;
}

function somenteDigitos(valor) {
  return String(valor ?? '').replace(/\D/g, '');
}

// Monta o número no formato que o WhatsApp espera (55 + DDD + número).
// Retorna "" se o número não parecer válido.
function normalizarTelefone(valor) {
  let d = somenteDigitos(valor).replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return (d.length === 12 || d.length === 13) && d.startsWith("55") ? d : "";
}

function abrirWhatsApp(telefone, mensagem) {
  const numero = normalizarTelefone(telefone);
  const base = numero ? `https://api.whatsapp.com/send?phone=${numero}&text=` : `https://api.whatsapp.com/send?text=`;
  window.open(base + encodeURIComponent(mensagem), '_blank', 'noopener');
}

// ==========================================================================
// CATÁLOGO E CRM (DADOS)
// ==========================================================================
function produtoValido(p) {
  return p && typeof p.nome === "string" && p.nome.trim() !== "";
}

function obterCatalogo() {
  if (lerTexto("app_catalogo_prod") === null) {
    escreverArmazenamento("app_catalogo_prod", CATALOGO_PADRAO);
    return CATALOGO_PADRAO.map(p => ({ ...p }));
  }
  const catalogo = lerArmazenamento("app_catalogo_prod", null);
  return Array.isArray(catalogo) ? catalogo.filter(produtoValido) : CATALOGO_PADRAO.map(p => ({ ...p }));
}

function salvarCatalogo(cat) {
  escreverArmazenamento("app_catalogo_prod", cat);
}

function clienteValido(c) {
  return c && typeof c.cnpj === "string" && typeof c.nome === "string";
}

function obterClientes() {
  const clientes = lerArmazenamento("app_clientes_crm", []);
  return Array.isArray(clientes) ? clientes.filter(clienteValido) : [];
}

function salvarClientes(clientes) {
  escreverArmazenamento("app_clientes_crm", clientes);
}

function buscarClientePorCNPJ(cnpj) {
  const digitos = somenteDigitos(cnpj);
  if (!digitos) return null;
  return obterClientes().find(c => somenteDigitos(c.cnpj) === digitos) || null;
}

function salvarClienteNoCRM(cnpj, nome, whats) {
  cnpj = String(cnpj || "").trim();
  nome = String(nome || "").trim();
  if (!cnpj || !nome) return;
  const clientes = obterClientes();
  const cnpjLimpo = somenteDigitos(cnpj);
  const cnpjFormatado = cnpjLimpo.length === 14 ? formatarCNPJ(cnpjLimpo) : cnpj;
  const index = clientes.findIndex(c => somenteDigitos(c.cnpj) === cnpjLimpo);

  if (index >= 0) {
    clientes[index].nome = nome;
    clientes[index].cnpj = cnpjFormatado;
    if (whats) clientes[index].whats = whats;
  } else {
    const novo = { cnpj: cnpjFormatado, nome };
    if (whats) novo.whats = whats;
    clientes.push(novo);
  }
  salvarClientes(clientes);
}

// ==========================================================================
// CÁLCULO GERAL E TRAVA DE DESCONTO DE 20%
// ==========================================================================
function calcular() {
  if (carregandoRascunho) return;

  const linhas = document.querySelectorAll("#tabela-produtos tr");
  let subtotalGeral = 0;

  linhas.forEach(linha => {
    const inputQtd = linha.querySelector(".qtd-input");
    const inputValor = linha.querySelector(".valor-unitario");
    const inputObs = linha.querySelector(".prod-obs");
    const celulaSubtotal = linha.querySelector(".subtotal-cell");

    linha.classList.toggle("linha-encomenda", !!(inputObs && /encomenda/i.test(inputObs.value)));

    if (inputQtd && inputValor && celulaSubtotal) {
      let qtd = parseFloat(inputQtd.value) || 0;
      if (qtd < 0) { qtd = 0; inputQtd.value = 0; }
      const subtotalItem = arredondar(qtd * lerMoedaBR(inputValor.value));
      subtotalGeral += subtotalItem;
      celulaSubtotal.textContent = formatarMoeda(subtotalItem);
    }
  });
  subtotalGeral = arredondar(subtotalGeral);

  document.getElementById("subtotal-display").textContent = formatarMoeda(subtotalGeral);

  const tipoDesconto = document.getElementById("tipo-desconto").value;
  const inputValorDesconto = document.getElementById("valor-desconto");
  let valorDescontoDigitado = parseFloat(String(inputValorDesconto.value).replace(',', '.')) || 0;
  let totalDesconto = 0;

  if (valorDescontoDigitado < 0) { valorDescontoDigitado = 0; inputValorDesconto.value = 0; }

  if (tipoDesconto === "porcento") {
    const limitePct = LIMITE_DESCONTO * 100;
    if (valorDescontoDigitado > limitePct) {
      alert(`Limite máximo de desconto: ${limitePct}%!`);
      valorDescontoDigitado = limitePct;
      inputValorDesconto.value = limitePct;
    }
    totalDesconto = arredondar(subtotalGeral * (valorDescontoDigitado / 100));
  } else if (tipoDesconto === "reais") {
    const limiteEmReais = arredondar(subtotalGeral * LIMITE_DESCONTO);
    if (valorDescontoDigitado > limiteEmReais) {
      if (subtotalGeral > 0) alert(`Limite máximo de desconto atingido (20% do subtotal = ${formatarMoeda(limiteEmReais)})!`);
      else alert("Adicione itens com valor antes de aplicar desconto.");
      valorDescontoDigitado = limiteEmReais;
      inputValorDesconto.value = limiteEmReais.toFixed(2);
    }
    totalDesconto = arredondar(valorDescontoDigitado);
  }

  const rowDesconto = document.getElementById("row-desconto");
  if (totalDesconto > 0) {
    rowDesconto.style.display = "";
    document.getElementById("desconto-display").textContent = "– " + formatarMoeda(totalDesconto);
  } else {
    rowDesconto.style.display = "none";
  }

  let totalGeral = subtotalGeral - totalDesconto;
  const selectPag = document.getElementById("cond-pag");
  if (!OPCOES_PAGAMENTO[selectPag.value]) selectPag.value = "vista";
  const config = OPCOES_PAGAMENTO[selectPag.value];
  const areaParcelas = document.getElementById("parcelas-detalhe");

  if (config.acrescimo > 0) totalGeral = totalGeral * (1 + config.acrescimo);
  totalGeral = arredondar(totalGeral);

  if (config.parcelas === 1) {
    areaParcelas.textContent = config.texto;
  } else {
    areaParcelas.textContent = `${config.parcelas}x de ${formatarMoeda(totalGeral / config.parcelas)} ${config.texto}`;
  }

  document.getElementById("total-display").textContent = formatarMoeda(totalGeral);
  salvarEstadoAtualNoLocalStorage();
}

function aplicarMascaraDinheiro(input) {
  let valor = somenteDigitos(input.value).slice(0, 12);
  if (valor === "") valor = "0";
  input.value = formatarNumeroBR(parseInt(valor, 10) / 100);
}

// ==========================================================================
// AUTOCOMPLETAR PRODUTOS DO CATÁLOGO
// ==========================================================================
function esconderAutocompletar() {
  document.getElementById("autocomplete-list").style.display = "none";
}

function gerenciarAutocompletar(divEditavel) {
  divAtivaAutocompletar = divEditavel;
  const texto = divEditavel.textContent.trim().toLowerCase();
  const listaSugestoes = document.getElementById("autocomplete-list");
  if (!texto) { esconderAutocompletar(); return; }

  const filtrados = obterCatalogo().filter(p => p.nome.toLowerCase().includes(texto));
  if (filtrados.length === 0) { esconderAutocompletar(); return; }

  listaSugestoes.innerHTML = "";
  filtrados.forEach(produto => {
    const item = document.createElement("div");
    item.className = "autocomplete-item";
    item.innerHTML = `<span>${escapeHTML(produto.nome)}</span> <strong>R$ ${formatarNumeroBR(produto.preco)}</strong>`;

    // mousedown (e não click) para o item ser escolhido antes do campo perder o foco
    item.addEventListener("mousedown", (e) => {
      e.preventDefault();
      divEditavel.textContent = produto.nome;
      const inputPreco = divEditavel.closest("tr").querySelector(".valor-unitario");
      inputPreco.value = formatarNumeroBR(produto.preco);
      esconderAutocompletar();
      calcular();
    });
    listaSugestoes.appendChild(item);
  });

  const rect = divEditavel.getBoundingClientRect();
  listaSugestoes.style.left = `${rect.left + window.scrollX}px`;
  listaSugestoes.style.top = `${rect.bottom + window.scrollY}px`;
  listaSugestoes.style.width = `${rect.width}px`;
  listaSugestoes.style.display = "block";
}

// ==========================================================================
// AUTOCOMPLETAR CRM CLIENTES
// ==========================================================================
function preencherCliente(c) {
  document.getElementById("cliente-cnpj").value = c.cnpj;
  document.getElementById("cliente-nome").value = c.nome;
  if (c.whats) document.getElementById("cliente-whats").value = c.whats;
  ultimoCnpjBuscado = somenteDigitos(c.cnpj);
  document.getElementById("crm-suggest-list").style.display = "none";
  calcular();
}

document.getElementById("cliente-cnpj").addEventListener("input", function() {
  // O campo só aceita números (a máscara remove o resto), então a busca é
  // feita pelos dígitos — funciona com CNPJ salvo com ou sem pontuação.
  const digitos = somenteDigitos(this.value);
  const crmBox = document.getElementById("crm-suggest-list");
  if (!digitos || digitos.length === 14) { crmBox.style.display = "none"; return; }

  const filtrados = obterClientes().filter(c => somenteDigitos(c.cnpj).includes(digitos)).slice(0, 20);
  if (filtrados.length === 0) { crmBox.style.display = "none"; return; }

  crmBox.innerHTML = "";
  filtrados.forEach(c => {
    const item = document.createElement("div");
    item.className = "autocomplete-item";
    item.innerHTML = `<span><strong>${escapeHTML(c.cnpj)}</strong> - ${escapeHTML(c.nome)}</span>`;
    item.addEventListener("mousedown", (e) => { e.preventDefault(); preencherCliente(c); });
    crmBox.appendChild(item);
  });
  crmBox.style.display = "block";
});

document.addEventListener("click", (e) => {
  if (e.target !== divAtivaAutocompletar && !e.target.closest("#autocomplete-list")) {
    esconderAutocompletar();
  }
  if (!e.target.closest("#cliente-cnpj") && !e.target.closest("#crm-suggest-list")) {
    document.getElementById("crm-suggest-list").style.display = "none";
  }
});

// ==========================================================================
// LINHAS DE PRODUTO
// ==========================================================================
function adicionarNovaLinha(nome = "", qtd = 1, valor = "0,00", obs = "") {
  const tbody = document.getElementById("tabela-produtos");
  const novaLinha = document.createElement("tr");

  novaLinha.innerHTML = `
    <td><div contenteditable="true" class="prod-nome" role="textbox" aria-label="Descrição do produto" data-placeholder="Descrição do produto">${escapeHTML(nome)}</div></td>
    <td class="center"><input type="number" class="center qtd-input" aria-label="Quantidade" value="${escapeHTML(qtd)}" min="1" step="1" style="width: 50px;" /></td>
    <td class="right"><input type="text" class="right valor-unitario" aria-label="Valor unitário" inputmode="numeric" value="${escapeHTML(valor)}" style="width: 90px;" /></td>
    <td><input type="text" class="prod-obs" aria-label="Observação do item" placeholder="Ex: sob encomenda..." value="${escapeHTML(obs)}" /></td>
    <td class="right subtotal-cell" style="color: #2b6cb0; font-weight: 600;">R$ 0,00</td>
    <td class="center no-print">
      <div class="action-buttons">
        <button type="button" class="btn-order" onclick="moverLinha(this, -1)" title="Mover item para cima" aria-label="Mover item para cima">▲</button>
        <button type="button" class="btn-order" onclick="moverLinha(this, 1)" title="Mover item para baixo" aria-label="Mover item para baixo">▼</button>
        <button type="button" class="btn-remove" title="Remover item" aria-label="Remover item">✕</button>
      </div>
    </td>
  `;

  const divNome = novaLinha.querySelector(".prod-nome");
  divNome.addEventListener("input", () => { gerenciarAutocompletar(divNome); calcular(); });
  // Enter não deve criar quebra de linha dentro do nome (ela some ao salvar)
  divNome.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); esconderAutocompletar(); divNome.blur(); }
    if (e.key === "Escape") esconderAutocompletar();
  });
  // Ao colar, mantém só o texto (sem formatação, imagens ou HTML de outro site)
  divNome.addEventListener("paste", (e) => {
    e.preventDefault();
    const texto = (e.clipboardData || window.clipboardData).getData("text").replace(/\s+/g, " ");
    document.execCommand("insertText", false, texto);
  });

  const inputPreco = novaLinha.querySelector(".valor-unitario");
  inputPreco.addEventListener("input", () => { aplicarMascaraDinheiro(inputPreco); calcular(); });

  novaLinha.querySelector(".qtd-input").addEventListener("input", calcular);
  novaLinha.querySelector(".prod-obs").addEventListener("input", calcular);
  novaLinha.querySelector(".btn-remove").addEventListener("click", () => {
    if (document.querySelectorAll("#tabela-produtos tr").length > 1) { novaLinha.remove(); esconderAutocompletar(); calcular(); }
    else alert("O orçamento precisa de ao menos 1 item.");
  });

  tbody.appendChild(novaLinha);
  calcular();
  return novaLinha;
}

function moverLinha(btn, direcao) {
  const row = btn.closest("tr");
  if (direcao === -1 && row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
  if (direcao === 1 && row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
  calcular();
}

// ==========================================================================
// CNPJ: MÁSCARA, VALIDAÇÃO E BUSCA NA BRASIL API
// ==========================================================================
// Formata o CNPJ digitado como 00.000.000/0000-00, sem travar o cursor.
function formatarCNPJ(valor) {
  const digitos = somenteDigitos(valor).slice(0, 14);
  return digitos
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

// Confere os dígitos verificadores do CNPJ (evita consultar a API com CNPJ digitado errado)
function cnpjValido(valor) {
  const c = somenteDigitos(valor);
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const calcDV = (base) => {
    let soma = 0, peso = base.length - 7;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * peso--;
      if (peso < 2) peso = 9;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const dv1 = calcDV(c.slice(0, 12));
  const dv2 = calcDV(c.slice(0, 12) + dv1);
  return c.endsWith(`${dv1}${dv2}`);
}

function pararIndicadorBusca() {
  const campoCnpj = document.getElementById("cliente-cnpj");
  document.getElementById("cnpj-spinner").style.display = "none";
  campoCnpj.classList.remove("campo-buscando");
  document.getElementById("cliente-nome").placeholder = "Razão Social / Nome";
}

function buscarCNPJ() {
  const campoCnpj = document.getElementById("cliente-cnpj");
  const posicaoCursor = campoCnpj.selectionStart;
  const tamanhoAntes = campoCnpj.value.length;
  campoCnpj.value = formatarCNPJ(campoCnpj.value);
  const diferenca = campoCnpj.value.length - tamanhoAntes;
  if (document.activeElement === campoCnpj && posicaoCursor !== null) {
    const pos = Math.max(0, posicaoCursor + diferenca);
    campoCnpj.setSelectionRange(pos, pos);
  }

  const cnpj = somenteDigitos(campoCnpj.value);
  const campoNome = document.getElementById("cliente-nome");

  campoCnpj.classList.remove("campo-invalido");
  campoCnpj.removeAttribute("aria-invalid");
  campoCnpj.title = "";

  if (cnpj.length !== 14) {
    ultimoCnpjBuscado = "";
    if (controleBuscaCNPJ) {
      controleBuscaCNPJ.abort();
      controleBuscaCNPJ = null;
      pararIndicadorBusca();
    }
    return;
  }

  // Mesmo CNPJ já consultado: não consulta de novo (nem apaga o nome editado)
  if (cnpj === ultimoCnpjBuscado) return;

  if (!cnpjValido(cnpj)) {
    campoCnpj.classList.add("campo-invalido");
    campoCnpj.setAttribute("aria-invalid", "true");
    campoCnpj.title = "CNPJ inválido — confira os números digitados.";
    return;
  }

  ultimoCnpjBuscado = cnpj;

  // Cliente já cadastrado no CRM: preenche na hora, sem depender da internet
  const clienteSalvo = buscarClientePorCNPJ(cnpj);
  if (clienteSalvo) {
    preencherCliente(clienteSalvo);
    return;
  }

  if (controleBuscaCNPJ) controleBuscaCNPJ.abort();
  document.getElementById("cnpj-spinner").style.display = "block";
  campoCnpj.classList.add("campo-buscando");
  // O nome que já estava no campo não é apagado; só mostramos o aviso no placeholder
  campoNome.placeholder = "Buscando dados na Receita Federal...";

  const controleBuscaAtual = new AbortController();
  controleBuscaCNPJ = controleBuscaAtual;
  let expirou = false;
  const timeoutId = setTimeout(() => { expirou = true; controleBuscaAtual.abort(); }, 8000);

  fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { signal: controleBuscaAtual.signal })
    .then(res => {
      if (res.status === 404) throw new Error("nao-encontrado");
      if (!res.ok) throw new Error("falha");
      return res.json();
    })
    .then(data => {
      if (controleBuscaCNPJ !== controleBuscaAtual) return;
      const razao = data.razao_social || data.nome_fantasia || "";
      if (razao) {
        campoNome.value = razao;
        salvarClienteNoCRM(campoCnpj.value, razao, document.getElementById("cliente-whats").value.trim());
      }
      calcular();
    })
    .catch((erro) => {
      if (controleBuscaCNPJ !== controleBuscaAtual) return;
      if (controleBuscaAtual.signal.aborted && !expirou) return; // cancelado porque o usuário mudou o CNPJ
      ultimoCnpjBuscado = ""; // permite tentar de novo
      if (erro.message === "nao-encontrado") {
        alert("CNPJ não encontrado na Receita Federal. Insira os dados do cliente manualmente.");
      } else {
        alert("Não foi possível consultar o CNPJ agora (sem internet ou serviço fora do ar). Insira os dados do cliente manualmente.");
      }
    })
    .finally(() => {
      clearTimeout(timeoutId);
      if (controleBuscaCNPJ !== controleBuscaAtual) return;
      controleBuscaCNPJ = null;
      pararIndicadorBusca();
    });
}

// ==========================================================================
// RASCUNHO ATUAL, NUMERAÇÃO E HISTÓRICO
// ==========================================================================
function valorCampo(id) {
  const el = document.getElementById(id);
  return el ? el.value : "";
}

function definirCampo(id, valor) {
  const el = document.getElementById(id);
  if (el) el.value = valor;
}

function salvarDadosDaLoja() {
  const loja = {};
  CAMPOS_LOJA.forEach(id => { loja[id] = valorCampo(id); });
  escreverArmazenamento("orc_dados_loja", loja);
}

function carregarDadosDaLoja() {
  const loja = lerArmazenamento("orc_dados_loja", null);
  if (!loja || typeof loja !== "object") return;
  CAMPOS_LOJA.forEach(id => { if (typeof loja[id] === "string") definirCampo(id, loja[id]); });
}

function salvarEstadoAtualNoLocalStorage() {
  if (carregandoRascunho) return;
  const itens = [];
  document.querySelectorAll("#tabela-produtos tr").forEach(linha => {
    const nome = linha.querySelector(".prod-nome").textContent.trim();
    const qtd = linha.querySelector(".qtd-input").value;
    const valor = linha.querySelector(".valor-unitario").value;
    const obs = linha.querySelector(".prod-obs").value;
    if (nome || obs || valor !== "0,00" || qtd !== "1") itens.push({ nome, qtd, valor, obs });
  });

  const rascunho = {
    numero: document.getElementById("num-orcamento").textContent,
    cnpj: valorCampo("cliente-cnpj"),
    nome: valorCampo("cliente-nome"),
    whatsCliente: valorCampo("cliente-whats"),
    whatsVendedor: valorCampo("vendedor-whats"),
    vendedor: valorCampo("responsavel-nome"),
    tipoDesconto: valorCampo("tipo-desconto"),
    valorDesconto: valorCampo("valor-desconto"),
    condPag: valorCampo("cond-pag"),
    prevEntrega: valorCampo("prev-entrega"),
    obsGerais: valorCampo("obs-gerais"),
    linkPagamento: valorCampo("link-pagamento-input"),
    itens
  };
  escreverArmazenamento("orc_rascunho_atual", rascunho);
}

function numeroDoOrcamento(texto) {
  const n = parseInt(String(texto ?? '').replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
}

function formatarNumeroOrcamento(n) {
  return "ORC-" + String(n).padStart(3, '0');
}

// Próximo número livre: nunca repete um código que já está no histórico
function obterProximoNumero() {
  const historico = obterHistorico();
  const maiorNoHistorico = historico.reduce((max, o) => Math.max(max, numeroDoOrcamento(o.numero)), 0);
  const salvo = numeroDoOrcamento(lerTexto("proximo_numero_orc"));
  return formatarNumeroOrcamento(Math.max(maiorNoHistorico + 1, salvo, 1));
}

function carregarRascunho() {
  const rascunho = lerArmazenamento("orc_rascunho_atual", null);
  const tbody = document.getElementById("tabela-produtos");

  if (!rascunho || typeof rascunho !== "object") {
    document.getElementById("num-orcamento").textContent = obterProximoNumero();
    tbody.innerHTML = "";
    adicionarNovaLinha();
    return;
  }

  carregandoRascunho = true;
  try {
    document.getElementById("num-orcamento").textContent = rascunho.numero || obterProximoNumero();
    definirCampo("cliente-cnpj", rascunho.cnpj || "");
    definirCampo("cliente-nome", rascunho.nome || "");
    definirCampo("cliente-whats", rascunho.whatsCliente || "");
    definirCampo("vendedor-whats", rascunho.whatsVendedor || "");
    definirCampo("responsavel-nome", rascunho.vendedor || "");
    definirCampo("tipo-desconto", rascunho.tipoDesconto || "nenhum");
    if (!valorCampo("tipo-desconto")) definirCampo("tipo-desconto", "nenhum");
    definirCampo("valor-desconto", rascunho.valorDesconto || "0");
    definirCampo("cond-pag", rascunho.condPag || "vista");
    if (!valorCampo("cond-pag")) definirCampo("cond-pag", "vista");
    definirCampo("prev-entrega", rascunho.prevEntrega || "Imediato");
    definirCampo("obs-gerais", typeof rascunho.obsGerais === "string" ? rascunho.obsGerais : OBS_PADRAO);
    definirCampo("link-pagamento-input", rascunho.linkPagamento || "");
    ultimoCnpjBuscado = somenteDigitos(rascunho.cnpj);

    tbody.innerHTML = "";
<<<<<<< HEAD
    const itens = (Array.isArray(rascunho.itens) ? rascunho.itens : []).filter(i => i && typeof i === "object");
    if (itens.length > 0) {
      itens.forEach(i => adicionarNovaLinha(String(i.nome ?? ""), i.qtd || 1, String(i.valor ?? "0,00"), String(i.obs ?? "")));
=======
    const itens = Array.isArray(rascunho.itens) ? rascunho.itens : [];
    if (itens.length > 0) {
      itens.forEach(i => adicionarNovaLinha(i.nome || "", i.qtd || 1, i.valor || "0,00", i.obs || ""));
>>>>>>> 6a2b1f8bd755708df6f81c5477e99dd929b901b9
    } else {
      adicionarNovaLinha();
    }
  } finally {
    carregandoRascunho = false;
  }
  calcular();
}

function obterHistorico() {
  const historico = lerArmazenamento("orc_historico", []);
  return Array.isArray(historico) ? historico.filter(o => o && typeof o === "object") : [];
}

function salvarHistorico(historico) {
  return escreverArmazenamento("orc_historico", historico);
}

function salvarEImprimir() {
  // Garante que o rascunho salvo tem TUDO o que está na tela agora
  // (antes, campos como nome do cliente digitado à mão podiam ficar de fora).
  calcular();

  const linhasPreenchidas = Array.from(document.querySelectorAll("#tabela-produtos .prod-nome"))
    .filter(div => div.textContent.trim());
  if (linhasPreenchidas.length === 0 &&
      !confirm("Nenhum item foi descrito neste orçamento. Deseja salvar e imprimir mesmo assim?")) {
    return;
  }

  const historico = obterHistorico();
  const numAtual = document.getElementById("num-orcamento").textContent;
  const nomeDigitado = valorCampo("cliente-nome").trim();
  const cliente = nomeDigitado || "Cliente sem Nome";
  const total = document.getElementById("total-display").textContent;
  const dataHoje = valorCampo("data-orcamento");
  const cnpj = valorCampo("cliente-cnpj").trim();

  if (cnpj && nomeDigitado) salvarClienteNoCRM(cnpj, nomeDigitado, valorCampo("cliente-whats").trim());

  const idx = historico.findIndex(o => o.numero === numAtual);
  const rascunhoSalvo = lerArmazenamento("orc_rascunho_atual", {});

  const dadosOrc = {
    numero: numAtual,
    cliente,
    data: dataHoje,
    total,
    status: idx >= 0 ? (historico[idx].status || STATUS.PENDENTE) : STATUS.PENDENTE,
    timestampCriacao: idx >= 0 ? (historico[idx].timestampCriacao || Date.now()) : Date.now(),
    raw: JSON.stringify(rascunhoSalvo)
  };

  if (idx >= 0) historico[idx] = dadosOrc;
  else historico.push(dadosOrc);

  if (!salvarHistorico(historico)) {
    alert("Não foi possível salvar no histórico (armazenamento do navegador cheio). Exporte um backup e remova orçamentos antigos.");
  }

  if (idx === -1) {
    escreverArmazenamento("proximo_numero_orc", formatarNumeroOrcamento(numeroDoOrcamento(numAtual) + 1));
  }
  window.print();
}

// ==========================================================================
// IMPRESSÃO
// ==========================================================================
// CORREÇÃO: campo <input> de texto nunca quebra linha, então um nome de
// cliente/CNPJ/endereço comprido fica com o final cortado ao imprimir ou
// gerar PDF. Antes de imprimir, alargamos cada campo até caber o texto
// inteiro; depois de imprimir, devolvemos a largura original.
const CAMPOS_QUE_PODEM_CORTAR = [
  "cliente-cnpj", "cliente-nome", "cliente-whats", "vendedor-whats", "responsavel-nome",
  "link-pagamento-input", "header-endereco", "header-telefone", "header-site",
  "prev-entrega"
];

// Estas duas funções eram chamadas DUAS vezes a cada impressão (pelo
// window.print personalizado e pelo evento "beforeprint"). Na segunda vez o
// estado "original" guardado já era o estado escondido, e depois de imprimir
// a barra de botões sumia da tela. Agora cada etapa só roda uma vez.
let impressaoPreparada = false;

function prepararImpressao() {
  if (impressaoPreparada) return;
  impressaoPreparada = true;
  esconderAutocompletar();

  CAMPOS_QUE_PODEM_CORTAR.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.dataset.larguraOriginal = el.style.width || "";
    el.style.width = (el.scrollWidth + 6) + "px";
  });

  document.querySelectorAll(".no-print").forEach(el => {
    el.dataset.displayOriginal = el.style.display || "";
    el.style.setProperty("display", "none", "important");
  });
}

function restaurarAposImpressao() {
  if (!impressaoPreparada) return;
  impressaoPreparada = false;

  CAMPOS_QUE_PODEM_CORTAR.forEach(id => {
    const el = document.getElementById(id);
    if (!el || el.dataset.larguraOriginal === undefined) return;
    el.style.width = el.dataset.larguraOriginal;
    delete el.dataset.larguraOriginal;
  });

  document.querySelectorAll(".no-print").forEach(el => {
    if (el.dataset.displayOriginal === undefined) return;
    el.style.removeProperty("display");
    if (el.dataset.displayOriginal) el.style.display = el.dataset.displayOriginal;
    delete el.dataset.displayOriginal;
  });
}

window.addEventListener("beforeprint", prepararImpressao);
window.addEventListener("afterprint", restaurarAposImpressao);

// Reforço: alguns navegadores atrasam o "beforeprint" quando window.print()
// é chamado pelo código; então preparamos antes de abrir a impressão.
const _printOriginal = window.print.bind(window);
window.print = function() {
  prepararImpressao();
  _printOriginal();
  // Navegadores que não disparam "afterprint" (alguns no celular)
  setTimeout(() => { if (!window.matchMedia("print").matches) restaurarAposImpressao(); }, 1000);
};

function aplicarTamanhoDePagina(layout) {
  const estilo = document.getElementById("estilo-pagina-impressao");
  if (!estilo) return;
  estilo.textContent = layout === "cupom"
    ? "@media print { @page { size: 80mm auto; margin: 3mm; } }"
    : "@media print { @page { size: A4; margin: 10mm 12mm; } }";
}

function aplicarLayoutImpressao(layout) {
  const card = document.getElementById("orcamento-card");
  const btn = document.getElementById("btn-layout-print");
  const cupom = layout === "cupom";
  card.classList.toggle("layout-cupom", cupom);
  card.classList.toggle("layout-a4", !cupom);
  btn.textContent = cupom ? "🖨️ Layout: Cupom 80mm" : "📄 Layout: A4";
  aplicarTamanhoDePagina(layout);
}

function alternarLayoutImpressao() {
  const novo = document.getElementById("orcamento-card").classList.contains("layout-a4") ? "cupom" : "a4";
  aplicarLayoutImpressao(novo);
  escreverArmazenamento("orc_layout_impressao", novo);
}

// ==========================================================================
// PAINEL DE GESTÃO (MODAL)
// ==========================================================================
function algumModalAberto() {
  return Array.from(document.querySelectorAll(".modal")).some(m => m.style.display === "block");
}

function abrirModal(id) {
  const modal = document.getElementById(id);
  modal.style.display = "block";
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-aberto");
}

function fecharModal(id) {
  const modal = document.getElementById(id);
  if (modal.style.display !== "block") return;
  modal.style.display = "none";
  modal.setAttribute("aria-hidden", "true");
  if (!algumModalAberto()) document.body.classList.remove("modal-aberto");
}

function abrirModalGestao() {
  abrirModal("modal-gestao");
  mudarAbaGestao('tab-dash');
}

function fecharModalGestao() {
  fecharModal("modal-gestao");
}

function mudarAbaGestao(idAba) {
  document.querySelectorAll(".tab-btn").forEach(b => {
    const ativa = b.dataset.aba === idAba;
    b.classList.toggle("active", ativa);
    b.setAttribute("aria-selected", ativa ? "true" : "false");
  });
  document.querySelectorAll(".tab-content").forEach(c => c.classList.toggle("active-content", c.id === idAba));

  if (idAba === 'tab-dash') { atualizarDashboard(); renderizarHistorico(); }
  if (idAba === 'tab-catalogo') { renderizarCatalogo(); }
  if (idAba === 'tab-crm') { renderizarCRM(); }
}

function atualizarDashboard() {
  const historico = obterHistorico();
  let faturamento = 0, totalAprovados = 0;

  historico.forEach(o => {
    if (o.status === STATUS.APROVADO) { faturamento += lerMoedaBR(o.total); totalAprovados++; }
  });

  const tOrcs = historico.length;
  document.getElementById("dash-faturamento").textContent = formatarMoeda(faturamento);
  document.getElementById("dash-qtd").textContent = tOrcs;
  document.getElementById("dash-ticket").textContent = formatarMoeda(totalAprovados > 0 ? faturamento / totalAprovados : 0);
  document.getElementById("dash-conversao").textContent = `${tOrcs > 0 ? ((totalAprovados / tOrcs) * 100).toFixed(0) : 0}%`;
}

// RENDERIZAR HISTÓRICO COM REGRA DE ALERTA DE 3 DIAS (72H)
function renderizarHistorico() {
  const historico = obterHistorico();
  const busca = document.getElementById("busca-historico").value.trim().toLowerCase();
  const corpo = document.getElementById("lista-historico-corpo");
  corpo.innerHTML = "";

  // Guardamos o índice real de cada orçamento (antes era buscado pelo código,
  // e dois orçamentos com o mesmo código apontavam sempre para o primeiro).
  const filtrados = historico
    .map((orc, idx) => ({ orc, idx }))
    .filter(({ orc }) => String(orc.numero ?? '').toLowerCase().includes(busca) ||
                         String(orc.cliente ?? '').toLowerCase().includes(busca));

  if (!filtrados.length) { corpo.innerHTML = `<tr><td colspan="6" class="center">Nenhum registro encontrado.</td></tr>`; return; }

  filtrados.forEach(({ orc, idx }) => {
    let badgeTempoHtml = "";
    let exibirBotaoFollowUp = false;

    if (orc.status === STATUS.PENDENTE && orc.timestampCriacao) {
      const horasPassadas = (Date.now() - orc.timestampCriacao) / (1000 * 60 * 60);
      if (horasPassadas < 24) {
        badgeTempoHtml = `<span class="badge-tempo fresco">🟢 Fresco</span>`;
      } else if (horasPassadas < 72) {
        badgeTempoHtml = `<span class="badge-tempo morno">🟡 Morno</span>`;
      } else {
        badgeTempoHtml = `<span class="badge-tempo critico">🔴 Alerta (+3d)</span>`;
        exibirBotaoFollowUp = true;
      }
    } else if (orc.status === STATUS.PENDENTE) {
      badgeTempoHtml = `<span class="badge-tempo morno">🟡 Pendente</span>`;
    } else {
      badgeTempoHtml = `<span class="badge-tempo concluido">✓ Resolvido</span>`;
    }

    const tr = document.createElement("tr");
    if (exibirBotaoFollowUp) tr.className = "linha-alerta-critica";

    tr.innerHTML = `
      <td><strong>${escapeHTML(orc.numero)}</strong><br>${badgeTempoHtml}</td>
      <td>${escapeHTML(orc.cliente)}</td>
      <td>${escapeHTML(orc.data)}</td>
      <td style="color:#2b6cb0; font-weight:bold;">${escapeHTML(orc.total)}</td>
      <td>
        <select onchange="mudarStatusOrcamento(${idx}, this.value)" class="status-select" aria-label="Status do orçamento ${escapeHTML(orc.numero)}">
          <option value="${STATUS.PENDENTE}" ${orc.status === STATUS.PENDENTE ? 'selected' : ''}>${STATUS.PENDENTE}</option>
          <option value="${STATUS.APROVADO}" ${orc.status === STATUS.APROVADO ? 'selected' : ''}>${STATUS.APROVADO}</option>
          <option value="${STATUS.CANCELADO}" ${orc.status === STATUS.CANCELADO ? 'selected' : ''}>${STATUS.CANCELADO}</option>
        </select>
      </td>
      <td>
        <div style="display:flex; gap:4px;">
          <button type="button" class="btn btn-blue" style="padding:4px 8px; font-size:11px;" onclick="restaurarOrcamentoDoHistorico(${idx})">📂 Abrir</button>
          ${exibirBotaoFollowUp ? `<button type="button" class="btn btn-green" style="padding:4px 8px; font-size:11px; background-color:#e53e3e;" onclick="dispararWhatsFollowUp(${idx})">📣 Cobrar</button>` : ''}
          <button type="button" class="btn btn-remove" style="padding:4px 8px; font-size:11px;" onclick="deletarDoHistorico(${idx})" aria-label="Excluir orçamento ${escapeHTML(orc.numero)}">✕</button>
        </div>
      </td>
    `;
    corpo.appendChild(tr);
  });
}

function lerDadosBrutos(orc) {
  try {
    const dados = JSON.parse(orc.raw);
    return dados && typeof dados === "object" ? dados : null;
  } catch {
    return null;
  }
}

// MENSAGEM DE FOLLOW-UP (COBRANÇA) PARA WHATSAPP
function dispararWhatsFollowUp(idx) {
  const orc = obterHistorico()[idx];
  if (!orc) return;
  const rawData = lerDadosBrutos(orc);
  if (!rawData) { alert("Os dados deste orçamento estão corrompidos e não podem ser usados."); return; }

  const vendedor = rawData.vendedor || "Consultor de Vendas";
  const primeiroHardware = Array.isArray(rawData.itens) && rawData.itens[0] && rawData.itens[0].nome
    ? rawData.itens[0].nome
    : "os componentes de tecnologia";

  let msg = `Olá, *${orc.cliente}*! Tudo bem?\n\n`;
  msg += `Aqui é o *${vendedor}*, da *Online Shopping*. 🚀\n\n`;
  msg += `Estava revisando meus orçamentos aqui no sistema e vi que o seu orçamento *${orc.numero}*, com o *${primeiroHardware}*, completou 3 dias.\n\n`;
  msg += `Como o mercado de hardware varia muito rápido, passei para avisar que consegui segurar o valor de *${orc.total}* só até hoje para você. 😉\n\n`;

  if (rawData.linkPagamento) {
    msg += `Se quiser garantir o estoque, é só fazer o pagamento por este link seguro: ${rawData.linkPagamento}\n\n`;
  } else {
    msg += `Consegue passar aqui na loja hoje ou prefere que eu gere uma chave Pix para você garantir as peças? 🏁\n\n`;
  }

  msg += `Fico no aguardo!`;

  if (!normalizarTelefone(rawData.whatsCliente)) {
    alert("Este orçamento não tem o WhatsApp do cliente. O WhatsApp vai abrir para você escolher o contato.");
  }
  abrirWhatsApp(rawData.whatsCliente, msg);
}

function mudarStatusOrcamento(idx, status) {
  const h = obterHistorico();
  if (!h[idx] || !Object.values(STATUS).includes(status)) return;
  h[idx].status = status;
  salvarHistorico(h);
  atualizarDashboard();
  renderizarHistorico();
}

function restaurarOrcamentoDoHistorico(idx) {
  const orc = obterHistorico()[idx];
  if (!orc || !lerDadosBrutos(orc)) { alert("Os dados deste orçamento estão corrompidos e não podem ser abertos."); return; }
  if (!confirm("Abrir este orçamento salvo vai substituir o que está na tela agora. Continuar?")) return;
  escreverArmazenamento("orc_rascunho_atual", orc.raw);
  carregarRascunho();
  fecharModalGestao();
}

function deletarDoHistorico(idx) {
  if (!confirm("Excluir este orçamento do histórico?")) return;
  const h = obterHistorico();
  if (!h[idx]) return;
  h.splice(idx, 1);
  salvarHistorico(h);
  atualizarDashboard();
  renderizarHistorico();
}

// ==========================================================================
// GERENCIADOR DO CATÁLOGO DE PRODUTOS
// ==========================================================================
function renderizarCatalogo() {
  const corpo = document.getElementById("lista-catalogo-corpo"); corpo.innerHTML = "";
  const cat = obterCatalogo();
  if (!cat.length) { corpo.innerHTML = `<tr><td colspan="3" class="center">O catálogo está vazio.</td></tr>`; return; }

  cat.forEach((p, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><input type="text" value="${escapeHTML(p.nome)}" aria-label="Nome do produto" style="width:100%; border:none; background:transparent;" onchange="editarProdutoNoCatalogo(${idx}, 'nome', this)"></td>
      <td class="right">R$ <input type="text" value="${formatarNumeroBR(p.preco)}" aria-label="Preço do produto" inputmode="numeric" class="right" style="width:100px; border:none; background:transparent;" oninput="aplicarMascaraDinheiro(this)" onchange="editarProdutoNoCatalogo(${idx}, 'preco', this)"></td>
      <td class="center"><button type="button" class="btn btn-remove" onclick="removerProdutoDoCatalogo(${idx})">✕ Remover</button></td>
    `;
    corpo.appendChild(tr);
  });
}

function adicionarProdutoAoCatalogo() {
  const nome = document.getElementById("cad-prod-nome").value.trim();
  const preco = lerMoedaBR(document.getElementById("cad-prod-preco").value);
  if (!nome || preco <= 0) { alert("Informe a descrição e um preço maior que zero!"); return; }

  const cat = obterCatalogo();
  cat.push({ nome, preco: preco.toFixed(2) });
  salvarCatalogo(cat);

  document.getElementById("cad-prod-nome").value = "";
  document.getElementById("cad-prod-preco").value = "";
  renderizarCatalogo();
}

function editarProdutoNoCatalogo(idx, campo, input) {
  const cat = obterCatalogo();
  if (!cat[idx]) return;
  if (campo === 'nome') {
    const nome = input.value.trim();
    if (!nome) { alert("O nome do produto não pode ficar vazio."); input.value = cat[idx].nome; return; }
    cat[idx].nome = nome;
  } else if (campo === 'preco') {
    cat[idx].preco = lerMoedaBR(input.value).toFixed(2);
  }
  salvarCatalogo(cat);
}

function removerProdutoDoCatalogo(idx) {
  const cat = obterCatalogo();
  if (!cat[idx] || !confirm(`Remover "${cat[idx].nome}" do catálogo?`)) return;
  cat.splice(idx, 1);
  salvarCatalogo(cat);
  renderizarCatalogo();
}

// ==========================================================================
// GERENCIADOR DO CRM DE CLIENTES
// ==========================================================================
function renderizarCRM() {
  const corpo = document.getElementById("lista-crm-corpo"); corpo.innerHTML = "";
  const clientes = obterClientes();
  if (!clientes.length) { corpo.innerHTML = `<tr><td colspan="3" class="center">Nenhum cliente cadastrado ainda.</td></tr>`; return; }

  clientes.forEach((c, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHTML(c.cnpj)}</strong></td>
      <td><input type="text" value="${escapeHTML(c.nome)}" aria-label="Nome do cliente" style="width:100%; border:none; background:transparent;" onchange="editarClienteNoCRM(${idx}, this)"></td>
      <td class="center"><button type="button" class="btn btn-remove" onclick="removerClienteDoCRM(${idx})">✕ Excluir</button></td>
    `;
    corpo.appendChild(tr);
  });
}

function salvarClienteManualmente() {
  const cnpj = document.getElementById("crm-cnpj").value.trim();
  const nome = document.getElementById("crm-nome").value.trim();
  if (!cnpj || !nome) { alert("Preencha todos os campos do CRM!"); return; }
  if (!cnpjValido(cnpj) && !confirm("Esse CNPJ parece inválido. Salvar mesmo assim?")) return;
  salvarClienteNoCRM(cnpj, nome);
  document.getElementById("crm-cnpj").value = ""; document.getElementById("crm-nome").value = "";
  renderizarCRM();
}

function editarClienteNoCRM(idx, input) {
  const c = obterClientes();
  if (!c[idx]) return;
  const nome = input.value.trim();
  if (!nome) { alert("O nome do cliente não pode ficar vazio."); input.value = c[idx].nome; return; }
  c[idx].nome = nome;
  salvarClientes(c);
}

function removerClienteDoCRM(idx) {
  const c = obterClientes();
  if (!c[idx] || !confirm(`Excluir o cliente "${c[idx].nome}"?`)) return;
  c.splice(idx, 1);
  salvarClientes(c);
  renderizarCRM();
}

// ==========================================================================
// BACKUP CENTRALIZADO JSON
// ==========================================================================
function exportarBackupCompleto() {
  const dados = {
    historico: obterHistorico(),
    catalogo: obterCatalogo(),
    crm: obterClientes(),
    proximo: obterProximoNumero(),
    loja: lerArmazenamento("orc_dados_loja", null),
    logo: lerTexto("orc_logo_custom") || ""
  };
  const blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `backup_sistema_vendas_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function importarBackupCompleto(input) {
  const arquivo = input.files && input.files[0];
  // Limpa o campo para que o mesmo arquivo possa ser importado de novo depois
  input.value = "";
  if (!arquivo) return;

  if (!confirm("Importar este backup vai SUBSTITUIR o histórico, o catálogo e os clientes atuais. Continuar?")) return;

  const leitor = new FileReader();
  leitor.onload = function(e) {
    try {
      const d = JSON.parse(e.target.result);
      if (typeof d !== "object" || d === null || Array.isArray(d)) throw new Error("Formato inválido");
      if (d.historico !== undefined && !Array.isArray(d.historico)) throw new Error("Histórico inválido");
      if (d.catalogo !== undefined && !Array.isArray(d.catalogo)) throw new Error("Catálogo inválido");
      if (d.crm !== undefined && !Array.isArray(d.crm)) throw new Error("CRM inválido");

      if (d.historico) salvarHistorico(d.historico.filter(o => o && typeof o === "object" && typeof o.numero === "string"));
      if (d.catalogo) salvarCatalogo(d.catalogo.filter(produtoValido));
      if (d.crm) salvarClientes(d.crm.filter(clienteValido));
      if (typeof d.proximo === "string" && /^ORC-\d+$/.test(d.proximo)) escreverArmazenamento("proximo_numero_orc", d.proximo);
      if (d.loja && typeof d.loja === "object") { escreverArmazenamento("orc_dados_loja", d.loja); carregarDadosDaLoja(); }
      // Só aceita logo que seja de fato uma imagem
      if (typeof d.logo === "string" && /^data:image\/(png|jpe?g|gif|webp);base64,/.test(d.logo)) {
        if (escreverArmazenamento("orc_logo_custom", d.logo)) document.getElementById("logo-img").src = d.logo;
      }

      alert("Todos os dados foram restaurados com sucesso!");
      mudarAbaGestao('tab-dash');
      carregarRascunho();
    } catch (err) {
      console.error(err);
      alert("Arquivo JSON inválido.");
    }
  };
  leitor.onerror = () => alert("Não foi possível ler o arquivo.");
  leitor.readAsText(arquivo);
}

// ==========================================================================
// WHATSAPP, LOGO, TEMA E LIMPEZA
// ==========================================================================
function enviarWhatsApp() {
  calcular();
  const numOrcamento = document.getElementById("num-orcamento").textContent;
  const nomeCliente = valorCampo("cliente-nome").trim() || "Cliente";
  const totalGeral = document.getElementById("total-display").textContent;
  const vendedor = valorCampo("responsavel-nome").trim();
  const whatsVendedor = valorCampo("vendedor-whats").trim();
  const linkPagamento = valorCampo("link-pagamento-input").trim();
  const prevEntrega = valorCampo("prev-entrega").trim();

  const selectPag = document.getElementById("cond-pag");
  const condPagamentoTexto = selectPag.options[selectPag.selectedIndex].text;
  const detalheParcela = document.getElementById("parcelas-detalhe").textContent.trim();

  let itensTexto = "";
  document.querySelectorAll("#tabela-produtos tr").forEach(linha => {
    const divNome = linha.querySelector(".prod-nome");
    const inputQtd = linha.querySelector(".qtd-input");
    const subtotal = linha.querySelector(".subtotal-cell").textContent;
    if (divNome && divNome.textContent.trim()) itensTexto += `• *${inputQtd.value}x* ${divNome.textContent.trim()} — ${subtotal}\n`;
  });

  if (!itensTexto) { alert("Adicione ao menos um item com descrição antes de enviar."); return; }

  let msg = `Olá, *${nomeCliente}*! Segue o resumo do seu orçamento:\n\n`;
  msg += `📄 *Código:* ${numOrcamento}\n🛍️ *Itens:*\n${itensTexto}\n`;
  if (document.getElementById("row-desconto").style.display !== "none") {
    msg += `🏷️ *Desconto:* ${document.getElementById("desconto-display").textContent}\n`;
  }
  msg += `💳 *Forma de Pagamento:* ${condPagamentoTexto}${detalheParcela ? ` (${detalheParcela})` : ""}\n`;
  if (prevEntrega) msg += `🚚 *Previsão de Entrega:* ${prevEntrega}\n`;
  msg += `💰 *VALOR TOTAL FINAL:* ${totalGeral}\n`;
  if (linkPagamento) msg += `\n🔗 *Link para pagamento:* ${linkPagamento}\n`;
  msg += `\nQualquer dúvida, estou à disposição!`;
  if (vendedor || whatsVendedor) {
    msg += `\n${vendedor ? `*${vendedor}*` : ""}${vendedor && whatsVendedor ? " — " : ""}${whatsVendedor}\nOnline Shopping`;
  }

  // Antes a mensagem ia para o número do PRÓPRIO vendedor. Agora vai para o
  // WhatsApp do cliente; sem ele, o WhatsApp abre para escolher o contato.
  abrirWhatsApp(valorCampo("cliente-whats"), msg);
}

const TAMANHO_MAX_LOGO = 400; // px — mantém a imagem leve no armazenamento do navegador

function alterarLogo(input) {
  const arquivo = input.files && input.files[0];
  input.value = "";
  if (!arquivo) return;
  if (!arquivo.type.startsWith("image/")) { alert("Escolha um arquivo de imagem."); return; }

  const leitor = new FileReader();
  leitor.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      // Reduz a imagem antes de salvar: uma foto grande estourava o limite do
      // localStorage (~5 MB) e o logo não era salvo, sem aviso nenhum.
      const escala = Math.min(1, TAMANHO_MAX_LOGO / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * escala));
      canvas.height = Math.max(1, Math.round(img.height * escala));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/png");
      document.getElementById("logo-img").src = dataUrl;
      if (!escreverArmazenamento("orc_logo_custom", dataUrl)) {
        alert("O logo foi trocado nesta tela, mas não pôde ser salvo (armazenamento cheio).");
      }
    };
    img.onerror = () => alert("Não foi possível abrir essa imagem.");
    img.src = e.target.result;
  };
  leitor.readAsDataURL(arquivo);
}

function alternarModoEscuro() {
  const ativo = document.body.classList.toggle("dark-theme");
  escreverArmazenamento("orc_modo_escuro", ativo ? "1" : "0");
  document.getElementById("btn-dark-mode").textContent = ativo ? "☀️ Modo Claro" : "🌙 Modo Escuro";
}

function limparOrcamento() {
  if (!confirm("Redefinir orçamento atual?")) return;
  carregandoRascunho = true;
  try {
    removerArmazenamento("orc_rascunho_atual");
    ["cliente-cnpj", "cliente-nome", "cliente-whats", "link-pagamento-input"].forEach(id => definirCampo(id, ""));
    definirCampo("valor-desconto", "0");
    definirCampo("tipo-desconto", "nenhum");
    definirCampo("cond-pag", "vista");
    definirCampo("prev-entrega", "Imediato");
    definirCampo("obs-gerais", OBS_PADRAO);
    // Vendedor e WhatsApp do vendedor são mantidos: normalmente é a mesma pessoa
    ultimoCnpjBuscado = "";
    document.getElementById("cliente-cnpj").classList.remove("campo-invalido");
    document.getElementById("num-orcamento").textContent = obterProximoNumero();
    document.getElementById("tabela-produtos").innerHTML = "";
    adicionarNovaLinha();
  } finally {
    carregandoRascunho = false;
  }
  calcular();
}

// ==========================================================================
// ASSISTENTE DE IA PARA WHATSAPP
// ==========================================================================
function abrirGeradorIA() {
  abrirModal("modal-ia");
  document.getElementById("ia-objetivo").focus();
}

function fecharGeradorIA() {
  fecharModal("modal-ia");
}

function copiarTextoIA(evt) {
  const campoResultado = document.getElementById("ia-resultado");
  const texto = campoResultado.value;
  if (!texto) { alert("Não há texto para copiar ainda."); return; }

  const btn = evt ? evt.currentTarget : null;
  if (btn && !btn.dataset.textoOriginal) btn.dataset.textoOriginal = btn.textContent;

  const marcarComoCopiado = () => {
    if (!btn) return;
    btn.textContent = "✅ Copiado!";
    clearTimeout(btn._timerCopia);
    btn._timerCopia = setTimeout(() => { btn.textContent = btn.dataset.textoOriginal; }, 1500);
  };

  const copiaAlternativa = () => {
    campoResultado.select();
    if (document.execCommand("copy")) marcarComoCopiado();
    else alert("Não foi possível copiar automaticamente. Selecione o texto e use Ctrl+C.");
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto).then(marcarComoCopiado).catch(copiaAlternativa);
  } else {
    copiaAlternativa();
  }
}

async function gerarTextoComIA() {
  const objetivo = document.getElementById("ia-objetivo").value.trim();
  const tom = document.getElementById("ia-tom").value;
  const campoResultado = document.getElementById("ia-resultado");
  const botaoGerar = document.getElementById("btn-gerar-ia");
  const textoOriginalBotao = botaoGerar.textContent;

  if (!objetivo) {
    alert("Por favor, digite o objetivo da mensagem!");
    return;
  }

  if (location.protocol === "file:") {
    campoResultado.value = "O Gerador IA precisa do servidor.\n\nAbra um terminal na pasta do projeto, rode: npm start\nDepois acesse http://localhost:3000 (não abra o index.html direto).";
    return;
  }

  campoResultado.value = "🤖 A IA está processando a melhor estratégia... Por favor, aguarde.";
  botaoGerar.disabled = true;
  botaoGerar.setAttribute("aria-busy", "true");
  botaoGerar.textContent = "⏳ Gerando...";

  // A chave da API nunca fica no navegador: a chamada vai para o nosso
  // servidor (server.js), que guarda a chave em segredo no .env.
  try {
    const response = await fetch("/api/gerar-mensagem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ objetivo, tom })
    });

    let data = {};
<<<<<<< HEAD
=======
<<<<<<< HEAD
>>>>>>> 6a2b1f8bd755708df6f81c5477e99dd929b901b9
    let respostaDoNossoServidor = true;
    try { data = await response.json(); } catch { respostaDoNossoServidor = false; }

    // Resposta que não é JSON = a página não está sendo servida pelo server.js
    // (ex.: Live Server do VS Code na porta 5500, ou hospedagem só de arquivos
    // como Netlify/GitHub Pages). Esses servidores respondem 404/405 ao POST.
    if (!respostaDoNossoServidor) {
      console.error("Gerador de IA: resposta não-JSON", response.status);
      campoResultado.value =
        `Erro: o Gerador IA não encontrou o servidor do sistema (HTTP ${response.status}).\n\n` +
        `A página foi aberta por um servidor que só mostra arquivos (por exemplo, o Live Server do VS Code ou uma hospedagem estática) e não executa o server.js.\n\n` +
        `Para usar a IA:\n1. Abra um terminal na pasta do projeto\n2. Rode: npm start\n3. Acesse http://localhost:3000`;
      return;
    }

    if (!response.ok || data.erro) {
      console.error("Erro do gerador de IA:", response.status, data.erro);
      campoResultado.value = `Erro: ${data.erro || `falha desconhecida (HTTP ${response.status})`}`;
      if (response.status === 500 && /GEMINI_API_KEY/.test(data.erro || "")) {
        campoResultado.value += "\n\nConfigure a GEMINI_API_KEY no arquivo .env e reinicie o servidor.";
      }
      return;
    }

<<<<<<< HEAD
=======
=======
    try { data = await response.json(); } catch { /* resposta não era JSON */ }

    if (!response.ok || data.erro) {
      console.error("Erro do gerador de IA:", response.status, data.erro);
      campoResultado.value = `Erro: ${data.erro || `falha desconhecida (HTTP ${response.status})`}`;
      if (response.status === 500 && /GEMINI_API_KEY/.test(data.erro || "")) {
        campoResultado.value += "\n\nConfigure a GEMINI_API_KEY no arquivo .env e reinicie o servidor.";
      }
      return;
    }

>>>>>>> 4e19b4011610f8d581121b13faf1d541dd80c00d
>>>>>>> 6a2b1f8bd755708df6f81c5477e99dd929b901b9
    campoResultado.value = data.texto || "A IA não retornou texto. Tente novamente.";
  } catch (error) {
    console.error("Erro ao conectar com o servidor:", error);
    campoResultado.value = "Erro de conexão com o servidor.\n\nInicie a aplicação com: npm start\nDepois abra http://localhost:3000.";
  } finally {
    botaoGerar.disabled = false;
    botaoGerar.removeAttribute("aria-busy");
    botaoGerar.textContent = textoOriginalBotao;
  }
}

// ==========================================================================
// EVENTOS GERAIS E INICIALIZAÇÃO
// ==========================================================================
document.addEventListener("keydown", evento => {
  if (evento.key === "Escape") {
    esconderAutocompletar();
    document.getElementById("crm-suggest-list").style.display = "none";
    fecharModalGestao();
    fecharGeradorIA();
  }
});

document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", evento => {
    if (evento.target !== modal) return;
    if (modal.id === "modal-gestao") fecharModalGestao();
    if (modal.id === "modal-ia") fecharGeradorIA();
  });
});

// Salva automaticamente QUALQUER campo do orçamento (nome do cliente,
// vendedor, observações...). Antes só era salvo quando algum valor mudava.
document.getElementById("orcamento-card").addEventListener("input", (e) => {
  if (CAMPOS_LOJA.includes(e.target.id)) salvarDadosDaLoja();
  else salvarEstadoAtualNoLocalStorage();
});

// Reposiciona/esconde a lista de sugestões ao redimensionar a janela
window.addEventListener("resize", esconderAutocompletar);

function inicializar() {
  document.getElementById("data-orcamento").value = new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

  const customLogo = lerTexto("orc_logo_custom");
  if (customLogo && customLogo.startsWith("data:image/")) document.getElementById("logo-img").src = customLogo;

  if (lerTexto("orc_modo_escuro") === "1") {
    document.body.classList.add("dark-theme");
    document.getElementById("btn-dark-mode").textContent = "☀️ Modo Claro";
  }

  aplicarLayoutImpressao(lerTexto("orc_layout_impressao") === "cupom" ? "cupom" : "a4");
  carregarDadosDaLoja();
  obterCatalogo();
  carregarRascunho();
}

inicializar();
