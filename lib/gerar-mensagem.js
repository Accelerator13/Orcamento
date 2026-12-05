// Lógica do Gerador IA, compartilhada entre:
//  - server.js (rodando no seu computador com "npm start")
//  - netlify/functions/gerar-mensagem.js (rodando na Netlify)
// Assim a regra (validação, prompt, chamada ao Gemini) fica num lugar só.

// Tons aceitos (os mesmos do <select id="ia-tom">). Aceitar qualquer texto
// abria espaço para alguém mandar instruções no lugar do tom.
const TONS_PERMITIDOS = [
  "profissional e polido",
  "descontraído, amigável e gamer",
  "urgente e focado em escassez"
];

const MODELO_PADRAO = "gemini-4-hydrogen";
const TIMEOUT_MS = 15000;

// Confere o pedido. Retorna { erro, status } ou { objetivo, tom }.
function validarPedido(corpo) {
  const { objetivo, tom } = corpo || {};
  if (!objetivo || typeof objetivo !== "string" || !objetivo.trim()) {
    return { status: 400, erro: "Informe o objetivo da mensagem." };
  }
  if (objetivo.length > 300) {
    return { status: 400, erro: "Objetivo muito longo (máximo 300 caracteres)." };
  }
  if (!TONS_PERMITIDOS.includes(tom)) {
    return { status: 400, erro: "Tom da mensagem inválido." };
  }
  return { objetivo: objetivo.trim(), tom };
}

function montarPrompt(objetivo, tom) {
  return `Você é um especialista em copywriting para WhatsApp focado em vendas de hardware e tecnologia.
Escreva em português do Brasil.
Gere uma mensagem altamente persuasiva para o WhatsApp com base nisto:
- Objetivo: ${objetivo}
- Tom do texto: ${tom}

Regras obrigatórias de formatação:
1. Use quebras de linha para deixar o texto leve no celular.
2. Use negritos do WhatsApp (*texto*) nas palavras mais importantes.
3. Use emojis adequados (computadores, foguetes, checkmarks), sem exagerar.
4. Termine com uma Chamada para Ação (CTA) clara.
Não adicione nenhuma introdução como 'Aqui está o seu texto:', devolva apenas a mensagem pronta para enviar.`;
}

// Faz todo o trabalho e devolve { status, corpo } pronto para responder.
async function gerarMensagem(corpoPedido, { apiKey, modelo = MODELO_PADRAO, fetchFn = fetch } = {}) {
  const pedido = validarPedido(corpoPedido);
  if (pedido.erro) return { status: pedido.status, corpo: { erro: pedido.erro } };

  if (!apiKey) {
    return { status: 500, corpo: { erro: "GEMINI_API_KEY não configurada no servidor." } };
  }

  const controle = new AbortController();
  const timeoutId = setTimeout(() => controle.abort(), TIMEOUT_MS);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`;
    const resposta = await fetchFn(url, {
      method: "POST",
      // A chave vai no cabeçalho, e não na URL, para não aparecer em logs.
      // Funciona com chaves novas (AQ.) e antigas (AIza).
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: montarPrompt(pedido.objetivo, pedido.tom) }] }] }),
      signal: controle.signal
    });

    let dados;
    try {
      dados = await resposta.json();
    } catch {
      console.error(`Resposta não-JSON da API do Gemini (HTTP ${resposta.status}).`);
      return { status: 502, corpo: { erro: "A IA respondeu em um formato inesperado. Tente novamente." } };
    }

    if (!resposta.ok || dados.error) {
      console.error("Erro da API do Gemini:", dados.error || resposta.status);
      return { status: 502, corpo: { erro: (dados.error && dados.error.message) || "Erro ao consultar a IA." } };
    }

    const texto = dados.candidates?.[0]?.content?.parts
      ?.map(parte => parte.text || "")
      .join("")
      .trim();
    if (!texto) return { status: 502, corpo: { erro: "A IA não retornou um texto válido." } };

    return { status: 200, corpo: { texto } };
  } catch (err) {
    if (err.name === "AbortError") {
      console.error("Timeout ao consultar a API do Gemini.");
      return { status: 504, corpo: { erro: "A IA demorou demais para responder. Tente novamente." } };
    }
    console.error("Erro ao conectar com a API do Gemini:", err);
    return { status: 500, corpo: { erro: "Erro de conexão com a API do Gemini." } };
  } finally {
    clearTimeout(timeoutId);
  }
}

module.exports = { TONS_PERMITIDOS, MODELO_PADRAO, validarPedido, montarPrompt, gerarMensagem };
