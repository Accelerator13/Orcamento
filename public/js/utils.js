// ==========================================================================
// UTILITÁRIOS
// ==========================================================================
function lerArmazenamento(chave, fallback) {
  try {
    const valor = localStorage.getItem(chave);
    return valor ? JSON.parse(valor) : fallback;
  } catch (erro) {
    console.error(`Dados inválidos em ${chave}. Usando valor padrão.`, erro);
    return fallback;
  }
}

function escreverArmazenamento(chave, valor) {
  try {
    localStorage.setItem(chave, typeof valor === "string" ? valor : JSON.stringify(valor));
    return true;
  } catch (erro) {
    console.error(`Não foi possível salvar ${chave}.`, erro);
    return false;
  }
}

function lerTexto(chave) {
  try { return localStorage.getItem(chave); } catch { return null; }
}

function removerArmazenamento(chave) {
  try { localStorage.removeItem(chave); } catch { /* ignora */ }
}

// Evita injeção de HTML/script quando nomes de produtos, clientes ou itens
// importados de um backup .json (ou digitados com caracteres como < > " )
// são inseridos na página via innerHTML.
function escapeHTML(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatarMoeda(numero) {
  return (Number(numero) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarNumeroBR(numero) {
  return (Number(numero) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// "R$ 1.234,56" / "1.234,56" → 1234.56
function lerMoedaBR(texto) {
  const limpo = String(texto ?? '').replace(/[^\d,]/g, '').replace(',', '.');
  return parseFloat(limpo) || 0;
}

function arredondar(valor) {
  return Math.round(valor * 100) / 100;
}

function somenteDigitos(valor) {
  return String(valor ?? '').replace(/\D/g, '');
}

// Monta o número no formato que o WhatsApp espera (55 + DDD + número).
// Retorna "" se o número não parecer válido.
function normalizarTelefone(valor) {
  let d = somenteDigitos(valor).replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return (d.length === 12 || d.length === 13) && d.startsWith("55") ? d : "";
}

function abrirWhatsApp(telefone, mensagem) {
  const numero = normalizarTelefone(telefone);
  const base = numero ? `https://api.whatsapp.com/send?phone=${numero}&text=` : `https://api.whatsapp.com/send?text=`;
  window.open(base + encodeURIComponent(mensagem), '_blank', 'noopener');
}

// Faz o navegador baixar um arquivo gerado na hora (PDF, JSON, CSV...)
function baixarArquivo(blob, nome) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
