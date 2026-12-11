// Testes de ponta a ponta: abrem o sistema num navegador de verdade (Chromium)
// e usam como um vendedor usaria. Rode com: npm run test:e2e
// (na primeira vez: npx playwright install chromium)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");
const { app } = require("../server");

let servidor, navegador, base;

test.before(async () => {
  servidor = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  base = `http://127.0.0.1:${servidor.address().port}/`;
  navegador = await chromium.launch();
});

test.after(async () => {
  await navegador.close();
  servidor.close();
});

// Página nova, com APIs externas simuladas (BrasilAPI, WhatsApp, html2pdf)
async function novaPagina({ largura = 1280, url = "" } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR", acceptDownloads: true, serviceWorkers: "block" });
  const pagina = await contexto.newPage();
  pagina.erros = [];
  pagina.dialogos = [];
  pagina.on("pageerror", e => pagina.erros.push(e.message));
  pagina.on("dialog", d => { pagina.dialogos.push(d.message()); d.accept(d.type() === "prompt" ? "Kit de teste" : undefined); });
  await pagina.route("https://brasilapi.com.br/**", r => r.fulfill({ json: { razao_social: "EMPRESA TESTE SA" } }));
  await pagina.addInitScript(() => {
    window.__abertos = [];
    window.open = (u) => { window.__abertos.push(u); return null; };
    window.html2pdf = () => {
      const c = { set: () => c, from: (el) => { window.__htmlPDF = el.outerHTML; return c; }, outputPdf: async () => new Blob(["%PDF-1.4"], { type: "application/pdf" }) };
      return c;
    };
  });
  await pagina.goto(base + url);
  return pagina;
}

const texto = async (p, sel) => (await p.textContent(sel)).replace(/ /g, " ");

// Escolhe no <select> a opção cujo texto bate com a expressão regular
async function escolherOpcao(pagina, seletor, regex) {
  const valor = await pagina.$eval(seletor, (sel, fonte) => {
    const re = new RegExp(fonte);
    const op = [...sel.options].find(o => re.test(o.textContent));
    return op ? op.value : null;
  }, regex.source);
  assert.ok(valor, `opção ${regex} não encontrada em ${seletor}`);
  await pagina.selectOption(seletor, valor);
}

async function escolherProduto(pagina, linha, busca) {
  await linha.locator(".prod-nome").click();
  await pagina.keyboard.type(busca);
  await pagina.locator("#autocomplete-list .autocomplete-item").first().click();
}

test("abre sem erros e calcula total, desconto e parcelas", async () => {
  const p = await novaPagina();
  const linha = p.locator("#tabela-produtos tr").first();
  await escolherProduto(p, linha, "ryzen 5");
  assert.equal(await linha.locator(".valor-unitario").inputValue(), "890,00");
  await linha.locator(".qtd-input").fill("2");
  await linha.locator(".qtd-input").dispatchEvent("input");
  assert.equal(await texto(p, "#subtotal-display"), "R$ 1.780,00");
  await p.selectOption("#tipo-desconto", "porcento");
  await p.fill("#valor-desconto", "10");
  await p.dispatchEvent("#valor-desconto", "input");
  assert.equal(await texto(p, "#total-display"), "R$ 1.602,00");
  await p.selectOption("#cond-pag", "10x_juros");
  assert.match(await texto(p, "#parcelas-detalhe"), /^10x de R\$ 173,02/);
  assert.deepEqual(p.erros, []);
  await p.context().close();
});

test("busca no catálogo aceita palavras em qualquer ordem", async () => {
  const p = await novaPagina();
  await p.locator(".prod-nome").first().click();
  await p.keyboard.type("16 fury");
  assert.match(await p.textContent("#autocomplete-list"), /Fury Beast 16GB/);
  await p.context().close();
});

test("trava de desconto de 20% e desconto em R$ sobrevive ao recarregar", async () => {
  const p = await novaPagina();
  await escolherProduto(p, p.locator("#tabela-produtos tr").first(), "rtx 4060");
  await p.selectOption("#tipo-desconto", "reais");
  await p.fill("#valor-desconto", "400");
  await p.dispatchEvent("#valor-desconto", "input");
  await p.reload();
  assert.equal(await p.inputValue("#valor-desconto"), "400");
  await p.fill("#valor-desconto", "999");
  await p.dispatchEvent("#valor-desconto", "input");
  assert.ok(p.dialogos.some(d => d.includes("Limite máximo")));
  assert.equal(await p.inputValue("#valor-desconto"), "450.00");
  await p.context().close();
});

