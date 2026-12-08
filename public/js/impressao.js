// ==========================================================================
// IMPRESSÃO
// ==========================================================================
// CORREÇÃO: campo <input> de texto nunca quebra linha, então um nome de
// cliente/CNPJ/endereço comprido fica com o final cortado ao imprimir ou
// gerar PDF. Antes de imprimir, alargamos cada campo até caber o texto
// inteiro; depois de imprimir, devolvemos a largura original.
const CAMPOS_QUE_PODEM_CORTAR = [
  "cliente-cnpj", "cliente-nome", "cliente-whats", "vendedor-whats", "responsavel-nome",
  "link-pagamento-input", "header-nome", "header-cnpj", "header-endereco", "header-telefone", "header-site",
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

  // Campos do cliente em branco não vão para o papel (igual ao PDF): sem
  // isso, os rótulos vazios ocupavam espaço e empurravam o orçamento para a
  // 2ª página. Se todos estiverem vazios, a caixa inteira some.
  let algumPreenchido = false;
  document.querySelectorAll(".client-box .field").forEach(campo => {
    const input = campo.querySelector("input");
    const vazio = !input || !input.value.trim();
    campo.classList.toggle("vazio-na-impressao", vazio);
    if (!vazio) algumPreenchido = true;
  });
  document.querySelector(".client-box").classList.toggle("vazio-na-impressao", !algumPreenchido);

  if (document.getElementById("orcamento-card").classList.contains("layout-cupom")) definirColspanRodape(2);

  // <select> não quebra linha e cortava "À vista (Dinheiro / Pix)": no papel,
  // mostramos o texto da opção escolhida no lugar do campo.
  document.querySelectorAll("#orcamento-card select").forEach(sel => {
    if (sel.closest(".no-print")) return;
    const texto = document.createElement("span");
    texto.className = "texto-do-select-impressao";
    texto.textContent = sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].text : "";
    sel.insertAdjacentElement("afterend", texto);
    sel.classList.add("oculto-na-impressao");
  });

  // Observações: no papel vira texto comum, que ocupa exatamente as linhas
  // necessárias (a caixa de texto tem altura fixa e cortava o final no cupom)
  const obs = document.getElementById("obs-gerais");
  const textoObs = document.createElement("div");
  textoObs.className = "texto-obs-impressao";
  textoObs.textContent = obs.value;
  obs.insertAdjacentElement("afterend", textoObs);
  obs.classList.add("oculto-na-impressao");
}

function restaurarAposImpressao() {
  if (!impressaoPreparada) return;
  impressaoPreparada = false;

  document.querySelectorAll(".vazio-na-impressao").forEach(el => el.classList.remove("vazio-na-impressao"));
  definirColspanRodape(colspanDaTela());
  document.querySelectorAll(".texto-do-select-impressao, .texto-obs-impressao").forEach(el => el.remove());
  document.querySelectorAll(".oculto-na-impressao").forEach(el => el.classList.remove("oculto-na-impressao"));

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

// A célula do rótulo no rodapé (Subtotal, Total...) precisa ocupar
// exatamente as colunas visíveis antes da coluna SUBTOTAL. Se ocupar a mais,
// o valor é empurrado para fora da tabela (era o que quebrava o cupom).
//   A4: ITEM, QTD, VALOR, OBS          → 4
//   Cupom na tela: ITEM, QTD, VALOR    → 3
//   Cupom no papel: ITEM, QTD          → 2
function definirColspanRodape(colunas) {
  document.querySelectorAll("#orcamento-card tfoot td[colspan]").forEach(td => { td.colSpan = colunas; });
}

function colspanDaTela() {
  return document.getElementById("orcamento-card").classList.contains("layout-cupom") ? 3 : 4;
}

function aplicarLayoutImpressao(layout) {
  const card = document.getElementById("orcamento-card");
  const btn = document.getElementById("btn-layout-print");
  const cupom = layout === "cupom";
  card.classList.toggle("layout-cupom", cupom);
  card.classList.toggle("layout-a4", !cupom);
  btn.textContent = cupom ? "🖨️ Layout: Cupom 80mm" : "📄 Layout: A4";
  aplicarTamanhoDePagina(layout);
  definirColspanRodape(colspanDaTela());
}

function alternarLayoutImpressao() {
  const novo = document.getElementById("orcamento-card").classList.contains("layout-a4") ? "cupom" : "a4";
  aplicarLayoutImpressao(novo);
  escreverArmazenamento("orc_layout_impressao", novo);
}
