// ==========================================================================
// PWA: registra o service worker (modo offline) e mostra o botão "Instalar app"
// ==========================================================================
(function iniciarPWA() {
  // O service worker só funciona em https:// ou localhost (não em file://)
  const permitido = location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname);
  if (!("serviceWorker" in navigator) || !permitido) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(erro => console.warn("Modo offline indisponível:", erro));
  });

  // Chrome/Edge avisam quando dá para instalar: mostramos um botão na barra
  let pedidoInstalacao = null;
  window.addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault();
    pedidoInstalacao = evento;
    if (document.getElementById("btn-instalar")) return;
    const botao = document.createElement("button");
    botao.type = "button";
    botao.id = "btn-instalar";
    botao.className = "btn btn-green";
    botao.textContent = "📲 Instalar app";
    botao.title = "Instala o sistema como aplicativo (abre até sem internet)";
    botao.addEventListener("click", async () => {
      if (!pedidoInstalacao) return;
      pedidoInstalacao.prompt();
      await pedidoInstalacao.userChoice;
      pedidoInstalacao = null;
      botao.remove();
    });
    document.querySelector(".topbar-left").appendChild(botao);
  });

  window.addEventListener("appinstalled", () => {
    const botao = document.getElementById("btn-instalar");
    if (botao) botao.remove();
  });
})();
