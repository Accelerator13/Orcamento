// ==========================================================================
// VENDAS: MARGEM (SÓ PARA O VENDEDOR), MOTIVO DE PERDA E AVISO DE COBRANÇA
// ==========================================================================

// --------------------------------------------------------------------------
// Painel de margem — fica fora da impressão, do PDF e do WhatsApp.
// Começa fechado (o cliente pode estar olhando a tela) e lembra a escolha.
// --------------------------------------------------------------------------
function alternarPainelMargem() {
  const conteudo = document.getElementById("margem-conteudo");
  const abrir = conteudo.style.display === "none";
  conteudo.style.display = abrir ? "block" : "none";
  document.getElementById("btn-margem").setAttribute("aria-expanded", abrir ? "true" : "false");
  escreverArmazenamento("orc_margem_visivel", abrir ? "1" : "0");
  calcular();
}

// receitaLiquida = subtotal - desconto (o acréscimo do cartão cobre a taxa da
// maquininha, por isso não entra na margem)
function atualizarPainelMargem(receitaLiquida) {
  const conteudo = document.getElementById("margem-conteudo");
  const botao = document.getElementById("btn-margem");
  if (!conteudo || !botao) return;

  let custoTotal = 0, receitaComCusto = 0, itensSemCusto = 0, itensComValor = 0;
  let subtotalBruto = 0;
  document.querySelectorAll("#tabela-produtos tr").forEach(linha => {
    const qtd = parseFloat(linha.querySelector(".qtd-input").value) || 0;
    const valor = lerMoedaBR(linha.querySelector(".valor-unitario").value);
    if (qtd <= 0 || valor <= 0) return;
    itensComValor++;
    subtotalBruto += qtd * valor;
    if (linha.dataset.custo !== undefined) {
      custoTotal += qtd * parseFloat(linha.dataset.custo);
      receitaComCusto += qtd * valor;
    } else {
      itensSemCusto++;
    }
  });

  // O desconto é distribuído proporcionalmente entre os itens
  const fatorDesconto = subtotalBruto > 0 ? receitaLiquida / subtotalBruto : 1;
  const receita = arredondar(receitaComCusto * fatorDesconto);
  const lucro = arredondar(receita - custoTotal);
  const margem = receita > 0 ? (lucro / receita) * 100 : 0;
  const prejuizo = receitaComCusto > 0 && lucro < 0;

  // Selo no botão mesmo com o painel fechado, para avisar de prejuízo
  botao.classList.toggle("alerta", prejuizo);
  botao.innerHTML = prejuizo
    ? `⚠️ Margem: <strong>venda com prejuízo</strong> <small>(só você vê)</small>`
    : `💼 Margem <small>(só você vê)</small>`;

  if (conteudo.style.display === "none") return;
  if (!itensComValor) { conteudo.innerHTML = `<p>Adicione itens com valor para ver a margem.</p>`; return; }
  if (receitaComCusto === 0) {
    conteudo.innerHTML = `<p>Nenhum item tem preço de custo cadastrado. Cadastre o custo no <strong>Catálogo</strong> para ver a margem.</p>`;
    return;
  }
  const classe = prejuizo ? "ruim" : margem < 10 ? "baixa" : "boa";
  conteudo.innerHTML = `
    <div class="margem-numeros">
      <div><span>Custo</span><strong>${formatarMoeda(custoTotal)}</strong></div>
      <div><span>Venda (c/ desconto)</span><strong>${formatarMoeda(receita)}</strong></div>
      <div><span>Lucro</span><strong class="${classe}">${formatarMoeda(lucro)}</strong></div>
      <div><span>Margem</span><strong class="${classe}">${margem.toFixed(1).replace(".", ",")}%</strong></div>
    </div>
    ${itensSemCusto ? `<p class="margem-obs">⚠️ ${itensSemCusto} item(ns) sem custo cadastrado ficaram fora da conta.</p>` : ""}
    ${prejuizo ? `<p class="margem-obs ruim">Atenção: com esse desconto o valor fica abaixo do custo.</p>` : ""}`;
}

