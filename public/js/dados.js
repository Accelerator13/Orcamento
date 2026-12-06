// ==========================================================================
// CATÁLOGO E CRM (DADOS)
// ==========================================================================
function produtoValido(p) {
  return p && typeof p.nome === "string" && p.nome.trim() !== "";
}

// Estoque é opcional: null/"" = não controlado
function lerEstoque(p) {
  if (!p || p.estoque === undefined || p.estoque === null || p.estoque === "") return null;
  const n = parseInt(p.estoque, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

// Preço de custo é opcional: null = não cadastrado
function lerCusto(p) {
  if (!p || p.custo === undefined || p.custo === null || p.custo === "") return null;
  const n = parseFloat(p.custo);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function textoEstoque(p) {
  const e = lerEstoque(p);
  if (e === null) return "";
  return e > 0 ? `${e} em estoque` : "sem estoque";
}

function buscarClientesPorNome(texto) {
  const t = String(texto || "").trim().toLowerCase();
  if (t.length < 2) return [];
  return obterClientes().filter(c => c.nome.toLowerCase().includes(t)).slice(0, 15);
}

function obterCatalogo() {
  if (lerTexto("app_catalogo_prod") === null) {
    escreverArmazenamento("app_catalogo_prod", CATALOGO_PADRAO);
    return CATALOGO_PADRAO.map(p => ({ ...p }));
  }
  const catalogo = lerArmazenamento("app_catalogo_prod", null);
  return Array.isArray(catalogo) ? catalogo.filter(produtoValido) : CATALOGO_PADRAO.map(p => ({ ...p }));
}

function salvarCatalogo(cat) {
  escreverArmazenamento("app_catalogo_prod", cat);
}

function clienteValido(c) {
  return c && typeof c.cnpj === "string" && typeof c.nome === "string";
}

function obterClientes() {
  const clientes = lerArmazenamento("app_clientes_crm", []);
  return Array.isArray(clientes) ? clientes.filter(clienteValido) : [];
}

function salvarClientes(clientes) {
  escreverArmazenamento("app_clientes_crm", clientes);
}

function buscarClientePorCNPJ(cnpj) {
  const digitos = somenteDigitos(cnpj);
  if (!digitos) return null;
  return obterClientes().find(c => somenteDigitos(c.cnpj) === digitos) || null;
}

// O campo se chama "cnpj" por compatibilidade com os backups antigos, mas
// também guarda CPF (11 dígitos).
function salvarClienteNoCRM(cnpj, nome, whats) {
  cnpj = String(cnpj || "").trim();
  nome = String(nome || "").trim();
  if (!cnpj || !nome) return;
  const clientes = obterClientes();
  const cnpjLimpo = somenteDigitos(cnpj);
  const cnpjFormatado = (cnpjLimpo.length === 14 || cnpjLimpo.length === 11) ? formatarDocumento(cnpjLimpo) : cnpj;
  const index = clientes.findIndex(c => somenteDigitos(c.cnpj) === cnpjLimpo);

  if (index >= 0) {
    clientes[index].nome = nome;
    clientes[index].cnpj = cnpjFormatado;
    if (whats) clientes[index].whats = whats;
  } else {
    const novo = { cnpj: cnpjFormatado, nome };
    if (whats) novo.whats = whats;
    clientes.push(novo);
  }
  salvarClientes(clientes);
}
