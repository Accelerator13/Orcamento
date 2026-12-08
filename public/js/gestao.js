// ==========================================================================
// PAINEL DE GESTÃO (MODAL)
// ==========================================================================
function algumModalAberto() {
  return Array.from(document.querySelectorAll(".modal")).some(m => m.style.display === "block");
}

function abrirModal(id) {
  const modal = document.getElementById(id);
  modal.style.display = "block";
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-aberto");
}

function fecharModal(id) {
  const modal = document.getElementById(id);
  if (modal.style.display !== "block") return;
  modal.style.display = "none";
  modal.setAttribute("aria-hidden", "true");
  if (!algumModalAberto()) document.body.classList.remove("modal-aberto");
}

function abrirModalGestao() {
  abrirModal("modal-gestao");
  mudarAbaGestao('tab-dash');
}

function fecharModalGestao() {
  fecharModal("modal-gestao");
}

function mudarAbaGestao(idAba) {
  document.querySelectorAll(".tab-btn").forEach(b => {
    const ativa = b.dataset.aba === idAba;
    b.classList.toggle("active", ativa);
    b.setAttribute("aria-selected", ativa ? "true" : "false");
  });
  document.querySelectorAll(".tab-content").forEach(c => c.classList.toggle("active-content", c.id === idAba));

  if (idAba === 'tab-dash') { atualizarDashboard(); renderizarHistorico(); }
  if (idAba === 'tab-catalogo') { preencherSelectCategoriaCadastro(); renderizarCatalogo(); }
  if (idAba === 'tab-crm') { renderizarCRM(); }
  if (idAba === 'tab-relatorios') { renderizarRelatorios(); }
}

function atualizarDashboard() {
  const historico = obterHistorico();
  let faturamento = 0, totalAprovados = 0;

  historico.forEach(o => {
    if (o.status === STATUS.APROVADO) { faturamento += lerMoedaBR(o.total); totalAprovados++; }
  });

  const tOrcs = historico.length;
  document.getElementById("dash-faturamento").textContent = formatarMoeda(faturamento);
  document.getElementById("dash-qtd").textContent = tOrcs;
  document.getElementById("dash-ticket").textContent = formatarMoeda(totalAprovados > 0 ? faturamento / totalAprovados : 0);
  document.getElementById("dash-conversao").textContent = `${tOrcs > 0 ? ((totalAprovados / tOrcs) * 100).toFixed(0) : 0}%`;
}

