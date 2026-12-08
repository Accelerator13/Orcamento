// ==========================================================================
// SERVICE WORKER — deixa o sistema abrir sem internet (PWA)
// Estratégia "rede primeiro": com internet, sempre pega a versão mais nova
// (evita misturar HTML novo com JS velho); sem internet, usa a cópia salva.
// Ao mudar arquivos do sistema, aumente a VERSAO para renovar a cópia.
// ==========================================================================
const VERSAO = "orcamentos-v5";
const CACHE_CDN = "orcamentos-cdn-v1";

const ARQUIVOS_DO_APP = [
  "./",
  "index.html",
  "style.css",
  "logo.png",
  "manifest.webmanifest",
  "icons/icone-192.png",
  "icons/icone-512.png",
  "js/acoes.js",
  "js/app.js",
  "js/atalhos.js",
  "js/backup.js",
  "js/cliente.js",
  "js/config.js",
  "js/dados.js",
  "js/demo.js",
  "js/gestao.js",
  "js/historico.js",
  "js/ia.js",
  "js/impressao.js",
  "js/kits.js",
  "js/montador.js",
  "js/orcamento.js",
  "js/pdf.js",
  "js/pecas.js",
  "js/pwa.js",
  "js/relatorios.js",
  "js/utils.js",
  "js/vendas.js"
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(VERSAO).then(cache => cache.addAll(ARQUIVOS_DO_APP)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(nomes.filter(n => n !== VERSAO && n !== CACHE_CDN).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);

  // Biblioteca do PDF (endereço com versão fixa): guarda na 1ª vez e reusa offline
  if (url.hostname === "cdnjs.cloudflare.com") {
    evento.respondWith(
      caches.open(CACHE_CDN).then(cache =>
        cache.match(pedido).then(salvo => salvo || fetch(pedido).then(resposta => {
          if (resposta.ok) cache.put(pedido, resposta.clone());
          return resposta;
        }))
      )
    );
    return;
  }

  // Outros sites (BrasilAPI etc.) e a API da IA: sempre direto na rede
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  evento.respondWith(
    fetch(pedido)
      .then(resposta => {
        if (resposta.ok && resposta.type === "basic") {
          const copia = resposta.clone();
          caches.open(VERSAO).then(cache => cache.put(pedido, copia));
        }
        return resposta;
      })
      .catch(() => caches.match(pedido, { ignoreSearch: true })
        .then(salvo => salvo || (pedido.mode === "navigate" ? caches.match("./") : Response.error())))
  );
});
