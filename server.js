// Servidor simples: serve os arquivos do site e esconde a chave da IA do navegador.
require("dotenv").config({ quiet: true });
const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-4-hydrogen";
// O site e a API são servidos pelo mesmo servidor, então o navegador não
// precisa de CORS. Só liberamos outra origem se ALLOWED_ORIGIN estiver
// definido no .env — antes o padrão era "*", o que deixava qualquer site
// usar a sua chave do Gemini.
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN;

// Tons aceitos pelo gerador (os mesmos do <select id="ia-tom">). Aceitar
// qualquer texto abria espaço para alguém mandar instruções no lugar do tom.
const TONS_PERMITIDOS = [
  "profissional e polido",
  "descontraído, amigável e gamer",
  "urgente e focado em escassez"
];

if (ALLOWED_ORIGIN) app.use(cors({ origin: ALLOWED_ORIGIN }));
app.use(express.json({ limit: "10kb" }));

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

// Só os arquivos públicos do orçamento ficam acessíveis. O servidor nunca
// expõe server.js, .env, package.json etc.
const ARQUIVOS_PUBLICOS = {
  "/": "index.html",
  "/index.html": "index.html",
  "/style.css": "style.css",
  "/script.js": "script.js",
  "/logo.png": "logo.png"
};
for (const [rota, arquivo] of Object.entries(ARQUIVOS_PUBLICOS)) {
  app.get(rota, (req, res) => res.sendFile(path.join(__dirname, arquivo)));
}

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
  const { objetivo, tom } = req.body || {};
  if (!objetivo || typeof objetivo !== "string" || !objetivo.trim()) {
    return res.status(400).json({ erro: "Informe o objetivo da mensagem." });
  }
  if (objetivo.length > 300) {
    return res.status(400).json({ erro: "Objetivo muito longo (máximo 300 caracteres)." });
  }
  if (!TONS_PERMITIDOS.includes(tom)) {
    return res.status(400).json({ erro: "Tom da mensagem inválido." });
  }
  if (!GEMINI_API_KEY) {
    return res.status(500).json({ erro: "GEMINI_API_KEY não configurada no servidor (.env)." });
  }

  const prompt = `Você é um especialista em copywriting para WhatsApp focado em vendas de hardware e tecnologia.
Escreva em português do Brasil.
Gere uma mensagem altamente persuasiva para o WhatsApp com base nisto:
- Objetivo: ${objetivo.trim()}
- Tom do texto: ${tom}

Regras obrigatórias de formatação:
1. Use quebras de linha para deixar o texto leve no celular.
2. Use negritos do WhatsApp (*texto*) nas palavras mais importantes.
3. Use emojis adequados (computadores, foguetes, checkmarks), sem exagerar.
4. Termine com uma Chamada para Ação (CTA) clara.
Não adicione nenhuma introdução como 'Aqui está o seu texto:', devolva apenas a mensagem pronta para enviar.`;

  const controle = new AbortController();
  const timeoutId = setTimeout(() => controle.abort(), 15000);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;
    const response = await fetch(url, {
      method: "POST",
      // A chave vai no cabeçalho, e não na URL, para não aparecer em logs.
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      signal: controle.signal
    });

    let data;
    try {
      data = await response.json();
    } catch {
      console.error(`Resposta não-JSON da API do Gemini (HTTP ${response.status}).`);
      return res.status(502).json({ erro: "A IA respondeu em um formato inesperado. Tente novamente." });
    }

    if (!response.ok || data.error) {
      console.error("Erro da API do Gemini:", data.error || response.status);
      return res.status(502).json({ erro: (data.error && data.error.message) || "Erro ao consultar a IA." });
    }

    const texto = data.candidates?.[0]?.content?.parts
      ?.map(parte => parte.text || "")
      .join("")
      .trim();
    if (!texto) {
      return res.status(502).json({ erro: "A IA não retornou um texto válido." });
    }

    res.json({ texto });
  } catch (err) {
    if (err.name === "AbortError") {
      console.error("Timeout ao consultar a API do Gemini.");
      return res.status(504).json({ erro: "A IA demorou demais para responder. Tente novamente." });
    }
    console.error("Erro ao conectar com a API do Gemini:", err);
    res.status(500).json({ erro: "Erro de conexão com a API do Gemini." });
  } finally {
    clearTimeout(timeoutId);
  }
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