test("CNPJ: máscara, validação e consulta; CPF não consulta", async () => {
  const p = await novaPagina();
  await p.type("#cliente-cnpj", "11111111111111");
  assert.ok(await p.$eval("#cliente-cnpj", e => e.classList.contains("campo-invalido")));
  await p.fill("#cliente-cnpj", "");
  await p.type("#cliente-cnpj", "47960950000121");
  await p.waitForFunction(() => document.getElementById("cliente-nome").value === "EMPRESA TESTE SA");
  assert.equal(await p.inputValue("#cliente-cnpj"), "47.960.950/0001-21");
  await p.selectOption("#tipo-documento", "cpf");
  await p.type("#cliente-cnpj", "52998224725");
  assert.equal(await p.inputValue("#cliente-cnpj"), "529.982.247-25");
  assert.ok(!(await p.$eval("#cliente-cnpj", e => e.classList.contains("campo-invalido"))));
  await p.context().close();
});

test("estoque: produto sem estoque vira 'Sob encomenda' e a linha fica vermelha", async () => {
  const p = await novaPagina();
  const linha = p.locator("#tabela-produtos tr").first();
  await escolherProduto(p, linha, "rtx 3060");
  assert.equal(await linha.locator(".prod-obs").inputValue(), "Sob encomenda");
  assert.ok(await linha.evaluate(e => e.classList.contains("linha-encomenda")));
  await p.context().close();
});

test("WhatsApp vai para o número do cliente, com validade", async () => {
  const p = await novaPagina();
  await escolherProduto(p, p.locator("#tabela-produtos tr").first(), "ssd 1tb");
  await p.fill("#cliente-whats", "(34) 99876-5432");
  await p.click("text=💬 Enviar para WhatsApp");
  const url = decodeURIComponent((await p.evaluate(() => window.__abertos)).pop());
  assert.match(url, /phone=5534998765432/);
  assert.match(url, /Proposta válida até/);
  await p.context().close();
});

test("impressão: barra de botões volta depois de imprimir", async () => {
  const p = await novaPagina();
  await p.evaluate(() => { window.dispatchEvent(new Event("beforeprint")); prepararImpressao(); window.dispatchEvent(new Event("afterprint")); });
  assert.ok(await p.locator(".topbar").isVisible());
  await p.context().close();
});

test("impressão A4: tabela não corta e orçamento com 5 itens cabe em 1 página", async () => {
  const p = await novaPagina();
  await p.click("#btn-kits");
  await p.locator(".menu-kit-usar", { hasText: "PC Gamer de entrada" }).click();
  await p.fill("#cliente-nome", "Cliente Teste Impressão");
  await p.evaluate(() => prepararImpressao());
  // Mesma largura de uma folha A4 (abaixo do limite do layout de celular)
  await p.emulateMedia({ media: "print" });
  await p.setViewportSize({ width: 718, height: 1000 });
  const tabela = await p.evaluate(() => {
    const t = document.querySelector("#orcamento-card table");
    return { display: getComputedStyle(t).display, cabe: t.scrollWidth <= t.parentElement.clientWidth + 1 };
  });
  assert.equal(tabela.display, "table", "o layout de celular não pode valer na impressão");
  assert.ok(tabela.cabe, "a tabela não pode passar da largura da folha");
  const pdf = await p.pdf({ format: "A4", margin: { top: "10mm", bottom: "10mm", left: "12mm", right: "12mm" } });
  const paginas = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
  assert.equal(paginas, 1);
  await p.emulateMedia({ media: "screen" });
  await p.evaluate(() => restaurarAposImpressao());
  assert.ok(await p.locator("#cond-pag").isVisible(), "campos voltam ao normal depois de imprimir");
  assert.equal(await p.locator(".texto-do-select-impressao, .texto-obs-impressao").count(), 0);
  await p.context().close();
});

test("impressão cupom 80mm: rodapé alinhado às colunas visíveis", async () => {
  const p = await novaPagina();
  await p.click("#btn-layout-print");
  assert.equal(await p.$eval("#orcamento-card tfoot td[colspan]", td => td.colSpan), 3);
  await p.evaluate(() => prepararImpressao());
  assert.equal(await p.$eval("#orcamento-card tfoot td[colspan]", td => td.colSpan), 2);
  await p.evaluate(() => restaurarAposImpressao());
  assert.equal(await p.$eval("#orcamento-card tfoot td[colspan]", td => td.colSpan), 3);
  await p.click("#btn-layout-print");
  assert.equal(await p.$eval("#orcamento-card tfoot td[colspan]", td => td.colSpan), 4);
  await p.context().close();
});

