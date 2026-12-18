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

// Data local no formato do <input type="date"> (AAAA-MM-DD), daqui a N dias
function dataISODaquiA(dias) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const dois = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

// "2026-12-08" → "08/12/2026"
function formatarDataBR(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

function validadeVencida(iso) {
  return Boolean(iso) && iso < dataISODaquiA(0);
}

function salvarDadosDaLoja() {
  const loja = {};
  CAMPOS_LOJA.forEach(id => { loja[id] = valorCampo(id); });
  escreverArmazenamento("orc_dados_loja", loja);
  atualizarAssinaturaDaLoja();
}

function nomeDaLoja() {
  return valorCampo("header-nome").trim();
}

// O nome da loja também aparece na assinatura, no fim do orçamento
function atualizarAssinaturaDaLoja() {
  const nome = nomeDaLoja();
  document.getElementById("assinatura-loja").textContent = nome ? ` - ${nome}` : "";
}

function carregarDadosDaLoja() {
  let loja = lerArmazenamento("orc_dados_loja", null);
  // Dados da antiga loja fictícia salvos no navegador: descarta e volta ao padrão
  if (loja && typeof loja === "object" && JSON.stringify(loja).includes("Exemplo")) {
    removerArmazenamento("orc_dados_loja");
    loja = null;
  }
  if (loja && typeof loja === "object") {
    CAMPOS_LOJA.forEach(id => { if (typeof loja[id] === "string") definirCampo(id, loja[id]); });
  }
  atualizarAssinaturaDaLoja();
}

function salvarEstadoAtualNoLocalStorage() {
  if (carregandoRascunho) return;
  const itens = [];
  document.querySelectorAll("#tabela-produtos tr").forEach(linha => {
    const nome = linha.querySelector(".prod-nome").textContent.trim();
    const qtd = linha.querySelector(".qtd-input").value;
    const valor = linha.querySelector(".valor-unitario").value;
    const obs = linha.querySelector(".prod-obs").value;
    const item = { nome, qtd, valor, obs };
    if (linha.dataset.custo !== undefined) item.custo = linha.dataset.custo;
    if (nome || obs || valor !== "0,00" || qtd !== "1") itens.push(item);
  });

  const rascunho = {
    numero: document.getElementById("num-orcamento").textContent,
    tipoDocumento: tipoDocumentoAtual,
    cnpj: valorCampo("cliente-cnpj"),
    nome: valorCampo("cliente-nome"),
    whatsCliente: valorCampo("cliente-whats"),
    whatsVendedor: valorCampo("vendedor-whats"),
    vendedor: valorCampo("responsavel-nome"),
    tipoDesconto: valorCampo("tipo-desconto"),
    valorDesconto: valorCampo("valor-desconto"),
    condPag: valorCampo("cond-pag"),
    prevEntrega: valorCampo("prev-entrega"),
    validade: valorCampo("validade-orcamento"),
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
    definirCampo("validade-orcamento", dataISODaquiA(DIAS_VALIDADE_PADRAO));
    definirTipoDocumento("cnpj");
    tbody.innerHTML = "";
    adicionarNovaLinha();
    return;
  }

  carregandoRascunho = true;
  try {
    document.getElementById("num-orcamento").textContent = rascunho.numero || obterProximoNumero();
    definirTipoDocumento(rascunho.tipoDocumento === "cpf" || somenteDigitos(rascunho.cnpj).length === 11 ? "cpf" : "cnpj");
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
    definirCampo("validade-orcamento", /^\d{4}-\d{2}-\d{2}$/.test(rascunho.validade || "") ? rascunho.validade : dataISODaquiA(DIAS_VALIDADE_PADRAO));
    definirCampo("obs-gerais", typeof rascunho.obsGerais === "string" ? rascunho.obsGerais : OBS_PADRAO);
    definirCampo("link-pagamento-input", rascunho.linkPagamento || "");
    ultimoCnpjBuscado = somenteDigitos(rascunho.cnpj);

    tbody.innerHTML = "";
    const itens = (Array.isArray(rascunho.itens) ? rascunho.itens : []).filter(i => i && typeof i === "object");
    if (itens.length > 0) {
      itens.forEach(i => adicionarNovaLinha(String(i.nome ?? ""), i.qtd || 1, String(i.valor ?? "0,00"), String(i.obs ?? ""), i.custo));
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

// Confere se há itens e grava o orçamento atual no histórico.
// Retorna false se o vendedor desistir. Usado pela impressão e pelo PDF.
function salvarOrcamentoNoHistorico(acao) {
  // Garante que o rascunho salvo tem TUDO o que está na tela agora
  calcular();

  const linhasPreenchidas = Array.from(document.querySelectorAll("#tabela-produtos .prod-nome"))
    .filter(div => div.textContent.trim());
  if (linhasPreenchidas.length === 0 &&
      !confirm(`Nenhum item foi descrito neste orçamento. Deseja salvar e ${acao} mesmo assim?`)) {
    return false;
  }

  const historico = obterHistorico();
  const numAtual = document.getElementById("num-orcamento").textContent;
  const nomeDigitado = valorCampo("cliente-nome").trim();
  const cliente = nomeDigitado || "Cliente sem Nome";
  const total = document.getElementById("total-display").textContent;
  const dataHoje = valorCampo("data-orcamento");
  const documento = valorCampo("cliente-cnpj").trim();

  if (documento && nomeDigitado) salvarClienteNoCRM(documento, nomeDigitado, valorCampo("cliente-whats").trim());

  const idx = historico.findIndex(o => o.numero === numAtual);
  const rascunhoSalvo = lerArmazenamento("orc_rascunho_atual", {});

  const dadosOrc = {
    numero: numAtual,
    cliente,
    data: dataHoje,
    validade: valorCampo("validade-orcamento"),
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
  return true;
}

function salvarEImprimir() {
  if (salvarOrcamentoNoHistorico("imprimir")) window.print();
}
