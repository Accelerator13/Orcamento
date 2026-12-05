// ==========================================================================
// ASSISTENTE DE IA PARA WHATSAPP
// ==========================================================================
function abrirGeradorIA() {
  abrirModal("modal-ia");
  document.getElementById("ia-objetivo").focus();
}

function fecharGeradorIA() {
  fecharModal("modal-ia");
}

function copiarTextoIA(evt) {
  const campoResultado = document.getElementById("ia-resultado");
  const texto = campoResultado.value;
  if (!texto) { alert("Não há texto para copiar ainda."); return; }

  const btn = evt ? evt.currentTarget : null;
  if (btn && !btn.dataset.textoOriginal) btn.dataset.textoOriginal = btn.textContent;

  const marcarComoCopiado = () => {
    if (!btn) return;
    btn.textContent = "✅ Copiado!";
    clearTimeout(btn._timerCopia);
    btn._timerCopia = setTimeout(() => { btn.textContent = btn.dataset.textoOriginal; }, 1500);
  };

  const copiaAlternativa = () => {
    campoResultado.select();
    if (document.execCommand("copy")) marcarComoCopiado();
    else alert("Não foi possível copiar automaticamente. Selecione o texto e use Ctrl+C.");
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto).then(marcarComoCopiado).catch(copiaAlternativa);
  } else {
    copiaAlternativa();
  }
}

async function gerarTextoComIA() {
  const objetivo = document.getElementById("ia-objetivo").value.trim();
  const tom = document.getElementById("ia-tom").value;
  const campoResultado = document.getElementById("ia-resultado");
  const botaoGerar = document.getElementById("btn-gerar-ia");
  const textoOriginalBotao = botaoGerar.textContent;

  if (!objetivo) {
    alert("Por favor, digite o objetivo da mensagem!");
    return;
  }

  if (location.protocol === "file:") {
    campoResultado.value = "O Gerador IA precisa do servidor.\n\nAbra um terminal na pasta do projeto, rode: npm start\nDepois acesse http://localhost:3000 (não abra o index.html direto).";
    return;
  }

  campoResultado.value = "🤖 A IA está processando a melhor estratégia... Por favor, aguarde.";
  botaoGerar.disabled = true;
  botaoGerar.setAttribute("aria-busy", "true");
  botaoGerar.textContent = "⏳ Gerando...";

  // A chave da API nunca fica no navegador: a chamada vai para o nosso
  // servidor (server.js), que guarda a chave em segredo no .env.
  try {
    const response = await fetch("/api/gerar-mensagem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ objetivo, tom })
    });

    let data = {};
    let respostaDoNossoServidor = true;
    try { data = await response.json(); } catch { respostaDoNossoServidor = false; }

    // Resposta que não é JSON = a página não está sendo servida pelo server.js
    // (ex.: Live Server do VS Code na porta 5500, ou hospedagem só de arquivos
    // como Netlify/GitHub Pages). Esses servidores respondem 404/405 ao POST.
    if (!respostaDoNossoServidor) {
      console.error("Gerador de IA: resposta não-JSON", response.status);
      campoResultado.value =
        `Erro: o Gerador IA não encontrou o servidor do sistema (HTTP ${response.status}).\n\n` +
        `A página foi aberta por um servidor que só mostra arquivos (por exemplo, o Live Server do VS Code ou uma hospedagem estática) e não executa o server.js.\n\n` +
        `Para usar a IA:\n1. Abra um terminal na pasta do projeto\n2. Rode: npm start\n3. Acesse http://localhost:3000`;
      return;
    }

    if (!response.ok || data.erro) {
      console.error("Erro do gerador de IA:", response.status, data.erro);
      campoResultado.value = `Erro: ${data.erro || `falha desconhecida (HTTP ${response.status})`}`;
      if (response.status === 500 && /GEMINI_API_KEY/.test(data.erro || "")) {
        campoResultado.value += "\n\nConfigure a GEMINI_API_KEY no arquivo .env e reinicie o servidor.";
      }
      return;
    }

    campoResultado.value = data.texto || "A IA não retornou texto. Tente novamente.";
  } catch (error) {
    console.error("Erro ao conectar com o servidor:", error);
    campoResultado.value = "Erro de conexão com o servidor.\n\nInicie a aplicação com: npm start\nDepois abra http://localhost:3000.";
  } finally {
    botaoGerar.disabled = false;
    botaoGerar.removeAttribute("aria-busy");
    botaoGerar.textContent = textoOriginalBotao;
  }
}