// RENDERIZAR HISTÓRICO COM REGRA DE ALERTA DE 3 DIAS (72H)
function renderizarHistorico() {
  const historico = obterHistorico();
  const busca = document.getElementById("busca-historico").value.trim().toLowerCase();
  const corpo = document.getElementById("lista-historico-corpo");
  corpo.innerHTML = "";

  // Guardamos o índice real de cada orçamento (antes era buscado pelo código,
  // e dois orçamentos com o mesmo código apontavam sempre para o primeiro).
  const filtrados = historico
    .map((orc, idx) => ({ orc, idx }))
    .filter(({ orc }) => String(orc.numero ?? '').toLowerCase().includes(busca) ||
                         String(orc.cliente ?? '').toLowerCase().includes(busca))
    .filter(({ orc }) => !document.getElementById("filtro-cobrar").checked || precisaCobrar(orc));

  if (!filtrados.length) { corpo.innerHTML = `<tr><td colspan="6" class="center">Nenhum registro encontrado.</td></tr>`; return; }

  filtrados.forEach(({ orc, idx }) => {
    let badgeTempoHtml = "";
    let exibirBotaoFollowUp = false;

    if (orc.status === STATUS.PENDENTE && orc.timestampCriacao) {
      const horasPassadas = (Date.now() - orc.timestampCriacao) / (1000 * 60 * 60);
      if (horasPassadas < 24) {
        badgeTempoHtml = `<span class="badge-tempo fresco">🟢 Fresco</span>`;
      } else if (horasPassadas < 72) {
        badgeTempoHtml = `<span class="badge-tempo morno">🟡 Morno</span>`;
      } else {
        badgeTempoHtml = `<span class="badge-tempo critico">🔴 Alerta (+3d)</span>`;
        exibirBotaoFollowUp = true;
      }
    } else if (orc.status === STATUS.PENDENTE) {
      badgeTempoHtml = `<span class="badge-tempo morno">🟡 Pendente</span>`;
    } else {
      badgeTempoHtml = `<span class="badge-tempo concluido">✓ Resolvido</span>`;
    }

    // Proposta pendente com validade vencida ganha um aviso próprio
    let validadeHtml = orc.validade ? `<br><small>válido até ${escapeHTML(formatarDataBR(orc.validade))}</small>` : "";
    if (orc.status === STATUS.PENDENTE && validadeVencida(orc.validade)) {
      validadeHtml = `<br><span class="badge-tempo critico">⌛ Vencido em ${escapeHTML(formatarDataBR(orc.validade))}</span>`;
    }

    const tr = document.createElement("tr");
    if (exibirBotaoFollowUp) tr.className = "linha-alerta-critica";

    tr.innerHTML = `
      <td><strong>${escapeHTML(orc.numero)}</strong><br>${badgeTempoHtml}</td>
      <td>${escapeHTML(orc.cliente)}</td>
      <td>${escapeHTML(orc.data)}${validadeHtml}</td>
      <td style="color:#2b6cb0; font-weight:bold;">${escapeHTML(orc.total)}</td>
      <td>
        <select onchange="mudarStatusOrcamento(${idx}, this.value)" class="status-select" aria-label="Status do orçamento ${escapeHTML(orc.numero)}">
          <option value="${STATUS.PENDENTE}" ${orc.status === STATUS.PENDENTE ? 'selected' : ''}>${STATUS.PENDENTE}</option>
          <option value="${STATUS.APROVADO}" ${orc.status === STATUS.APROVADO ? 'selected' : ''}>${STATUS.APROVADO}</option>
          <option value="${STATUS.CANCELADO}" ${orc.status === STATUS.CANCELADO ? 'selected' : ''}>${STATUS.CANCELADO}</option>
        </select>
        ${orc.status === STATUS.CANCELADO && orc.motivoPerda ? `<br><small class="motivo-perda">Motivo: ${escapeHTML(orc.motivoPerda)}</small>` : ""}
      </td>
      <td>
        <div style="display:flex; gap:4px;">
          <button type="button" class="btn btn-blue" style="padding:4px 8px; font-size:11px;" onclick="restaurarOrcamentoDoHistorico(${idx})">📂 Abrir</button>
          <button type="button" class="btn btn-gray" style="padding:4px 8px; font-size:11px;" onclick="duplicarOrcamento(${idx})" title="Cria um orçamento novo com os mesmos itens">📑 Duplicar</button>
          ${exibirBotaoFollowUp ? `<button type="button" class="btn btn-green" style="padding:4px 8px; font-size:11px; background-color:#e53e3e;" onclick="dispararWhatsFollowUp(${idx})">📣 Cobrar</button>` : ''}
          <button type="button" class="btn btn-remove" style="padding:4px 8px; font-size:11px;" onclick="deletarDoHistorico(${idx})" aria-label="Excluir orçamento ${escapeHTML(orc.numero)}">✕</button>
        </div>
      </td>
    `;
    corpo.appendChild(tr);
  });
}

function lerDadosBrutos(orc) {
  try {
    const dados = JSON.parse(orc.raw);
    return dados && typeof dados === "object" ? dados : null;
  } catch {
    return null;
  }
}

