// ==========================================================================
// WHATSAPP, LOGO, TEMA E LIMPEZA
// ==========================================================================
function enviarWhatsApp() {
  calcular();
  const numOrcamento = document.getElementById("num-orcamento").textContent;
  const nomeCliente = valorCampo("cliente-nome").trim() || "Cliente";
  const totalGeral = document.getElementById("total-display").textContent;
  const vendedor = valorCampo("responsavel-nome").trim();
  const whatsVendedor = valorCampo("vendedor-whats").trim();
  const linkPagamento = valorCampo("link-pagamento-input").trim();
  const prevEntrega = valorCampo("prev-entrega").trim();

  const selectPag = document.getElementById("cond-pag");
  const condPagamentoTexto = selectPag.options[selectPag.selectedIndex].text;
  const detalheParcela = document.getElementById("parcelas-detalhe").textContent.trim();

  let itensTexto = "";
  document.querySelectorAll("#tabela-produtos tr").forEach(linha => {
    const divNome = linha.querySelector(".prod-nome");
    const inputQtd = linha.querySelector(".qtd-input");
    const subtotal = linha.querySelector(".subtotal-cell").textContent;
    if (divNome && divNome.textContent.trim()) itensTexto += `• *${inputQtd.value}x* ${divNome.textContent.trim()} — ${subtotal}\n`;
  });

  if (!itensTexto) { alert("Adicione ao menos um item com descrição antes de enviar."); return; }

  let msg = `Olá, *${nomeCliente}*! Segue o resumo do seu orçamento:\n\n`;
  msg += `📄 *Código:* ${numOrcamento}\n🛍️ *Itens:*\n${itensTexto}\n`;
  if (document.getElementById("row-desconto").style.display !== "none") {
    msg += `🏷️ *Desconto:* ${document.getElementById("desconto-display").textContent}\n`;
  }
  msg += `💳 *Forma de Pagamento:* ${condPagamentoTexto}${detalheParcela ? ` (${detalheParcela})` : ""}\n`;
  if (prevEntrega) msg += `🚚 *Previsão de Entrega:* ${prevEntrega}\n`;
  const validade = formatarDataBR(valorCampo("validade-orcamento"));
  if (validade) msg += `📅 *Proposta válida até:* ${validade}\n`;
  msg += `💰 *VALOR TOTAL FINAL:* ${totalGeral}\n`;
  if (linkPagamento) msg += `\n🔗 *Link para pagamento:* ${linkPagamento}\n`;
  msg += `\nQualquer dúvida, estou à disposição!`;
  if (vendedor || whatsVendedor) {
    msg += `\n${vendedor ? `*${vendedor}*` : ""}${vendedor && whatsVendedor ? " — " : ""}${whatsVendedor}${nomeDaLoja() ? `\n${nomeDaLoja()}` : ""}`;
  }

  // Antes a mensagem ia para o número do PRÓPRIO vendedor. Agora vai para o
  // WhatsApp do cliente; sem ele, o WhatsApp abre para escolher o contato.
  abrirWhatsApp(valorCampo("cliente-whats"), msg);
}

const TAMANHO_MAX_LOGO = 400; // px — mantém a imagem leve no armazenamento do navegador

function alterarLogo(input) {
  const arquivo = input.files && input.files[0];
  input.value = "";
  if (!arquivo) return;
  if (!arquivo.type.startsWith("image/")) { alert("Escolha um arquivo de imagem."); return; }

  const leitor = new FileReader();
  leitor.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      // Reduz a imagem antes de salvar: uma foto grande estourava o limite do
      // localStorage (~5 MB) e o logo não era salvo, sem aviso nenhum.
      const escala = Math.min(1, TAMANHO_MAX_LOGO / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * escala));
      canvas.height = Math.max(1, Math.round(img.height * escala));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/png");
      document.getElementById("logo-img").src = dataUrl;
      if (!escreverArmazenamento("orc_logo_custom", dataUrl)) {
        alert("O logo foi trocado nesta tela, mas não pôde ser salvo (armazenamento cheio).");
      }
    };
    img.onerror = () => alert("Não foi possível abrir essa imagem.");
    img.src = e.target.result;
  };
  leitor.readAsDataURL(arquivo);
}

function alternarModoEscuro() {
  const ativo = document.body.classList.toggle("dark-theme");
  escreverArmazenamento("orc_modo_escuro", ativo ? "1" : "0");
  document.getElementById("btn-dark-mode").textContent = ativo ? "☀️ Modo Claro" : "🌙 Modo Escuro";
}

function limparOrcamento() {
  if (!confirm("Redefinir orçamento atual?")) return;
  carregandoRascunho = true;
  try {
    removerArmazenamento("orc_rascunho_atual");
    ["cliente-cnpj", "cliente-nome", "cliente-whats", "link-pagamento-input"].forEach(id => definirCampo(id, ""));
    definirCampo("valor-desconto", "0");
    definirCampo("tipo-desconto", "nenhum");
    definirCampo("cond-pag", "vista");
    definirCampo("prev-entrega", "Imediato");
    definirCampo("validade-orcamento", dataISODaquiA(DIAS_VALIDADE_PADRAO));
    definirTipoDocumento("cnpj");
    definirCampo("obs-gerais", OBS_PADRAO);
    // Vendedor e WhatsApp do vendedor são mantidos: normalmente é a mesma pessoa
    ultimoCnpjBuscado = "";
    document.getElementById("cliente-cnpj").classList.remove("campo-invalido");
    document.getElementById("num-orcamento").textContent = obterProximoNumero();
    document.getElementById("tabela-produtos").innerHTML = "";
    adicionarNovaLinha();
  } finally {
    carregandoRascunho = false;
  }
  calcular();
}