test("PDF: documento limpo, salvo no histórico, modo escuro preservado", async () => {
  const p = await novaPagina();
  await escolherProduto(p, p.locator("#tabela-produtos tr").first(), "fonte 850");
  await p.fill("#cliente-nome", "Cliente PDF");
  await p.click("#btn-dark-mode");
  const [arquivo] = await Promise.all([p.waitForEvent("download"), p.click("#btn-pdf")]);
  assert.equal(arquivo.suggestedFilename(), "ORC-001 - Cliente PDF.pdf");
  const html = await p.evaluate(() => window.__htmlPDF);
  assert.doesNotMatch(html, /<input|<select|<textarea|<button/);
  assert.match(html, /Cliente PDF/);
  assert.ok(await p.evaluate(() => document.body.classList.contains("dark-theme")));
  assert.equal(await p.evaluate(() => obterHistorico().length), 1);
  await p.context().close();
});

test("margem: mostra lucro e avisa venda com prejuízo, e não vai para o PDF", async () => {
  const p = await novaPagina();
  await escolherProduto(p, p.locator("#tabela-produtos tr").first(), "ryzen 7");
  await p.click("#btn-margem");
  assert.match(await texto(p, "#margem-conteudo"), /Lucro\s*R\$ 275,00/);
  await p.locator(".valor-unitario").first().fill("");
  await p.locator(".valor-unitario").first().type("90000");
  assert.match(await p.textContent("#btn-margem"), /prejuízo/);
  const html = await p.evaluate(() => criarDocumentoEstatico().outerHTML);
  assert.doesNotMatch(html, /Margem|data-custo|975/);
  await p.context().close();
});

test("kits: adiciona kit com preços do catálogo e salva novo kit", async () => {
  const p = await novaPagina();
  await p.click("#btn-kits");
  await p.locator(".menu-kit-usar", { hasText: "PC Gamer de entrada" }).click();
  assert.equal(await p.locator("#tabela-produtos tr").count(), 5);
  // 1.250 + 1.999 + 320 + 389,90 + 649
  assert.equal(await texto(p, "#subtotal-display"), "R$ 4.607,90");
  await p.click("#btn-kits");
  await p.click("text=💾 Salvar itens do orçamento como kit");
  assert.ok(await p.evaluate(() => obterKits().some(k => k.nome === "Kit de teste" && k.itens.length === 5)));
  await p.context().close();
});

test("montador de PC: detecta incompatibilidade e adiciona ao orçamento", async () => {
  const p = await novaPagina({ url: "?demo=1" });
  await p.click("text=🖥️ Montador de PC");
  await p.uncheck("#montador-so-compativeis");
  await escolherOpcao(p, "#montador-cpu", /Ryzen 5 7600 /);
  await escolherOpcao(p, "#montador-placa-mae", /B550M AM4/);
  assert.match(await p.textContent("#montador-avisos"), /não encaixa/);
  await p.check("#montador-so-compativeis");
  assert.ok(await p.locator("#montador-placa-mae").count());
  await escolherOpcao(p, "#montador-placa-mae", /B650M AM5/);
  await escolherOpcao(p, "#montador-memoria", /DDR5/);
  await escolherOpcao(p, "#montador-fonte", /550W/);
  await p.selectOption("#montador-armazenamento", { index: 1 });
  const avisos = await p.textContent("#montador-avisos");
  assert.match(avisos, /compatíveis \(AM5\)/);
  assert.match(avisos, /DDR5 compatível/);
  assert.doesNotMatch(avisos, /⛔/);
  await p.click("text=➕ Adicionar ao orçamento");
  assert.equal(await p.locator("#tabela-produtos tr").count(), 5);
  await p.context().close();
});

test("histórico: duplicar, motivo de perda e aviso de cobrança", async () => {
  const p = await novaPagina({ url: "?demo=1" });
  assert.ok(await p.locator("#aviso-cobranca").isVisible());
  await p.click("text=📣 Ver quem cobrar");
  assert.equal(await p.locator("#lista-historico-corpo tr").count(), 1);
  await p.uncheck("#filtro-cobrar");
  const linha = p.locator("#lista-historico-corpo tr").nth(4);
  await linha.locator("select").selectOption({ label: "🔴 Cancelado" });
  await p.locator(".opcao-motivo", { hasText: "Prazo de entrega" }).click();
  await p.click("text=Salvar motivo");
  assert.match(await p.textContent("#lista-historico-corpo"), /Motivo: Prazo de entrega/);
  await p.locator("#lista-historico-corpo tr").first().locator("text=📑 Duplicar").click();
  assert.equal(await p.textContent("#num-orcamento"), "ORC-007");
  await p.context().close();
});

