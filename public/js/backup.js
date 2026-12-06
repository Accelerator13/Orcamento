// ==========================================================================
// BACKUP CENTRALIZADO JSON + LEMBRETE + CATÁLOGO EM CSV
// ==========================================================================
// Tudo fica salvo só neste navegador (localStorage). Se alguém limpar os
// dados do navegador ou trocar de computador, perde o histórico — por isso o
// sistema lembra de exportar um backup de tempos em tempos.

function exportarBackupCompleto() {
  const dados = {
    versao: 2,
    exportadoEm: new Date().toISOString(),
    historico: obterHistorico(),
    catalogo: obterCatalogo(),
    crm: obterClientes(),
    proximo: obterProximoNumero(),
    loja: lerArmazenamento("orc_dados_loja", null),
    logo: lerTexto("orc_logo_custom") || ""
  };
  const blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
  baixarArquivo(blob, `backup_sistema_vendas_${dataISODaquiA(0)}.json`);
  escreverArmazenamento("orc_ultimo_backup", String(Date.now()));
  verificarLembreteBackup();
}

function importarBackupCompleto(input) {
  const arquivo = input.files && input.files[0];
  // Limpa o campo para que o mesmo arquivo possa ser importado de novo depois
  input.value = "";
  if (!arquivo) return;

  if (!confirm("Importar este backup vai SUBSTITUIR o histórico, o catálogo e os clientes atuais. Continuar?")) return;

  const leitor = new FileReader();
  leitor.onload = function(e) {
    try {
      const d = JSON.parse(e.target.result);
      if (typeof d !== "object" || d === null || Array.isArray(d)) throw new Error("Formato inválido");
      if (d.historico !== undefined && !Array.isArray(d.historico)) throw new Error("Histórico inválido");
      if (d.catalogo !== undefined && !Array.isArray(d.catalogo)) throw new Error("Catálogo inválido");
      if (d.crm !== undefined && !Array.isArray(d.crm)) throw new Error("CRM inválido");

      if (d.historico) salvarHistorico(d.historico.filter(o => o && typeof o === "object" && typeof o.numero === "string"));
      if (d.catalogo) salvarCatalogo(d.catalogo.filter(produtoValido));
      if (d.crm) salvarClientes(d.crm.filter(clienteValido));
      if (typeof d.proximo === "string" && /^ORC-\d+$/.test(d.proximo)) escreverArmazenamento("proximo_numero_orc", d.proximo);
      if (d.loja && typeof d.loja === "object") { escreverArmazenamento("orc_dados_loja", d.loja); carregarDadosDaLoja(); }
      // Só aceita logo que seja de fato uma imagem
      if (typeof d.logo === "string" && /^data:image\/(png|jpe?g|gif|webp);base64,/.test(d.logo)) {
        if (escreverArmazenamento("orc_logo_custom", d.logo)) document.getElementById("logo-img").src = d.logo;
      }
      removerArmazenamento("orc_modo_demo");
      mostrarAvisoDemo();
      // Os dados acabaram de vir de um backup: conta como backup recente
      escreverArmazenamento("orc_ultimo_backup", String(Date.now()));
      verificarLembreteBackup();
      verificarAvisoCobranca();

      alert("Todos os dados foram restaurados com sucesso!");
      mudarAbaGestao('tab-dash');
      carregarRascunho();
    } catch (err) {
      console.error(err);
      alert("Arquivo JSON inválido.");
    }
  };
  leitor.onerror = () => alert("Não foi possível ler o arquivo.");
  leitor.readAsText(arquivo);
}

// --------------------------------------------------------------------------
// Lembrete de backup
// --------------------------------------------------------------------------
function verificarLembreteBackup() {
  const aviso = document.getElementById("aviso-backup");
  const agora = Date.now();
  const temDados = obterHistorico().length > 0;
  const ultimo = parseInt(lerTexto("orc_ultimo_backup"), 10) || 0;
  const adiadoAte = parseInt(lerTexto("orc_backup_adiado_ate"), 10) || 0;
  const dias = ultimo ? Math.floor((agora - ultimo) / 86400000) : null;
  const precisa = temDados && !modoDemoAtivo() && (dias === null || dias >= DIAS_LEMBRETE_BACKUP) && agora > adiadoAte;

  if (!precisa) { aviso.style.display = "none"; return; }
  document.getElementById("aviso-backup-texto").textContent = dias === null
    ? "💾 Você ainda não fez nenhum backup. Os orçamentos ficam salvos só neste navegador."
    : `💾 Seu último backup foi há ${dias} dias. Os orçamentos ficam salvos só neste navegador.`;
  aviso.style.display = "flex";
}

function adiarAvisoBackup() {
  escreverArmazenamento("orc_backup_adiado_ate", String(Date.now() + 86400000));
  verificarLembreteBackup();
}

// --------------------------------------------------------------------------
// Catálogo em CSV (integração com a planilha do controle de estoque)
// Colunas aceitas: nome;preco;estoque  (separador ; ou , — com ou sem cabeçalho)
// --------------------------------------------------------------------------
function separarLinhaCSV(linha, sep) {
  const campos = [];
  let atual = "", aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (aspas) {
      if (ch === '"' && linha[i + 1] === '"') { atual += '"'; i++; }
      else if (ch === '"') aspas = false;
      else atual += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { campos.push(atual.trim()); atual = ""; }
    else atual += ch;
  }
  campos.push(atual.trim());
  return campos;
}

