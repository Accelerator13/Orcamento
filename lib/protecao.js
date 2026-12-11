// Proteções do endpoint da IA, compartilhadas entre o server.js (Express)
// e a função da Netlify. Ficam aqui para a regra ser uma só e testável.

// --------------------------------------------------------------------------
// Limite de uso por IP (rate limiting)
// --------------------------------------------------------------------------
// Janela fixa: cada IP pode fazer até `limite` pedidos a cada `janelaMs`.
// Na Netlify a memória vale só enquanto a mesma instância da função está
// "quente", então ali o limite é uma primeira barreira (melhor que nada), e
// não uma garantia absoluta. Para algo rígido seria preciso guardar a
// contagem fora da função (ex.: Redis/Upstash).
function criarLimitador({ limite = 10, janelaMs = 60 * 1000, maxIps = 5000 } = {}) {
  const usoPorIp = new Map();

  function limparAntigos(agora) {
    for (const [ip, registro] of usoPorIp) {
      if (agora - registro.inicio > janelaMs) usoPorIp.delete(ip);
    }
  }

  // Devolve { permitido: true } ou { permitido: false, tentarEmSegundos }
  function verificar(ip, agora = Date.now()) {
    const chave = ip || "desconhecido";
    const registro = usoPorIp.get(chave);

    if (!registro || agora - registro.inicio > janelaMs) {
      // Evita que o Map cresça sem limite se vierem muitos IPs diferentes
      if (usoPorIp.size >= maxIps) limparAntigos(agora);
      usoPorIp.set(chave, { inicio: agora, total: 1 });
      return { permitido: true };
    }

    registro.total++;
    if (registro.total > limite) {
      const tentarEmSegundos = Math.max(1, Math.ceil((registro.inicio + janelaMs - agora) / 1000));
      return { permitido: false, tentarEmSegundos };
    }
    return { permitido: true };
  }

  return { verificar, limparAntigos, tamanho: () => usoPorIp.size };
}

// --------------------------------------------------------------------------
// Origem da requisição (quem pode chamar o endpoint pelo navegador)
// --------------------------------------------------------------------------
// O navegador sempre manda o cabeçalho Origin num POST feito com fetch. Se ele
// vier de um site que não é o nosso, recusamos — assim outro site não consegue
// usar a nossa chave do Gemini a partir do navegador dos visitantes dele.
// Pedidos sem Origin (curl, scripts) não são de navegador; para eles quem
// segura o abuso é o limite por IP.
function normalizarOrigem(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function origemPermitida(origem, permitidas) {
  if (!origem) return true;
  const lista = permitidas.map(normalizarOrigem).filter(Boolean);
  // Sem nenhuma origem configurada não dá para saber qual é o "nosso" site;
  // nesse caso não bloqueamos, para não derrubar o próprio site por engano.
  if (lista.length === 0) return true;
  const alvo = normalizarOrigem(origem);
  if (!alvo) return false;
  return lista.includes(alvo);
}

// Origens aceitas na Netlify: o endereço principal do site e o do deploy
// (a Netlify preenche URL, DEPLOY_PRIME_URL e DEPLOY_URL sozinha), mais uma
// extra opcional em ALLOWED_ORIGIN (ex.: domínio próprio).
function origensDaNetlify(env = process.env) {
  return [env.URL, env.DEPLOY_PRIME_URL, env.DEPLOY_URL, env.ALLOWED_ORIGIN].filter(Boolean);
}

module.exports = { criarLimitador, origemPermitida, origensDaNetlify };
