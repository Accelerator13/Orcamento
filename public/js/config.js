// ==========================================================================
// CONFIGURAÇÕES E DADOS PADRÃO
// Carregado primeiro: os outros arquivos usam estas constantes.
// ==========================================================================
const CATALOGO_PADRAO = [
  { nome: "SSD Kingston NV2 1TB NVMe M.2", preco: "389.90", custo: "304.12", estoque: 8 },
  { nome: "SSD Kingston NV2 500GB NVMe M.2", preco: "249.00", custo: "194.22", estoque: 5 },
  { nome: "Memória RAM Kingston Fury Beast 8GB DDR4 3200MHz", preco: "179.00", custo: "139.62", estoque: 12 },
  { nome: "Memória RAM Kingston Fury Beast 16GB DDR4 3200MHz", preco: "320.00", custo: "249.60", estoque: 10 },
  { nome: "Processador AMD Ryzen 5 5600G 3.9GHz", preco: "890.00", custo: "694.20", estoque: 4 },
  { nome: "Processador AMD Ryzen 7 5700X 3.4GHz", preco: "1250.00", custo: "975.00", estoque: 2 },
  { nome: "Placa de Vídeo NVIDIA RTX 3060 12GB", preco: "1999.00", custo: "1559.22", estoque: 0 },
  { nome: "Placa de Vídeo NVIDIA RTX 4060 8GB", preco: "2250.00", custo: "1755.00", estoque: 3 },
  { nome: "Fonte XPG Core Reactor 850W 80 Plus Gold Modular", preco: "649.00", custo: "506.22", estoque: 6 }
];

const OPCOES_PAGAMENTO = {
  "vista":    { acrescimo: 0.00, texto: "Pagamento único sem acréscimo", parcelas: 1 },
  "2x_sem":   { acrescimo: 0.00, texto: "sem juros", parcelas: 2 },
  "3x_sem":   { acrescimo: 0.00, texto: "sem juros", parcelas: 3 },
  "6x_juros": { acrescimo: 0.05, texto: "c/ acréscimo", parcelas: 6 },
  "10x_juros":{ acrescimo: 0.08, texto: "c/ acréscimo", parcelas: 10 },
  "boleto":   { acrescimo: 0.00, texto: "Pagamento único sem acréscimo", parcelas: 1 },
  "outro":    { acrescimo: 0.00, texto: "", parcelas: 1 }
};

const LIMITE_DESCONTO = 0.20; // 20%
const STATUS = { PENDENTE: "🟡 Pendente", APROVADO: "🟢 Aprovado", CANCELADO: "🔴 Cancelado" };
// Dados da loja no topo do orçamento: ficam salvos só neste navegador
const CAMPOS_LOJA = ["header-nome", "header-cnpj", "header-endereco", "header-telefone", "header-site"];
const DIAS_VALIDADE_PADRAO = 3;      // validade da proposta (dias)
const DIAS_LEMBRETE_BACKUP = 7;      // avisa se o último backup tiver mais de 7 dias

// Texto padrão das observações (lido do HTML antes de qualquer rascunho ser carregado)
const OBS_PADRAO = document.getElementById("obs-gerais").value;

let divAtivaAutocompletar = null;
let controleBuscaCNPJ = null;
let ultimoCnpjBuscado = "";
let tipoDocumentoAtual = "cnpj";
// Enquanto um rascunho está sendo montado na tela, calcular() não roda a cada
// linha. Antes, ao restaurar um orçamento com desconto em R$, o desconto era
// comparado com o subtotal parcial (só da 1ª linha), disparava o alerta de
// 20% e era reduzido sem querer.
let carregandoRascunho = false;
