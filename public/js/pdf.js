// ==========================================================================
// PDF DIRETO (html2pdf.js)
// A biblioteca só é baixada na primeira vez que alguém clica em "Baixar PDF",
// para não deixar a abertura do sistema mais lenta.
// ==========================================================================
const URL_HTML2PDF = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
let carregamentoHtml2pdf = null;

function carregarHtml2pdf() {
  if (window.html2pdf) return Promise.resolve(window.html2pdf);
  if (carregamentoHtml2pdf) return carregamentoHtml2pdf;
  carregamentoHtml2pdf = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = URL_HTML2PDF;
    script.crossOrigin = "anonymous";
    script.referrerPolicy = "no-referrer";
    script.onload = () => window.html2pdf ? resolve(window.html2pdf) : reject(new Error("html2pdf indisponível"));
    script.onerror = () => { carregamentoHtml2pdf = null; reject(new Error("Falha ao baixar html2pdf")); };
    document.head.appendChild(script);
  });
  return carregamentoHtml2pdf;
}

// Texto que um campo mostra na tela (select = opção escolhida, data = dd/mm/aaaa)
function textoDoCampo(campo) {
  if (campo.tagName === "SELECT") return campo.selectedIndex >= 0 ? campo.options[campo.selectedIndex].text : "";
  if (campo.type === "date") return formatarDataBR(campo.value);
  return campo.value;
}

// Cópia "só leitura" do orçamento: troca inputs por texto e remove botões.
// Assim o PDF não sai com bordas de formulário, setas de select ou textos de
// exemplo (placeholder), e textos compridos quebram linha em vez de cortar.
function criarDocumentoEstatico() {
  const original = document.getElementById("orcamento-card");
  const copia = original.cloneNode(true);
  copia.removeAttribute("id");
  copia.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));

  const camposOriginais = original.querySelectorAll("input, select, textarea");
  const camposCopia = copia.querySelectorAll("input, select, textarea");
  camposCopia.forEach((campo, i) => {
    const origem = camposOriginais[i];
    if (!origem || origem.type === "file" || origem.closest(".no-print")) { campo.remove(); return; }
    const texto = document.createElement(origem.tagName === "TEXTAREA" ? "div" : "span");
    texto.className = "valor-estatico" + (origem.tagName === "TEXTAREA" ? " bloco" : "");
    texto.textContent = textoDoCampo(origem);
    campo.replaceWith(texto);
  });

  copia.querySelectorAll(".no-print, .spinner, .autocomplete-suggestions").forEach(el => el.remove());
  // Campos do cliente que ficaram em branco não aparecem no PDF
  copia.querySelectorAll(".client-box .field").forEach(campo => {
    const valor = campo.querySelector(".valor-estatico");
    if (!valor || !valor.textContent.trim()) campo.remove();
  });
  copia.querySelectorAll("[contenteditable]").forEach(el => el.removeAttribute("contenteditable"));
  // O custo (margem) é só do vendedor: não pode ir junto nem escondido
  copia.querySelectorAll("[data-custo]").forEach(el => el.removeAttribute("data-custo"));
  copia.querySelectorAll("[style*='display: none']").forEach(el => {
    if (el.tagName === "TR") el.remove();
  });
  copia.classList.add("pdf-export");
  return copia;
}

function nomeArquivoPDF() {
  const numero = document.getElementById("num-orcamento").textContent.trim();
  const cliente = valorCampo("cliente-nome").trim();
  // Só letras, números, espaço, ponto, hífen e sublinhado (evita erro ao salvar)
  const limpar = t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w .-]/g, "").replace(/\s+/g, " ").trim();
  return `${limpar(numero)}${cliente ? " - " + limpar(cliente).slice(0, 60) : ""}.pdf`;
}

async function gerarPDFDoOrcamento() {
  const html2pdf = await carregarHtml2pdf();
  const cupom = document.getElementById("orcamento-card").classList.contains("layout-cupom");
  const documento = criarDocumentoEstatico();
  const larguraPx = cupom ? 302 : 760; // 80mm ou largura útil de um A4
  documento.style.width = larguraPx + "px";

  // O PDF sempre sai no tema claro, mesmo com o modo escuro ligado
  const estavaEscuro = document.body.classList.contains("dark-theme");
  document.body.classList.remove("dark-theme");

  // Precisa estar na página para medir a altura (cupom) — fica fora da tela
  const area = document.createElement("div");
  area.className = "pdf-area-temporaria";
  area.appendChild(documento);
  document.body.appendChild(area);

  try {
    const formato = cupom
      ? [80, Math.ceil(documento.offsetHeight * 80 / larguraPx) + 8]
      : "a4";
    return await html2pdf()
      .set({
        margin: cupom ? 3 : [8, 10, 10, 10],
        filename: nomeArquivoPDF(),
        image: { type: "jpeg", quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
        jsPDF: { unit: "mm", format: formato, orientation: "portrait" },
        pagebreak: { mode: ["css", "legacy"], avoid: ["tr", ".obs-box", ".signature-container"] }
      })
      .from(documento)
      .outputPdf("blob");
  } finally {
    area.remove();
    if (estavaEscuro) document.body.classList.add("dark-theme");
  }
}

async function salvarEBaixarPDF() {
  if (!salvarOrcamentoNoHistorico("gerar o PDF")) return;

  const botao = document.getElementById("btn-pdf");
  const textoOriginal = botao.textContent;
  botao.disabled = true;
  botao.textContent = "⏳ Gerando PDF...";

  try {
    const blob = await gerarPDFDoOrcamento();
    const nome = nomeArquivoPDF();
    const arquivo = new File([blob], nome, { type: "application/pdf" });

    // No celular: abre o menu de compartilhar (dá para mandar direto no WhatsApp)
    const ehCelular = window.matchMedia("(pointer: coarse)").matches;
    if (ehCelular && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo], title: nome });
        return;
      } catch (erro) {
        if (erro.name === "AbortError") return; // vendedor fechou o menu
      }
    }
    baixarArquivo(blob, nome);
  } catch (erro) {
    console.error("Erro ao gerar PDF:", erro);
    if (confirm("Não foi possível gerar o PDF agora (é preciso internet na primeira vez).\n\nQuer abrir a impressão? Lá você pode escolher \"Salvar como PDF\".")) {
      window.print();
    }
  } finally {
    botao.disabled = false;
    botao.textContent = textoOriginal;
  }
}
