// ==========================================================================
// EVENTOS GERAIS E INICIALIZAÇÃO
// ==========================================================================
document.addEventListener("keydown", evento => {
  if (evento.key === "Escape") {
    esconderAutocompletar();
    esconderSugestoesCliente();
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
  iniciarModoDemoPelaURL();
  carregarRascunho();
  verificarLembreteBackup();
}

inicializar();