// --------------------------------------------------------------------------
// Motivo de perda (pedido ao marcar um orçamento como Cancelado)
// --------------------------------------------------------------------------
const MOTIVOS_PERDA = [
  "Preço alto",
  "Prazo de entrega",
  "Comprou em outro lugar",
  "Desistiu / adiou a compra",
  "Produto sem estoque",
  "Sem resposta do cliente",
  "Outro"
];
let indiceOrcamentoMotivo = null;

function pedirMotivoPerda(idx) {
  const orc = obterHistorico()[idx];
  if (!orc) return;
  indiceOrcamentoMotivo = idx;
  document.getElementById("motivo-orcamento").textContent = `${orc.numero} — ${orc.cliente}`;
  const area = document.getElementById("opcoes-motivo");
  area.innerHTML = "";
  MOTIVOS_PERDA.forEach((motivo, i) => {
    const label = document.createElement("label");
    label.className = "opcao-motivo";
    label.innerHTML = `<input type="radio" name="motivo-perda" value="${escapeHTML(motivo)}" ${i === 0 ? "checked" : ""}> ${escapeHTML(motivo)}`;
    label.querySelector("input").addEventListener("change", () => {
      const outro = document.getElementById("motivo-outro");
      outro.style.display = motivo === "Outro" ? "block" : "none";
      if (motivo === "Outro") outro.focus();
    });
    area.appendChild(label);
  });
  document.getElementById("motivo-outro").value = "";
  document.getElementById("motivo-outro").style.display = "none";
  abrirModal("modal-motivo");
}

function fecharModalMotivo(salvar) {
  if (salvar && indiceOrcamentoMotivo !== null) {
    const escolhido = document.querySelector('input[name="motivo-perda"]:checked');
    let motivo = escolhido ? escolhido.value : "";
    if (motivo === "Outro") motivo = document.getElementById("motivo-outro").value.trim() || "Outro";
    const h = obterHistorico();
    if (h[indiceOrcamentoMotivo] && motivo) {
      h[indiceOrcamentoMotivo].motivoPerda = motivo;
      salvarHistorico(h);
    }
  }
  indiceOrcamentoMotivo = null;
  fecharModal("modal-motivo");
  if (document.getElementById("modal-gestao").style.display === "block") renderizarHistorico();
}

// --------------------------------------------------------------------------
// Aviso de cobrança (follow-up) ao abrir o sistema
// --------------------------------------------------------------------------
function precisaCobrar(orc) {
  if (!orc || orc.status !== STATUS.PENDENTE) return false;
  const horas = orc.timestampCriacao ? (Date.now() - orc.timestampCriacao) / 3600000 : 0;
  return horas >= 72 || validadeVencida(orc.validade);
}

function orcamentosParaCobrar() {
  return obterHistorico().filter(precisaCobrar);
}

function verificarAvisoCobranca() {
  const aviso = document.getElementById("aviso-cobranca");
  const total = orcamentosParaCobrar().length;
  const dispensadoHoje = lerTexto("orc_cobranca_dispensada") === dataISODaquiA(0);
  if (!total || dispensadoHoje) { aviso.style.display = "none"; return; }
  document.getElementById("aviso-cobranca-texto").textContent = total === 1
    ? "📣 Você tem 1 cliente para cobrar hoje (orçamento parado há mais de 3 dias ou vencido)."
    : `📣 Você tem ${total} clientes para cobrar hoje (orçamentos parados há mais de 3 dias ou vencidos).`;
  aviso.style.display = "flex";
}

function dispensarAvisoCobranca() {
  escreverArmazenamento("orc_cobranca_dispensada", dataISODaquiA(0));
  verificarAvisoCobranca();
}

function abrirListaCobranca() {
  document.getElementById("filtro-cobrar").checked = true;
  abrirModalGestao();
}
