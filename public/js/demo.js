// ==========================================================================
// MODO DEMONSTRAÇÃO
// Abra o sistema com ?demo=1 no endereço (ex.: https://seu-site.netlify.app/?demo=1)
// para quem for avaliar o projeto já encontrar produtos, clientes e
// orçamentos de exemplo. Todos os dados são FICTÍCIOS.
// ==========================================================================
function modoDemoAtivo() {
  return lerTexto("orc_modo_demo") === "1";
}

// Gera um CNPJ com dígitos verificadores corretos a partir de 12 dígitos
function completarCNPJ(base12) {
  const calcDV = (base) => {
    let soma = 0, peso = base.length - 7;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * peso--;
      if (peso < 2) peso = 9;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const dv1 = calcDV(base12);
  return formatarCNPJ(base12 + dv1 + calcDV(base12 + dv1));
}

function montarDadosDemo() {
  const catalogo = CATALOGO_PADRAO.map(p => ({ ...p })).concat([
    { nome: "Gabinete Gamer Mid Tower Vidro Temperado 3 Fans", preco: "359.00", custo: "250.00", estoque: 7 },
    { nome: "Placa-Mãe B550M AM4 DDR4", preco: "749.00", custo: "590.00", estoque: 4 },
    { nome: "Monitor 24\" IPS 75Hz Full HD", preco: "699.00", custo: "560.00", estoque: 0 },
    { nome: "Kit Teclado e Mouse sem fio", preco: "129.90", custo: "75.00", estoque: 15 },
    { nome: "Nobreak 1200VA Bivolt", preco: "899.00", custo: "700.00", estoque: 2 },
    { nome: "Serviço de Montagem e Configuração", preco: "120.00" },
    // Peças AM5 / DDR5 para mostrar o montador avisando incompatibilidade
    { nome: "Processador AMD Ryzen 5 7600 3.8GHz AM5", preco: "1199.00", custo: "950.00", estoque: 3 },
    { nome: "Placa-Mãe B650M AM5 DDR5", preco: "1099.00", custo: "870.00", estoque: 2 },
    { nome: "Memória RAM Kingston Fury Beast 16GB DDR5 5200MHz", preco: "429.00", custo: "330.00", estoque: 6 },
    { nome: "Fonte MSI MAG A550BN 550W 80 Plus Bronze", preco: "349.00", custo: "270.00", estoque: 5 }
  ]);

  const clientes = [
    { cnpj: completarCNPJ("123456780001"), nome: "Escritório Contábil Exemplo Ltda (fictício)", whats: "34900000001" },
    { cnpj: completarCNPJ("987654320001"), nome: "Clínica Sorriso Demo (fictício)", whats: "34900000002" },
    { cnpj: completarCNPJ("555444330001"), nome: "Lan House Pixel Demo ME (fictício)", whats: "34900000003" },
    { cnpj: "123.456.789-09", nome: "João da Silva (fictício)", whats: "34900000004" }
  ];

  const dia = 86400000;
  const agora = Date.now();
  const dataBR = (ms) => new Date(ms).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  const isoDe = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  const modelos = [
    { cli: 0, dias: 9, status: STATUS.APROVADO, itens: [[4, 2], [2, 4], [0, 2]], pag: "vista" },
    { cli: 1, dias: 6, status: STATUS.APROVADO, itens: [[14, 3], [13, 3]], pag: "3x_sem" },
    { cli: 2, dias: 5, status: STATUS.PENDENTE, itens: [[7, 1], [5, 1], [3, 2], [9, 1], [10, 1]], pag: "10x_juros" },
    { cli: 3, dias: 4, status: STATUS.CANCELADO, itens: [[6, 1]], pag: "6x_juros" },
    { cli: 0, dias: 1, status: STATUS.PENDENTE, itens: [[12, 2], [0, 2]], pag: "boleto" },
    { cli: 2, dias: 0, status: STATUS.PENDENTE, itens: [[11, 1], [1, 1]], pag: "vista" }
  ];

  const historico = modelos.map((m, i) => {
    const criado = agora - m.dias * dia - 3600000;
    const cliente = clientes[m.cli];
    let subtotal = 0;
    const itens = m.itens.map(([idx, qtd]) => {
      const p = catalogo[idx];
      subtotal += Number(p.preco) * qtd;
      const item = { nome: p.nome, qtd: String(qtd), valor: formatarNumeroBR(p.preco), obs: lerEstoque(p) === 0 ? "Sob encomenda" : "Pronta entrega" };
      if (p.custo) item.custo = p.custo;
      return item;
    });
    const total = arredondar(subtotal * (1 + OPCOES_PAGAMENTO[m.pag].acrescimo));
    const numero = formatarNumeroOrcamento(i + 1);
    const validade = isoDe(criado + DIAS_VALIDADE_PADRAO * dia);
    const raw = {
      numero, tipoDocumento: somenteDigitos(cliente.cnpj).length === 11 ? "cpf" : "cnpj",
      cnpj: cliente.cnpj, nome: cliente.nome, whatsCliente: cliente.whats,
      whatsVendedor: "34900000000", vendedor: i % 2 ? "Carla (demo)" : "Vendedor Demo",
      tipoDesconto: "nenhum", valorDesconto: "0", condPag: m.pag,
      prevEntrega: "Imediato", validade, obsGerais: OBS_PADRAO, linkPagamento: "", itens
    };
    return {
      numero, cliente: cliente.nome, data: dataBR(criado), validade,
      total: formatarMoeda(total), status: m.status, timestampCriacao: criado,
      ...(m.status === STATUS.CANCELADO ? { motivoPerda: "Preço alto" } : {}),
      raw: JSON.stringify(raw)
    };
  });

  return { catalogo, clientes, historico };
}

function aplicarDadosDemo() {
  const { catalogo, clientes, historico } = montarDadosDemo();
  salvarCatalogo(catalogo);
  salvarClientes(clientes);
  salvarHistorico(historico);
  escreverArmazenamento("proximo_numero_orc", formatarNumeroOrcamento(historico.length + 1));
  escreverArmazenamento("orc_modo_demo", "1");
  removerArmazenamento("orc_rascunho_atual");
}

// Botão "Dados de exemplo" no painel de gestão
function carregarDadosDemo() {
  if (obterHistorico().length > 0 &&
      !confirm("Isso vai SUBSTITUIR o histórico, o catálogo e os clientes atuais por dados fictícios de demonstração.\n\nDica: exporte um backup antes. Continuar?")) {
    return;
  }
  aplicarDadosDemo();
  carregarRascunho();
  mostrarAvisoDemo();
  verificarAvisoCobranca();
  mudarAbaGestao("tab-dash");
}

// Sai do modo demonstração apagando os dados fictícios
function sairDoModoDemo() {
  if (!confirm("Apagar todos os dados de exemplo e começar do zero?")) return;
  salvarCatalogo(CATALOGO_PADRAO);
  salvarClientes([]);
  salvarHistorico([]);
  removerArmazenamento("proximo_numero_orc");
  removerArmazenamento("orc_rascunho_atual");
  removerArmazenamento("orc_modo_demo");
  if (location.search.includes("demo=1")) history.replaceState(null, "", location.pathname);
  carregarRascunho();
  mostrarAvisoDemo();
  verificarLembreteBackup();
  verificarAvisoCobranca();
}

function mostrarAvisoDemo() {
  document.getElementById("aviso-demo").style.display = modoDemoAtivo() ? "flex" : "none";
}

// Chamado na inicialização: ?demo=1 carrega os exemplos se o navegador ainda
// não tiver orçamentos (nunca apaga dados reais sem perguntar).
function iniciarModoDemoPelaURL() {
  const params = new URLSearchParams(location.search);
  if (params.get("demo") === "1" && obterHistorico().length === 0) {
    aplicarDadosDemo();
  }
  mostrarAvisoDemo();
}
