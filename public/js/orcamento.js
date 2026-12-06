// ==========================================================================
// CÁLCULO GERAL E TRAVA DE DESCONTO DE 20%
// ==========================================================================
function calcular() {
  if (carregandoRascunho) return;

  const linhas = document.querySelectorAll("#tabela-produtos tr");
  let subtotalGeral = 0;

  linhas.forEach(linha => {
    const inputQtd = linha.querySelector(".qtd-input");
    const inputValor = linha.querySelector(".valor-unitario");
    const inputObs = linha.querySelector(".prod-obs");
    const celulaSubtotal = linha.querySelector(".subtotal-cell");

    linha.classList.toggle("linha-encomenda", !!(inputObs && /encomenda/i.test(inputObs.value)));

    if (inputQtd && inputValor && celulaSubtotal) {
      let qtd = parseFloat(inputQtd.value) || 0;
      if (qtd < 0) { qtd = 0; inputQtd.value = 0; }
      const subtotalItem = arredondar(qtd * lerMoedaBR(inputValor.value));
      subtotalGeral += subtotalItem;
      celulaSubtotal.textContent = formatarMoeda(subtotalItem);
    }
  });
  subtotalGeral = arredondar(subtotalGeral);

  document.getElementById("subtotal-display").textContent = formatarMoeda(subtotalGeral);

  const tipoDesconto = document.getElementById("tipo-desconto").value;
  const inputValorDesconto = document.getElementById("valor-desconto");
  let valorDescontoDigitado = parseFloat(String(inputValorDesconto.value).replace(',', '.')) || 0;
  let totalDesconto = 0;

  if (valorDescontoDigitado < 0) { valorDescontoDigitado = 0; inputValorDesconto.value = 0; }

  if (tipoDesconto === "porcento") {
    const limitePct = LIMITE_DESCONTO * 100;
    if (valorDescontoDigitado > limitePct) {
      alert(`Limite máximo de desconto: ${limitePct}%!`);
      valorDescontoDigitado = limitePct;
      inputValorDesconto.value = limitePct;
    }
    totalDesconto = arredondar(subtotalGeral * (valorDescontoDigitado / 100));
  } else if (tipoDesconto === "reais") {
    const limiteEmReais = arredondar(subtotalGeral * LIMITE_DESCONTO);
    if (valorDescontoDigitado > limiteEmReais) {
      if (subtotalGeral > 0) alert(`Limite máximo de desconto atingido (20% do subtotal = ${formatarMoeda(limiteEmReais)})!`);
      else alert("Adicione itens com valor antes de aplicar desconto.");
      valorDescontoDigitado = limiteEmReais;
      inputValorDesconto.value = limiteEmReais.toFixed(2);
    }
    totalDesconto = arredondar(valorDescontoDigitado);
  }

  const rowDesconto = document.getElementById("row-desconto");
  if (totalDesconto > 0) {
    rowDesconto.style.display = "";
    document.getElementById("desconto-display").textContent = "– " + formatarMoeda(totalDesconto);
  } else {
    rowDesconto.style.display = "none";
  }

  let totalGeral = subtotalGeral - totalDesconto;
  const selectPag = document.getElementById("cond-pag");
  if (!OPCOES_PAGAMENTO[selectPag.value]) selectPag.value = "vista";
  const config = OPCOES_PAGAMENTO[selectPag.value];
  const areaParcelas = document.getElementById("parcelas-detalhe");

  if (config.acrescimo > 0) totalGeral = totalGeral * (1 + config.acrescimo);
  totalGeral = arredondar(totalGeral);

  if (config.parcelas === 1) {
    areaParcelas.textContent = config.texto;
  } else {
    areaParcelas.textContent = `${config.parcelas}x de ${formatarMoeda(totalGeral / config.parcelas)} ${config.texto}`;
  }

  document.getElementById("total-display").textContent = formatarMoeda(totalGeral);
  atualizarPainelMargem(subtotalGeral - totalDesconto);
  salvarEstadoAtualNoLocalStorage();
}

function aplicarMascaraDinheiro(input) {
  let valor = somenteDigitos(input.value).slice(0, 12);
  if (valor === "") valor = "0";
  input.value = formatarNumeroBR(parseInt(valor, 10) / 100);
}

// ==========================================================================
// AUTOCOMPLETAR PRODUTOS DO CATÁLOGO
// ==========================================================================
function esconderAutocompletar() {
  document.getElementById("autocomplete-list").style.display = "none";
}

