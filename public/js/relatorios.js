// ==========================================================================
// RELATÓRIOS POR PERÍODO
// Produtos mais orçados e vendidos, motivos de perda e vendas por vendedor.
// ==========================================================================

// Início e fim (timestamps) do período escolhido
function intervaloDoPeriodo(periodo) {
  const agora = new Date();
  const inicioDoDia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  switch (periodo) {
    case "mes": return [new Date(agora.getFullYear(), agora.getMonth(), 1).getTime(), Infinity];
    case "mes-passado": return [new Date(agora.getFullYear(), agora.getMonth() - 1, 1).getTime(), new Date(agora.getFullYear(), agora.getMonth(), 1).getTime()];
    case "30d": return [inicioDoDia(agora) - 29 * 86400000, Infinity];
    case "ano": return [new Date(agora.getFullYear(), 0, 1).getTime(), Infinity];
    default: return [-Infinity, Infinity];
  }
}

function orcamentosDoPeriodo(periodo) {
  const [inicio, fim] = intervaloDoPeriodo(periodo);
  return obterHistorico().filter(o => {
    // Orçamentos antigos sem data de criação só entram em "Todo o período"
    if (!o.timestampCriacao) return periodo === "tudo";
    return o.timestampCriacao >= inicio && o.timestampCriacao < fim;
  });
}

// Lista "nome → total" ordenada, com barra proporcional
function renderizarRanking(idDestino, mapa, formatarValor, limite = 5) {
  const destino = document.getElementById(idDestino);
  const linhas = [...mapa.entries()].sort((a, b) => b[1] - a[1]).slice(0, limite);
  if (!linhas.length) { destino.innerHTML = `<p class="rel-vazio">Sem dados neste período.</p>`; return; }
  const maior = linhas[0][1] || 1;
  destino.innerHTML = linhas.map(([nome, valor]) => `
    <div class="rel-linha">
      <div class="rel-rotulo"><span title="${escapeHTML(nome)}">${escapeHTML(nome)}</span><strong>${escapeHTML(formatarValor(valor))}</strong></div>
      <div class="rel-barra"><div style="width: ${Math.max(4, (valor / maior) * 100).toFixed(1)}%"></div></div>
    </div>`).join("");
}

function somar(mapa, chave, valor) {
  mapa.set(chave, (mapa.get(chave) || 0) + valor);
}

function renderizarRelatorios() {
  const periodo = document.getElementById("periodo-relatorio").value;
  const orcs = orcamentosDoPeriodo(periodo);
  const aprovados = orcs.filter(o => o.status === STATUS.APROVADO);
  const cancelados = orcs.filter(o => o.status === STATUS.CANCELADO);
  const faturamento = aprovados.reduce((s, o) => s + lerMoedaBR(o.total), 0);
  const emAberto = orcs.filter(o => o.status === STATUS.PENDENTE).reduce((s, o) => s + lerMoedaBR(o.total), 0);

  const cards = [
    ["💸 Faturamento", formatarMoeda(faturamento)],
    ["📋 Orçamentos", String(orcs.length)],
    ["🎯 Conversão", `${orcs.length ? Math.round((aprovados.length / orcs.length) * 100) : 0}%`],
    ["⏳ Em aberto", formatarMoeda(emAberto)]
  ];
  document.getElementById("relatorio-cards").innerHTML = cards.map(([titulo, valor]) =>
    `<div class="dash-card"><span class="title">${titulo}</span><span class="value">${escapeHTML(valor)}</span></div>`).join("");

  const orcados = new Map(), vendidos = new Map(), vendedores = new Map(), motivos = new Map();
  orcs.forEach(o => {
    const dados = lerDadosBrutos(o) || {};
    const itens = Array.isArray(dados.itens) ? dados.itens : [];
    itens.forEach(i => {
      const nome = String(i && i.nome || "").trim();
      if (!nome) return;
      const qtd = parseFloat(i.qtd) || 1;
      somar(orcados, nome, qtd);
      if (o.status === STATUS.APROVADO) somar(vendidos, nome, qtd);
    });
    if (o.status === STATUS.APROVADO) somar(vendedores, String(dados.vendedor || "").trim() || "Sem vendedor", lerMoedaBR(o.total));
  });
  cancelados.forEach(o => somar(motivos, o.motivoPerda || "Não informado", 1));

  const unidades = v => `${String(v).replace(".", ",")} un.`;
  renderizarRanking("rel-orcados", orcados, unidades);
  renderizarRanking("rel-vendidos", vendidos, unidades);
  renderizarRanking("rel-motivos", motivos, v => `${v} venda${v > 1 ? "s" : ""}`);
  renderizarRanking("rel-vendedores", vendedores, formatarMoeda);
}
