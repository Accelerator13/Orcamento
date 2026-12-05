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