// MENSAGEM DE FOLLOW-UP (COBRANÇA) PARA WHATSAPP
function dispararWhatsFollowUp(idx) {
  const orc = obterHistorico()[idx];
  if (!orc) return;
  const rawData = lerDadosBrutos(orc);
  if (!rawData) { alert("Os dados deste orçamento estão corrompidos e não podem ser usados."); return; }

  const vendedor = rawData.vendedor || "Consultor de Vendas";
  const primeiroHardware = Array.isArray(rawData.itens) && rawData.itens[0] && rawData.itens[0].nome
    ? rawData.itens[0].nome
    : "os componentes de tecnologia";

  let msg = `Olá, *${orc.cliente}*! Tudo bem?\n\n`;
  msg += `Aqui é o *${vendedor}*${nomeDaLoja() ? `, da *${nomeDaLoja()}*` : ""}. 🚀\n\n`;
  msg += `Estava revisando meus orçamentos aqui no sistema e vi que o seu orçamento *${orc.numero}*, com o *${primeiroHardware}*, completou 3 dias.\n\n`;
  msg += `Como o mercado de hardware varia muito rápido, passei para avisar que consegui segurar o valor de *${orc.total}* só até hoje para você. 😉\n\n`;

  if (rawData.linkPagamento) {
    msg += `Se quiser garantir o estoque, é só fazer o pagamento por este link seguro: ${rawData.linkPagamento}\n\n`;
  } else {
    msg += `Consegue passar aqui na loja hoje ou prefere que eu gere uma chave Pix para você garantir as peças? 🏁\n\n`;
  }

  msg += `Fico no aguardo!`;

  // Sem WhatsApp no orçamento? Tenta o que está salvo no CRM
  if (!normalizarTelefone(rawData.whatsCliente)) {
    const doCRM = buscarClientePorCNPJ(rawData.cnpj);
    if (doCRM && doCRM.whats) rawData.whatsCliente = doCRM.whats;
  }
  if (!normalizarTelefone(rawData.whatsCliente)) {
    alert("Este orçamento não tem o WhatsApp do cliente. O WhatsApp vai abrir para você escolher o contato.");
  }
  abrirWhatsApp(rawData.whatsCliente, msg);
}

function mudarStatusOrcamento(idx, status) {
  const h = obterHistorico();
  if (!h[idx] || !Object.values(STATUS).includes(status)) return;
  h[idx].status = status;
  if (status !== STATUS.CANCELADO) delete h[idx].motivoPerda;
  salvarHistorico(h);
  atualizarDashboard();
  renderizarHistorico();
  verificarAvisoCobranca();
  if (status === STATUS.CANCELADO) pedirMotivoPerda(idx);
}

function restaurarOrcamentoDoHistorico(idx) {
  const orc = obterHistorico()[idx];
  if (!orc || !lerDadosBrutos(orc)) { alert("Os dados deste orçamento estão corrompidos e não podem ser abertos."); return; }
  if (!confirm("Abrir este orçamento salvo vai substituir o que está na tela agora. Continuar?")) return;
  escreverArmazenamento("orc_rascunho_atual", orc.raw);
  carregarRascunho();
  fecharModalGestao();
}

// Cria um orçamento NOVO (número novo, data e validade de hoje) com os mesmos
// itens e cliente de um orçamento antigo. O original continua intacto.
function duplicarOrcamento(idx) {
  const orc = obterHistorico()[idx];
  const dados = orc && lerDadosBrutos(orc);
  if (!dados) { alert("Os dados deste orçamento estão corrompidos e não podem ser duplicados."); return; }
  if (!confirm(`Criar um novo orçamento a partir do ${orc.numero}? O que está na tela agora será substituído.`)) return;

  dados.numero = obterProximoNumero();
  dados.validade = dataISODaquiA(DIAS_VALIDADE_PADRAO);
  escreverArmazenamento("orc_rascunho_atual", dados);
  carregarRascunho();
  fecharModalGestao();
  alert(`Orçamento ${dados.numero} criado a partir do ${orc.numero}. Confira os preços antes de enviar!`);
}

function deletarDoHistorico(idx) {
  if (!confirm("Excluir este orçamento do histórico?")) return;
  const h = obterHistorico();
  if (!h[idx]) return;
  h.splice(idx, 1);
  salvarHistorico(h);
  atualizarDashboard();
  renderizarHistorico();
  verificarAvisoCobranca();
}

// ==========================================================================
// GERENCIADOR DO CATÁLOGO DE PRODUTOS
// ==========================================================================
// <option>s de categoria. "Automática" mostra o que o sistema detectou pelo nome.
function opcoesCategoria(produto) {
  const detectada = detectarCategoria(produto ? produto.nome : "");
  const atual = produto && CATEGORIAS_PECA[produto.categoria] ? produto.categoria : "";
  let html = `<option value="" ${atual ? "" : "selected"}>Auto: ${escapeHTML(CATEGORIAS_PECA[detectada])}</option>`;
  for (const [valor, nome] of Object.entries(CATEGORIAS_PECA)) {
    html += `<option value="${valor}" ${atual === valor ? "selected" : ""}>${escapeHTML(nome)}</option>`;
  }
  return html;
}

