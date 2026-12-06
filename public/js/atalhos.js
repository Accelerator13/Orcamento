// ==========================================================================
// ATALHOS DE TECLADO
// Usa event.code (posição da tecla), então funciona em teclado ABNT2 e US.
// ==========================================================================
const ATALHOS = [
  { teclas: "Ctrl + Enter", descricao: "Adicionar item", codigo: "Enter", ctrl: true, acao: () => adicionarItemEFocar() },
  { teclas: "Ctrl + P", descricao: "Salvar e imprimir", codigo: "KeyP", ctrl: true, acao: () => salvarEImprimir() },
  { teclas: "Alt + P", descricao: "Salvar e baixar PDF", codigo: "KeyP", alt: true, acao: () => salvarEBaixarPDF() },
  { teclas: "Alt + W", descricao: "Enviar pelo WhatsApp", codigo: "KeyW", alt: true, acao: () => enviarWhatsApp() },
  { teclas: "Alt + K", descricao: "Abrir kits prontos", codigo: "KeyK", alt: true, acao: () => alternarMenuKits() },
  { teclas: "Alt + M", descricao: "Montador de PC", codigo: "KeyM", alt: true, acao: () => abrirMontador() },
  { teclas: "Alt + G", descricao: "Painel de gestão", codigo: "KeyG", alt: true, acao: () => abrirModalGestao() },
  { teclas: "Alt + N", descricao: "Novo orçamento (limpar tela)", codigo: "KeyN", alt: true, acao: () => limparOrcamento() },
  { teclas: "?", descricao: "Mostrar esta lista", acao: () => abrirAjudaAtalhos() },
  { teclas: "Esc", descricao: "Fechar janelas e sugestões" }
];

function adicionarItemEFocar() {
  const linha = adicionarNovaLinha();
  const nome = linha.querySelector(".prod-nome");
  nome.scrollIntoView({ block: "center", behavior: "smooth" });
  nome.focus();
}

function abrirAjudaAtalhos() {
  document.getElementById("lista-atalhos").innerHTML = ATALHOS.map(a =>
    `<tr><td><kbd>${a.teclas.split(" + ").map(escapeHTML).join("</kbd> + <kbd>")}</kbd></td><td>${escapeHTML(a.descricao)}</td></tr>`).join("");
  abrirModal("modal-atalhos");
}

function estaDigitando(el) {
  return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

document.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  // "?" abre a ajuda, mas só quando o vendedor não está digitando num campo
  if (e.key === "?" && !estaDigitando(document.activeElement) && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    abrirAjudaAtalhos();
    return;
  }
  const atalho = ATALHOS.find(a => a.codigo === e.code &&
    !!a.ctrl === (e.ctrlKey || e.metaKey) && !!a.alt === e.altKey && !e.shiftKey);
  if (!atalho) return;
  // Com uma janela aberta, só o Esc (tratado em app.js) funciona
  if (algumModalAberto()) return;
  e.preventDefault();
  atalho.acao();
});
