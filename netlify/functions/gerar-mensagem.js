// Versão "serverless" do Gerador IA para a Netlify.
// O netlify.toml redireciona /api/gerar-mensagem para esta função, então o
// site funciona igual ao "npm start" local. A chave fica nas variáveis de
// ambiente da Netlify (Site configuration → Environment variables).
const { gerarMensagem, MODELO_PADRAO } = require("../../lib/gerar-mensagem");

const CABECALHOS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

function responder(status, corpo) {
  return { statusCode: status, headers: CABECALHOS, body: JSON.stringify(corpo) };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { ...responder(405, { erro: "Use POST." }), headers: { ...CABECALHOS, Allow: "POST" } };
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