test("relatórios: produtos, motivos e vendedores", async () => {
  const p = await novaPagina({ url: "?demo=1" });
  await p.click("text=⚙️ Painel de Gestão Avançada");
  await p.click("text=📊 Relatórios");
  await p.selectOption("#periodo-relatorio", "tudo");
  assert.match(await p.textContent("#rel-orcados"), /\S/);
  assert.match(await p.textContent("#rel-motivos"), /Preço alto/);
  assert.match(await p.textContent("#rel-vendedores"), /Vendedor Demo|Carla/);
  assert.match(await p.textContent("#relatorio-cards"), /Faturamento/);
  await p.context().close();
});

test("catálogo: importa planilha CSV do Excel (acentos, custo e categoria)", async () => {
  const p = await novaPagina();
  const arquivo = path.join(os.tmpdir(), `catalogo-${Date.now()}.csv`);
  fs.writeFileSync(arquivo, Buffer.from("nome;preco;estoque;custo;categoria\r\nCabo HDMI Ação;\"1.234,50\";9;800,00;Outros\r\n", "latin1"));
  await p.click("text=⚙️ Painel de Gestão Avançada");
  await p.click("text=📦 Gerenciar Catálogo");
  await p.setInputFiles("#import-csv-catalogo", arquivo);
  await p.waitForFunction(() => obterCatalogo().some(x => x.nome === "Cabo HDMI Ação"));
  const produto = await p.evaluate(() => obterCatalogo().find(x => x.nome === "Cabo HDMI Ação"));
  assert.deepEqual(produto, { nome: "Cabo HDMI Ação", preco: "1234.50", estoque: 9, custo: "800.00", categoria: "outros" });
  fs.unlinkSync(arquivo);
  await p.context().close();
});

test("atalhos de teclado", async () => {
  const p = await novaPagina();
  await p.keyboard.press("Control+Enter");
  assert.equal(await p.locator("#tabela-produtos tr").count(), 2);
  await p.locator("body").click({ position: { x: 5, y: 5 } });
  await p.keyboard.press("?");
  assert.ok(await p.locator("#modal-atalhos").isVisible());
  await p.keyboard.press("Escape");
  await p.keyboard.press("Alt+M");
  assert.ok(await p.locator("#modal-montador").isVisible());
  await p.context().close();
});

test("gerador IA: envia objetivo e tom ao servidor e mostra o texto gerado", async () => {
  const p = await novaPagina();
  const pedidos = [];
  // O Gemini nunca é chamado de verdade: interceptamos o nosso próprio endpoint
  await p.route("**/api/gerar-mensagem", async rota => {
    pedidos.push(rota.request().postDataJSON());
    await rota.fulfill({ json: { texto: "*SSD em promoção* 🚀 Garanta o seu hoje!" } });
  });
  await p.click('button[aria-label="Abrir gerador de mensagens com IA"]');
  await p.fill("#ia-objetivo", "Oferecer SSD com desconto");
  await p.selectOption("#ia-tom", "urgente e focado em escassez");
  await p.click("#btn-gerar-ia");
  await p.waitForFunction(() => document.getElementById("ia-resultado").value.includes("SSD em promoção"));

  assert.deepEqual(pedidos, [{ objetivo: "Oferecer SSD com desconto", tom: "urgente e focado em escassez" }]);
  assert.equal(await p.isEnabled("#btn-gerar-ia"), true, "botão volta a funcionar");
  assert.equal(await p.getAttribute("#btn-gerar-ia", "aria-busy"), null);
  assert.deepEqual(p.erros, []);
  await p.context().close();
});

test("gerador IA: mostra o erro do servidor (ex.: limite de uso) sem travar o botão", async () => {
  const p = await novaPagina();
  await p.route("**/api/gerar-mensagem", rota => rota.fulfill({
    status: 429,
    json: { erro: "Muitas solicitações seguidas. Aguarde um minuto e tente de novo." }
  }));
  await p.click('button[aria-label="Abrir gerador de mensagens com IA"]');
  await p.fill("#ia-objetivo", "Cobrar cliente");
  await p.click("#btn-gerar-ia");
  await p.waitForFunction(() => document.getElementById("ia-resultado").value.startsWith("Erro:"));

  assert.match(await p.inputValue("#ia-resultado"), /Muitas solicitações seguidas/);
  assert.equal(await p.isEnabled("#btn-gerar-ia"), true);
  await p.context().close();
});