function renderizarCatalogo() {
  const corpo = document.getElementById("lista-catalogo-corpo"); corpo.innerHTML = "";
  const cat = obterCatalogo();
  if (!cat.length) { corpo.innerHTML = `<tr><td colspan="6" class="center">O catálogo está vazio.</td></tr>`; return; }

  cat.forEach((p, idx) => {
    const estoque = lerEstoque(p);
    const custo = lerCusto(p);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><input type="text" value="${escapeHTML(p.nome)}" aria-label="Nome do produto" style="width:100%; border:none; background:transparent;" onchange="editarProdutoNoCatalogo(${idx}, 'nome', this)"></td>
      <td><select class="select-categoria" aria-label="Categoria do produto" onchange="editarProdutoNoCatalogo(${idx}, 'categoria', this)">${opcoesCategoria(p)}</select></td>
      <td class="right">R$ <input type="text" value="${custo === null ? "" : formatarNumeroBR(custo)}" placeholder="—" aria-label="Preço de custo" inputmode="numeric" class="right" style="width:85px; border:none; background:transparent;" oninput="if (this.value) aplicarMascaraDinheiro(this)" onchange="editarProdutoNoCatalogo(${idx}, 'custo', this)"></td>
      <td class="right">R$ <input type="text" value="${formatarNumeroBR(p.preco)}" aria-label="Preço do produto" inputmode="numeric" class="right" style="width:95px; border:none; background:transparent;" oninput="aplicarMascaraDinheiro(this)" onchange="editarProdutoNoCatalogo(${idx}, 'preco', this)"></td>
      <td class="center"><input type="number" min="0" step="1" value="${estoque === null ? "" : estoque}" placeholder="—" aria-label="Estoque do produto" class="center input-estoque-tabela ${estoque === 0 ? "sem-estoque" : ""}" onchange="editarProdutoNoCatalogo(${idx}, 'estoque', this)"></td>
      <td class="center"><button type="button" class="btn btn-remove" onclick="removerProdutoDoCatalogo(${idx})">✕ Remover</button></td>
    `;
    corpo.appendChild(tr);
  });
}

function preencherSelectCategoriaCadastro() {
  const select = document.getElementById("cad-prod-categoria");
  if (select.options.length > 1) return;
  for (const [valor, nome] of Object.entries(CATEGORIAS_PECA)) {
    const op = document.createElement("option");
    op.value = valor; op.textContent = nome;
    select.appendChild(op);
  }
}

function adicionarProdutoAoCatalogo() {
  const nome = document.getElementById("cad-prod-nome").value.trim();
  const preco = lerMoedaBR(document.getElementById("cad-prod-preco").value);
  if (!nome || preco <= 0) { alert("Informe a descrição e um preço maior que zero!"); return; }

  const campoEstoque = document.getElementById("cad-prod-estoque");
  const campoCusto = document.getElementById("cad-prod-custo");
  const campoCategoria = document.getElementById("cad-prod-categoria");
  const produto = { nome, preco: preco.toFixed(2) };
  if (campoEstoque.value !== "") produto.estoque = Math.max(0, parseInt(campoEstoque.value, 10) || 0);
  if (campoCusto.value.trim()) produto.custo = lerMoedaBR(campoCusto.value).toFixed(2);
  if (campoCategoria.value) produto.categoria = campoCategoria.value;
  if (produto.custo !== undefined && Number(produto.custo) > preco &&
      !confirm("O custo está maior que o preço de venda. Salvar mesmo assim?")) return;

  const cat = obterCatalogo();
  cat.push(produto);
  salvarCatalogo(cat);

  ["cad-prod-nome", "cad-prod-preco", "cad-prod-estoque", "cad-prod-custo", "cad-prod-categoria"]
    .forEach(id => { document.getElementById(id).value = ""; });
  renderizarCatalogo();
}

function editarProdutoNoCatalogo(idx, campo, input) {
  const cat = obterCatalogo();
  if (!cat[idx]) return;
  if (campo === 'nome') {
    const nome = input.value.trim();
    if (!nome) { alert("O nome do produto não pode ficar vazio."); input.value = cat[idx].nome; return; }
    cat[idx].nome = nome;
  } else if (campo === 'preco') {
    cat[idx].preco = lerMoedaBR(input.value).toFixed(2);
  } else if (campo === 'custo') {
    if (!input.value.trim()) delete cat[idx].custo;
    else cat[idx].custo = lerMoedaBR(input.value).toFixed(2);
  } else if (campo === 'categoria') {
    if (input.value) cat[idx].categoria = input.value; else delete cat[idx].categoria;
  } else if (campo === 'estoque') {
    if (input.value === "") delete cat[idx].estoque;
    else cat[idx].estoque = Math.max(0, parseInt(input.value, 10) || 0);
    input.classList.toggle("sem-estoque", cat[idx].estoque === 0);
  }
  salvarCatalogo(cat);
  // Nome mudou: atualiza o "Auto: ..." da categoria
  if (campo === 'nome') renderizarCatalogo();
}

function removerProdutoDoCatalogo(idx) {
  const cat = obterCatalogo();
  if (!cat[idx] || !confirm(`Remover "${cat[idx].nome}" do catálogo?`)) return;
  cat.splice(idx, 1);
  salvarCatalogo(cat);
  renderizarCatalogo();
}

// ==========================================================================
// GERENCIADOR DO CRM DE CLIENTES
// ==========================================================================
function renderizarCRM() {
  const corpo = document.getElementById("lista-crm-corpo"); corpo.innerHTML = "";
  const clientes = obterClientes();
  if (!clientes.length) { corpo.innerHTML = `<tr><td colspan="4" class="center">Nenhum cliente cadastrado ainda.</td></tr>`; return; }

  clientes.forEach((c, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHTML(c.cnpj)}</strong></td>
      <td><input type="text" value="${escapeHTML(c.nome)}" aria-label="Nome do cliente" style="width:100%; border:none; background:transparent;" onchange="editarClienteNoCRM(${idx}, 'nome', this)"></td>
      <td><input type="tel" value="${escapeHTML(c.whats || "")}" placeholder="—" aria-label="WhatsApp do cliente" style="width:100%; border:none; background:transparent;" onchange="editarClienteNoCRM(${idx}, 'whats', this)"></td>
      <td class="center"><button type="button" class="btn btn-remove" onclick="removerClienteDoCRM(${idx})">✕ Excluir</button></td>
    `;
    corpo.appendChild(tr);
  });
}

