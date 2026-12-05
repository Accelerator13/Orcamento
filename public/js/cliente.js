// ==========================================================================
// CLIENTE: CNPJ / CPF (MÁSCARA, VALIDAÇÃO, BRASIL API) E BUSCA NO CRM
// ==========================================================================
// Formata o CNPJ digitado como 00.000.000/0000-00, sem travar o cursor.
function formatarCNPJ(valor) {
  const digitos = somenteDigitos(valor).slice(0, 14);
  return digitos
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

// 000.000.000-00
function formatarCPF(valor) {
  const digitos = somenteDigitos(valor).slice(0, 11);
  return digitos
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}

// Escolhe a máscara pelo tamanho: até 11 dígitos = CPF, mais que isso = CNPJ
function formatarDocumento(valor) {
  return somenteDigitos(valor).length <= 11 ? formatarCPF(valor) : formatarCNPJ(valor);
}

// Confere os dígitos verificadores do CNPJ (evita consultar a API com CNPJ digitado errado)
function cnpjValido(valor) {
  const c = somenteDigitos(valor);
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const calcDV = (base) => {
    let soma = 0, peso = base.length - 7;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * peso--;
      if (peso < 2) peso = 9;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const dv1 = calcDV(c.slice(0, 12));
  const dv2 = calcDV(c.slice(0, 12) + dv1);
  return c.endsWith(`${dv1}${dv2}`);
}

function cpfValido(valor) {
  const c = somenteDigitos(valor);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const calcDV = (base) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const dv1 = calcDV(c.slice(0, 9));
  const dv2 = calcDV(c.slice(0, 9) + dv1);
  return c.endsWith(`${dv1}${dv2}`);
}

function documentoValido(valor) {
  const d = somenteDigitos(valor);
  return d.length === 11 ? cpfValido(d) : cnpjValido(d);
}

// Troca o campo entre CNPJ (empresa) e CPF (pessoa física)
function definirTipoDocumento(tipo) {
  tipoDocumentoAtual = tipo === "cpf" ? "cpf" : "cnpj";
  const campo = document.getElementById("cliente-cnpj");
  const label = document.getElementById("label-documento");
  document.getElementById("tipo-documento").value = tipoDocumentoAtual;
  if (tipoDocumentoAtual === "cpf") {
    label.textContent = "CPF do Cliente";
    campo.placeholder = "Digite (Ex: 123.456.789-09)";
    campo.maxLength = 14;
  } else {
    label.textContent = "CNPJ do Cliente";
    campo.placeholder = "Cole ou digite (Ex: 47.960.950/0001-21)";
    campo.maxLength = 18;
  }
}

function mudarTipoDocumento() {
  definirTipoDocumento(document.getElementById("tipo-documento").value);
  const campo = document.getElementById("cliente-cnpj");
  campo.value = "";
  ultimoCnpjBuscado = "";
  campo.classList.remove("campo-invalido");
  campo.focus();
  salvarEstadoAtualNoLocalStorage();
}

function pararIndicadorBusca() {
  const campoCnpj = document.getElementById("cliente-cnpj");
  document.getElementById("cnpj-spinner").style.display = "none";
  campoCnpj.classList.remove("campo-buscando");
  document.getElementById("cliente-nome").placeholder = "Razão Social / Nome (busca nos clientes salvos)";
}

function marcarDocumentoInvalido(campo, mensagem) {
  campo.classList.add("campo-invalido");
  campo.setAttribute("aria-invalid", "true");
  campo.title = mensagem;
}

// Chamado a cada digitação no campo de documento (oninput no HTML)
function buscarCNPJ() {
  const campoCnpj = document.getElementById("cliente-cnpj");
  const ehCPF = tipoDocumentoAtual === "cpf";
  const tamanhoCompleto = ehCPF ? 11 : 14;

  const posicaoCursor = campoCnpj.selectionStart;
  const tamanhoAntes = campoCnpj.value.length;
  campoCnpj.value = ehCPF ? formatarCPF(campoCnpj.value) : formatarCNPJ(campoCnpj.value);
  const diferenca = campoCnpj.value.length - tamanhoAntes;
  if (document.activeElement === campoCnpj && posicaoCursor !== null) {
    const pos = Math.max(0, posicaoCursor + diferenca);
    campoCnpj.setSelectionRange(pos, pos);
  }

  const doc = somenteDigitos(campoCnpj.value);
  const campoNome = document.getElementById("cliente-nome");

  campoCnpj.classList.remove("campo-invalido");
  campoCnpj.removeAttribute("aria-invalid");
  campoCnpj.title = "";

  if (doc.length !== tamanhoCompleto) {
    ultimoCnpjBuscado = "";
    if (controleBuscaCNPJ) {
      controleBuscaCNPJ.abort();
      controleBuscaCNPJ = null;
      pararIndicadorBusca();
    }
    return;
  }

  // Mesmo documento já consultado: não consulta de novo (nem apaga o nome editado)
  if (doc === ultimoCnpjBuscado) return;

  if (ehCPF ? !cpfValido(doc) : !cnpjValido(doc)) {
    marcarDocumentoInvalido(campoCnpj, `${ehCPF ? "CPF" : "CNPJ"} inválido — confira os números digitados.`);
    return;
  }

  ultimoCnpjBuscado = doc;

  // Cliente já cadastrado no CRM: preenche na hora, sem depender da internet
  const clienteSalvo = buscarClientePorCNPJ(doc);
  if (clienteSalvo) {
    preencherCliente(clienteSalvo);
    return;
  }

  // CPF não tem consulta pública: o vendedor digita o nome
  if (ehCPF) {
    if (!campoNome.value.trim()) campoNome.focus();
    return;
  }

  if (controleBuscaCNPJ) controleBuscaCNPJ.abort();
  document.getElementById("cnpj-spinner").style.display = "block";
  campoCnpj.classList.add("campo-buscando");
  // O nome que já estava no campo não é apagado; só mostramos o aviso no placeholder
  campoNome.placeholder = "Buscando dados na Receita Federal...";

  const controleBuscaAtual = new AbortController();
  controleBuscaCNPJ = controleBuscaAtual;
  let expirou = false;
  const timeoutId = setTimeout(() => { expirou = true; controleBuscaAtual.abort(); }, 8000);

  fetch(`https://brasilapi.com.br/api/cnpj/v1/${doc}`, { signal: controleBuscaAtual.signal })
    .then(res => {
      if (res.status === 404) throw new Error("nao-encontrado");
      if (!res.ok) throw new Error("falha");
      return res.json();
    })
    .then(data => {
      if (controleBuscaCNPJ !== controleBuscaAtual) return;
      const razao = data.razao_social || data.nome_fantasia || "";
      if (razao) {
        campoNome.value = razao;
        salvarClienteNoCRM(campoCnpj.value, razao, document.getElementById("cliente-whats").value.trim());
      }
      calcular();
    })
    .catch((erro) => {
      if (controleBuscaCNPJ !== controleBuscaAtual) return;
      if (controleBuscaAtual.signal.aborted && !expirou) return; // cancelado porque o usuário mudou o CNPJ
      ultimoCnpjBuscado = ""; // permite tentar de novo
      if (erro.message === "nao-encontrado") {
        alert("CNPJ não encontrado na Receita Federal. Insira os dados do cliente manualmente.");
      } else {
        alert("Não foi possível consultar o CNPJ agora (sem internet ou serviço fora do ar). Insira os dados do cliente manualmente.");
      }
    })
    .finally(() => {
      clearTimeout(timeoutId);
      if (controleBuscaCNPJ !== controleBuscaAtual) return;
      controleBuscaCNPJ = null;
      pararIndicadorBusca();
    });
}

// ==========================================================================
// AUTOCOMPLETAR CRM CLIENTES (POR DOCUMENTO E POR NOME)
// ==========================================================================
function esconderSugestoesCliente() {
  document.getElementById("crm-suggest-list").style.display = "none";
  document.getElementById("nome-suggest-list").style.display = "none";
}

function preencherCliente(c) {
  definirTipoDocumento(somenteDigitos(c.cnpj).length === 11 ? "cpf" : "cnpj");
  document.getElementById("cliente-cnpj").value = c.cnpj;
  document.getElementById("cliente-nome").value = c.nome;
  if (c.whats) document.getElementById("cliente-whats").value = c.whats;
  ultimoCnpjBuscado = somenteDigitos(c.cnpj);
  document.getElementById("cliente-cnpj").classList.remove("campo-invalido");
  esconderSugestoesCliente();
  calcular();
}

function mostrarSugestoesCliente(caixa, clientes) {
  if (clientes.length === 0) { caixa.style.display = "none"; return; }
  caixa.innerHTML = "";
  clientes.forEach(c => {
    const item = document.createElement("div");
    item.className = "autocomplete-item";
    item.innerHTML = `<span><strong>${escapeHTML(c.nome)}</strong><br><small>${escapeHTML(c.cnpj)}</small></span>`;
    item.addEventListener("mousedown", (e) => { e.preventDefault(); preencherCliente(c); });
    caixa.appendChild(item);
  });
  caixa.style.display = "block";
}

document.getElementById("cliente-cnpj").addEventListener("input", function() {
  // O campo só aceita números (a máscara remove o resto), então a busca é
  // feita pelos dígitos — funciona com documento salvo com ou sem pontuação.
  const digitos = somenteDigitos(this.value);
  const crmBox = document.getElementById("crm-suggest-list");
  const completo = tipoDocumentoAtual === "cpf" ? 11 : 14;
  if (!digitos || digitos.length === completo) { crmBox.style.display = "none"; return; }
  mostrarSugestoesCliente(crmBox, obterClientes().filter(c => somenteDigitos(c.cnpj).includes(digitos)).slice(0, 20));
});

// Busca no CRM pelo nome, enquanto o vendedor digita em "Orçamento Para"
document.getElementById("cliente-nome").addEventListener("input", function() {
  mostrarSugestoesCliente(document.getElementById("nome-suggest-list"), buscarClientesPorNome(this.value));
});

document.addEventListener("click", (e) => {
  if (e.target !== divAtivaAutocompletar && !e.target.closest("#autocomplete-list")) {
    esconderAutocompletar();
  }
  if (!e.target.closest("#cliente-cnpj") && !e.target.closest("#crm-suggest-list")) {
    document.getElementById("crm-suggest-list").style.display = "none";
  }
  if (!e.target.closest("#cliente-nome") && !e.target.closest("#nome-suggest-list")) {
    document.getElementById("nome-suggest-list").style.display = "none";
  }
});