// Aceita "1.234,56", "1234,56", "1234.56" e "R$ 1.234,56"
function lerPrecoPlanilha(texto) {
  const t = String(texto || "").replace(/[^\d,.-]/g, "");
  if (!t) return NaN;
  if (t.includes(",")) return parseFloat(t.replace(/\./g, "").replace(",", "."));
  return parseFloat(t);
}

function lerCatalogoCSV(conteudo) {
  const linhas = conteudo.replace(/^﻿/, "").split(/\r?\n/).filter(l => l.trim());
  if (!linhas.length) return [];
  const sep = (linhas[0].match(/;/g) || []).length >= (linhas[0].match(/,/g) || []).length ? ";" : ",";

  // Descobre as colunas pelo cabeçalho (se houver)
  let colNome = 0, colPreco = 1, colEstoque = 2, colCusto = 3, colCategoria = 4, inicio = 0;
  const cab = separarLinhaCSV(linhas[0], sep).map(c => c.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""));
  if (cab.some(c => /nome|produto|descricao|preco|valor/.test(c))) {
    inicio = 1;
    const achar = (re) => cab.findIndex(c => re.test(c));
    colNome = achar(/nome|produto|descricao/);
    colPreco = cab.findIndex(c => /preco|valor|venda/.test(c) && !/custo|compra/.test(c));
    colEstoque = achar(/estoque|qtd|quantidade|saldo/);
    colCusto = achar(/custo|compra/);
    colCategoria = achar(/categoria|tipo/);
  }
  if (colNome < 0 || colPreco < 0) throw new Error("A planilha precisa ter as colunas nome e preco.");

  const produtos = [];
  for (const linha of linhas.slice(inicio)) {
    const c = separarLinhaCSV(linha, sep);
    const nome = (c[colNome] || "").trim();
    const preco = lerPrecoPlanilha(c[colPreco]);
    if (!nome || !Number.isFinite(preco) || preco < 0) continue;
    const p = { nome, preco: preco.toFixed(2) };
    if (colEstoque >= 0 && c[colEstoque] !== undefined && c[colEstoque] !== "") {
      const e = parseInt(String(c[colEstoque]).replace(/\D/g, ""), 10);
      if (Number.isFinite(e)) p.estoque = e;
    }
    if (colCusto >= 0 && c[colCusto]) {
      const custo = lerPrecoPlanilha(c[colCusto]);
      if (Number.isFinite(custo) && custo >= 0) p.custo = custo.toFixed(2);
    }
    if (colCategoria >= 0 && c[colCategoria]) {
      const cat = categoriaDoTexto(c[colCategoria]);
      if (cat) p.categoria = cat;
    }
    produtos.push(p);
  }
  return produtos;
}

// CSV salvo pelo Excel em português costuma vir em Windows-1252 (acentos
// viram "�" se lidos como UTF-8). Tenta UTF-8 e, se falhar, Windows-1252.
function decodificarTexto(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

// "Processador", "cpu", "Placa-mãe", "memória"... → chave interna
function categoriaDoTexto(texto) {
  const t = normalizarNomePeca(texto).trim();
  if (CATEGORIAS_PECA[t]) return t;
  const achada = Object.entries(CATEGORIAS_PECA).find(([, nome]) => normalizarNomePeca(nome) === t);
  if (achada) return achada[0];
  const cat = detectarCategoria(texto);
  return cat === "outros" ? (t === "outros" ? "outros" : null) : cat;
}

function importarCatalogoCSV(input) {
  const arquivo = input.files && input.files[0];
  input.value = "";
  if (!arquivo) return;

  const leitor = new FileReader();
  leitor.onload = function(e) {
    let novos;
    try {
      novos = lerCatalogoCSV(decodificarTexto(e.target.result));
    } catch (erro) {
      alert(erro.message);
      return;
    }
    if (!novos.length) { alert("Nenhum produto válido encontrado na planilha."); return; }

    // Atualiza pelo nome (sem diferenciar maiúsculas) e adiciona os que não existem
    const cat = obterCatalogo();
    let atualizados = 0, adicionados = 0;
    novos.forEach(p => {
      const i = cat.findIndex(x => x.nome.trim().toLowerCase() === p.nome.toLowerCase());
      if (i >= 0) { cat[i] = { ...cat[i], ...p }; atualizados++; }
      else { cat.push(p); adicionados++; }
    });
    if (!confirm(`Planilha lida: ${adicionados} produto(s) novo(s) e ${atualizados} atualizado(s) (preço/estoque). Aplicar?`)) return;
    salvarCatalogo(cat);
    renderizarCatalogo();
  };
  leitor.onerror = () => alert("Não foi possível ler o arquivo.");
  leitor.readAsArrayBuffer(arquivo);
}

function exportarCatalogoCSV() {
  const aspas = t => /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  const linhas = ["nome;preco;estoque;custo;categoria"].concat(
    obterCatalogo().map(p => {
      const e = lerEstoque(p);
      const custo = lerCusto(p);
      return [
        aspas(p.nome),
        formatarNumeroBR(p.preco).replace(/\./g, ""),
        e === null ? "" : e,
        custo === null ? "" : formatarNumeroBR(custo).replace(/\./g, ""),
        p.categoria ? CATEGORIAS_PECA[p.categoria] || "" : ""
      ].join(";");
    })
  );
  // ﻿ faz o Excel reconhecer os acentos
  const blob = new Blob(["﻿" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" });
  baixarArquivo(blob, `catalogo_${dataISODaquiA(0)}.csv`);
}