function salvarClienteManualmente() {
  const cnpj = document.getElementById("crm-cnpj").value.trim();
  const nome = document.getElementById("crm-nome").value.trim();
  const whats = document.getElementById("crm-whats").value.trim();
  if (!cnpj || !nome) { alert("Preencha o documento e o nome do cliente!"); return; }
  const tipo = somenteDigitos(cnpj).length === 11 ? "CPF" : "CNPJ";
  if (!documentoValido(cnpj) && !confirm(`Esse ${tipo} parece inválido. Salvar mesmo assim?`)) return;
  salvarClienteNoCRM(cnpj, nome, whats);
  ["crm-cnpj", "crm-nome", "crm-whats"].forEach(id => { document.getElementById(id).value = ""; });
  renderizarCRM();
}

function editarClienteNoCRM(idx, campo, input) {
  const c = obterClientes();
  if (!c[idx]) return;
  if (campo === "whats") {
    const whats = input.value.trim();
    if (whats) c[idx].whats = whats; else delete c[idx].whats;
  } else {
    const nome = input.value.trim();
    if (!nome) { alert("O nome do cliente não pode ficar vazio."); input.value = c[idx].nome; return; }
    c[idx].nome = nome;
  }
  salvarClientes(c);
}

function removerClienteDoCRM(idx) {
  const c = obterClientes();
  if (!c[idx] || !confirm(`Excluir o cliente "${c[idx].nome}"?`)) return;
  c.splice(idx, 1);
  salvarClientes(c);
  renderizarCRM();
}