function gerenciarAutocompletar(divEditavel) {
  divAtivaAutocompletar = divEditavel;
  const texto = divEditavel.textContent.trim().toLowerCase();
  const listaSugestoes = document.getElementById("autocomplete-list");
  if (!texto) { esconderAutocompletar(); return; }

  // Cada palavra digitada precisa aparecer no nome, em qualquer ordem
  // ("fury 16" encontra "Kingston Fury Beast 16GB"). Ignora acentos.
  const semAcento = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const palavras = semAcento(texto).split(/\s+/).filter(Boolean);
  const filtrados = obterCatalogo().filter(p => {
    const nome = semAcento(p.nome);
    return palavras.every(palavra => nome.includes(palavra));
  });
  if (filtrados.length === 0) { esconderAutocompletar(); return; }

  listaSugestoes.innerHTML = "";
  filtrados.forEach(produto => {
    const item = document.createElement("div");
    item.className = "autocomplete-item";
    const estoque = lerEstoque(produto);
    const etiquetaEstoque = estoque === null ? ""
      : `<em class="etiqueta-estoque ${estoque > 0 ? "tem" : "falta"}">${escapeHTML(textoEstoque(produto))}</em>`;
    item.innerHTML = `<span>${escapeHTML(produto.nome)} ${etiquetaEstoque}</span> <strong>R$ ${formatarNumeroBR(produto.preco)}</strong>`;

    // mousedown (e não click) para o item ser escolhido antes do campo perder o foco
    item.addEventListener("mousedown", (e) => {
      e.preventDefault();
      divEditavel.textContent = produto.nome;
      const linha = divEditavel.closest("tr");
      linha.querySelector(".valor-unitario").value = formatarNumeroBR(produto.preco);
      definirCustoDaLinha(linha, produto.custo);
      // Integração com o estoque: sem estoque = "Sob encomenda" (fica vermelho
      // e entra na regra de prazo/devolução das observações gerais)
      const inputObs = linha.querySelector(".prod-obs");
      const qtd = parseFloat(linha.querySelector(".qtd-input").value) || 1;
      if (estoque !== null && !inputObs.value.trim()) {
        inputObs.value = estoque >= qtd ? "Pronta entrega" : "Sob encomenda";
      }
      esconderAutocompletar();
      calcular();
    });
    listaSugestoes.appendChild(item);
  });

  const rect = divEditavel.getBoundingClientRect();
  listaSugestoes.style.left = `${rect.left + window.scrollX}px`;
  listaSugestoes.style.top = `${rect.bottom + window.scrollY}px`;
  listaSugestoes.style.width = `${Math.min(Math.max(rect.width, 340), window.innerWidth - rect.left - 8)}px`;
  listaSugestoes.style.display = "block";
}

// ==========================================================================
// LINHAS DE PRODUTO
// ==========================================================================
// O custo (preço de compra) fica guardado na própria linha, invisível: serve
// só para o painel de margem e nunca vai para impressão, PDF ou WhatsApp.
function definirCustoDaLinha(linha, custo) {
  const n = parseFloat(custo);
  if (Number.isFinite(n) && n >= 0) linha.dataset.custo = n.toFixed(2);
  else delete linha.dataset.custo;
}

// Quando o vendedor digita o nome à mão, procura o custo no catálogo pelo nome exato
function atualizarCustoPeloNome(linha) {
  const nome = linha.querySelector(".prod-nome").textContent.trim().toLowerCase();
  const produto = nome ? obterCatalogo().find(p => p.nome.trim().toLowerCase() === nome) : null;
  definirCustoDaLinha(linha, produto ? produto.custo : undefined);
}

function adicionarNovaLinha(nome = "", qtd = 1, valor = "0,00", obs = "", custo) {
  const tbody = document.getElementById("tabela-produtos");
  const novaLinha = document.createElement("tr");

  novaLinha.innerHTML = `
    <td><div contenteditable="true" class="prod-nome" role="textbox" aria-label="Descrição do produto" data-placeholder="Descrição do produto">${escapeHTML(nome)}</div></td>
    <td class="center"><input type="number" class="center qtd-input" aria-label="Quantidade" value="${escapeHTML(qtd)}" min="1" step="1" style="width: 50px;" /></td>
    <td class="right"><input type="text" class="right valor-unitario" aria-label="Valor unitário" inputmode="numeric" value="${escapeHTML(valor)}" style="width: 90px;" /></td>
    <td><input type="text" class="prod-obs" aria-label="Observação do item" placeholder="Ex: sob encomenda..." value="${escapeHTML(obs)}" /></td>
    <td class="right subtotal-cell" style="color: #2b6cb0; font-weight: 600;">R$ 0,00</td>
    <td class="center no-print">
      <div class="action-buttons">
        <button type="button" class="btn-order" onclick="moverLinha(this, -1)" title="Mover item para cima" aria-label="Mover item para cima">▲</button>
        <button type="button" class="btn-order" onclick="moverLinha(this, 1)" title="Mover item para baixo" aria-label="Mover item para baixo">▼</button>
        <button type="button" class="btn-remove" title="Remover item" aria-label="Remover item">✕</button>
      </div>
    </td>
  `;

  const divNome = novaLinha.querySelector(".prod-nome");
  divNome.addEventListener("input", () => { atualizarCustoPeloNome(novaLinha); gerenciarAutocompletar(divNome); calcular(); });
  // Enter não deve criar quebra de linha dentro do nome (ela some ao salvar)
  divNome.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); esconderAutocompletar(); divNome.blur(); }
    if (e.key === "Escape") esconderAutocompletar();
  });
  // Ao colar, mantém só o texto (sem formatação, imagens ou HTML de outro site)
  divNome.addEventListener("paste", (e) => {
    e.preventDefault();
    const texto = (e.clipboardData || window.clipboardData).getData("text").replace(/\s+/g, " ");
    document.execCommand("insertText", false, texto);
  });

  const inputPreco = novaLinha.querySelector(".valor-unitario");
  inputPreco.addEventListener("input", () => { aplicarMascaraDinheiro(inputPreco); calcular(); });

  novaLinha.querySelector(".qtd-input").addEventListener("input", calcular);
  novaLinha.querySelector(".prod-obs").addEventListener("input", calcular);
  novaLinha.querySelector(".btn-remove").addEventListener("click", () => {
    if (document.querySelectorAll("#tabela-produtos tr").length > 1) { novaLinha.remove(); esconderAutocompletar(); calcular(); }
    else alert("O orçamento precisa de ao menos 1 item.");
  });

  if (custo !== undefined && custo !== null && custo !== "") definirCustoDaLinha(novaLinha, custo);
  else if (nome) atualizarCustoPeloNome(novaLinha);
  tbody.appendChild(novaLinha);
  calcular();
  return novaLinha;
}

function moverLinha(btn, direcao) {
  const row = btn.closest("tr");
  if (direcao === -1 && row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
  if (direcao === 1 && row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
  calcular();
}