test("gerador IA: objetivo vazio não chama o servidor", async () => {
  const p = await novaPagina();
  let chamou = false;
  await p.route("**/api/gerar-mensagem", rota => { chamou = true; return rota.abort(); });
  await p.click('button[aria-label="Abrir gerador de mensagens com IA"]');
  await p.click("#btn-gerar-ia");
  await p.waitForTimeout(200);
  assert.equal(chamou, false);
  assert.ok(p.dialogos.some(d => /objetivo/i.test(d)), "avisa que falta o objetivo");
  await p.context().close();
});

test("PWA: manifesto e service worker acessíveis", async () => {
  const p = await novaPagina();
  const manifesto = await p.evaluate(() => fetch("manifest.webmanifest").then(r => r.json()));
  assert.equal(manifesto.display, "standalone");
  const sw = await p.evaluate(() => fetch("sw.js").then(r => r.text()));
  for (const arq of fs.readdirSync(path.join(__dirname, "..", "public", "js"))) {
    assert.ok(sw.includes(`"js/${arq}"`), `sw.js precisa guardar js/${arq} para funcionar offline`);
  }
  await p.context().close();
});

test("celular: sem rolagem lateral", async () => {
  const p = await novaPagina({ largura: 390, url: "?demo=1" });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390);
  await p.context().close();
});

test("celular: montador e demais janelas cabem na tela", async () => {
  for (const largura of [320, 390, 480, 768]) {
    const p = await novaPagina({ largura, url: "?demo=1" });
    const conferir = async (id) => {
      const medida = await p.$eval(`#${id} .modal-content`, el => ({
        direita: el.getBoundingClientRect().right, tela: window.innerWidth, sobra: el.scrollWidth - el.clientWidth
      }));
      assert.ok(medida.direita <= medida.tela, `${id} passa da borda em ${largura}px`);
      assert.ok(medida.sobra <= 0, `${id} corta o conteúdo em ${largura}px`);
    };
    await p.evaluate(() => abrirMontador());
    await escolherOpcao(p, "#montador-cpu", /Ryzen 5 7600 /);
    await conferir("modal-montador");
    await p.evaluate(() => { fecharMontador(); abrirGeradorIA(); });
    await conferir("modal-ia");
    await p.evaluate(() => { fecharGeradorIA(); abrirModalGestao(); mudarAbaGestao("tab-relatorios"); });
    await conferir("modal-gestao");
    await p.context().close();
  }
});

test("painel de gestão: abas cabem na janela e busca não deixa espaço vazio", async () => {
  for (const largura of [390, 769, 900, 1024, 1280]) {
    const p = await novaPagina({ largura, url: "?demo=1" });
    await p.evaluate(() => abrirModalGestao());
    const alturaFiltros = await p.$eval(".filtros-historico", el => el.offsetHeight);
    assert.ok(alturaFiltros <= 100, `filtros com ${alturaFiltros}px de altura em ${largura}px`);
    for (const aba of ["tab-dash", "tab-catalogo", "tab-crm", "tab-relatorios"]) {
      await p.evaluate(a => mudarAbaGestao(a), aba);
      const sobra = await p.$eval("#modal-gestao .modal-content", el => el.scrollWidth - el.clientWidth);
      assert.ok(sobra <= 0, `${aba} passa da janela em ${largura}px`);
    }
    await p.context().close();
  }
});

test("dados da loja: editáveis, salvos no navegador e usados no PDF e no WhatsApp", async () => {
  const p = await novaPagina();
  await p.fill("#header-nome", "Minha Loja");
  await p.fill("#header-cnpj", "CNPJ 11.222.333/0001-81");
  await p.reload();
  assert.equal(await p.inputValue("#header-nome"), "Minha Loja");
  assert.equal(await p.inputValue("#header-cnpj"), "CNPJ 11.222.333/0001-81");
  assert.match(await texto(p, ".signature-title"), /Responsável Comercial - Minha Loja/);
  await escolherProduto(p, p.locator("#tabela-produtos tr").first(), "fonte 850");
  await p.fill("#responsavel-nome", "Vendedor Teste");
  const html = await p.evaluate(() => criarDocumentoEstatico().outerHTML);
  assert.match(html, /Minha Loja/);
  assert.match(html, /11\.222\.333\/0001-81/);
  await p.evaluate(() => enviarWhatsApp());
  const link = await p.evaluate(() => decodeURIComponent(window.__abertos.at(-1)));
  assert.match(link, /Minha Loja$/);
  // Sem nome de loja, não sobra traço nem linha vazia
  await p.fill("#header-nome", "");
  assert.equal((await texto(p, ".signature-title")).trim(), "Responsável Comercial");
  assert.deepEqual(p.erros, []);
  await p.context().close();
});
