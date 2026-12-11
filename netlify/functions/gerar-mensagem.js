// Versão "serverless" do Gerador IA para a Netlify.
// O netlify.toml redireciona /api/gerar-mensagem para esta função, então o
// site funciona igual ao "npm start" local. A chave fica nas variáveis de
// ambiente da Netlify (Site configuration → Environment variables).
const { gerarMensagem, MODELO_PADRAO } = require("../../lib/gerar-mensagem");
const { criarLimitador, origemPermitida, origensDaNetlify } = require("../../lib/protecao");

const CABECALHOS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

// Criado fora do handler para durar enquanto a instância da função estiver ativa
const limitador = criarLimitador({ limite: 10, janelaMs: 60 * 1000 });

function responder(status, corpo, extras = {}) {
  return { statusCode: status, headers: { ...CABECALHOS, ...extras }, body: JSON.stringify(corpo) };
}

function cabecalho(event, nome) {
  const headers = event.headers || {};
  return headers[nome] ?? headers[nome.toLowerCase()];
}

// IP real do visitante segundo a Netlify
function ipDoVisitante(event) {
  return cabecalho(event, "x-nf-client-connection-ip")
    || cabecalho(event, "client-ip")
    || (cabecalho(event, "x-forwarded-for") || "").split(",")[0].trim()
    || "desconhecido";
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return responder(405, { erro: "Use POST." }, { Allow: "POST" });
  }

  if (!origemPermitida(cabecalho(event, "origin"), origensDaNetlify())) {
    return responder(403, { erro: "Origem não permitida." });
  }

  const limite = limitador.verificar(ipDoVisitante(event));
  if (!limite.permitido) {
    return responder(429,
      { erro: "Muitas solicitações seguidas. Aguarde um minuto e tente de novo." },
      { "Retry-After": String(limite.tentarEmSegundos) });
  }

  if ((event.body || "").length > 10 * 1024) {
    return responder(413, { erro: "Requisição grande demais." });
  }

  let corpo;
  try {
    const texto = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "");
    corpo = JSON.parse(texto || "{}");
  } catch {
    return responder(400, { erro: "JSON da requisição inválido." });
  }

  const resultado = await gerarMensagem(corpo, {
    apiKey: process.env.GEMINI_API_KEY,
    modelo: process.env.GEMINI_MODEL || MODELO_PADRAO
  });
  return responder(resultado.status, resultado.corpo);
};
