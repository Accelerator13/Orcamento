// Servidor local: serve o site (pasta public/) e esconde a chave da IA do navegador.
// Rode com: npm start  →  http://localhost:3000
require("dotenv").config({ quiet: true });
const express = require("express");
const cors = require("cors");
const path = require("path");
const { gerarMensagem, MODELO_PADRAO } = require("./lib/gerar-mensagem");

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || MODELO_PADRAO;
// O site e a API são servidos pelo mesmo servidor, então o navegador não
// precisa de CORS. Só liberamos outra origem se ALLOWED_ORIGIN estiver
// definido no .env — assim nenhum outro site consegue usar a sua chave.
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN;

if (ALLOWED_ORIGIN) app.use(cors({ origin: ALLOWED_ORIGIN }));
app.use(express.json({ limit: "10kb" }));

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

// Só a pasta public/ fica acessível pelo navegador. server.js, .env,
// package.json etc. ficam fora dela e nunca são servidos.
app.use(express.static(path.join(__dirname, "public"), { dotfiles: "ignore", index: "index.html" }));

// Limite simples de uso da IA por IP, para ninguém gastar a cota da chave
// clicando sem parar (ou com um script).
const LIMITE_REQUISICOES = 10;
const JANELA_MS = 60 * 1000;
const usoPorIp = new Map();

function limitarUsoIA(req, res, next) {
  const agora = Date.now();
  const ip = req.ip || "desconhecido";
  const registro = usoPorIp.get(ip);
  if (!registro || agora - registro.inicio > JANELA_MS) {
    usoPorIp.set(ip, { inicio: agora, total: 1 });
    return next();
  }
  registro.total++;
  if (registro.total > LIMITE_REQUISICOES) {
    res.setHeader("Retry-After", Math.ceil((registro.inicio + JANELA_MS - agora) / 1000));
    return res.status(429).json({ erro: "Muitas solicitações seguidas. Aguarde um minuto e tente de novo." });
  }
  next();
}

// Limpa registros antigos para o Map não crescer para sempre.
setInterval(() => {
  const agora = Date.now();
  for (const [ip, registro] of usoPorIp) {
    if (agora - registro.inicio > JANELA_MS) usoPorIp.delete(ip);
  }
}, JANELA_MS).unref();

app.post("/api/gerar-mensagem", limitarUsoIA, async (req, res) => {
  const resultado = await gerarMensagem(req.body, { apiKey: GEMINI_API_KEY, modelo: GEMINI_MODEL });
  if (resultado.status === 500 && !GEMINI_API_KEY) {
    resultado.corpo.erro = "GEMINI_API_KEY não configurada no servidor (.env).";
  }
  res.status(resultado.status).json(resultado.corpo);
});

// Qualquer rota de API não encontrada retorna JSON (evita HTML de erro cru)
app.use("/api", (req, res) => {
  res.status(404).json({ erro: "Rota não encontrada." });
});

// Demais rotas inexistentes
app.use((req, res) => {
  res.status(404).type("text/plain").send("Página não encontrada.");
});

app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ erro: "JSON da requisição inválido." });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ erro: "Requisição grande demais." });
  }
  // Erros do próprio Express com status 4xx (ex.: arquivo não encontrado)
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ erro: "Requisição inválida." });
  }
  next(err);
});

// Handler de erro genérico, para nunca vazar stack trace ao cliente
app.use((err, req, res, next) => {
  console.error("Erro inesperado no servidor:", err);
  if (res.headersSent) return next(err);
  res.status(500).json({ erro: "Erro interno do servidor." });
});

if (require.main === module) {
  if (!GEMINI_API_KEY) {
    console.warn("Aviso: GEMINI_API_KEY não definida no .env — o Gerador IA não vai funcionar.");
  }
  app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
  });
}

module.exports = { app };
