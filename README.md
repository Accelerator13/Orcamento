# 🧾 Sistema de Orçamentos para loja de informática

[![Testes](https://github.com/Accelerator13/Orcamento/actions/workflows/testes.yml/badge.svg)](https://github.com/Accelerator13/Orcamento/actions/workflows/testes.yml)

Projeto próprio, que criei para o meu dia a dia como vendedor em uma loja de informática. Com ele eu monto o orçamento, imprimo, gero o PDF e envio pelo WhatsApp, e o sistema guarda o histórico de vendas.

> A loja que aparece no sistema e nas imagens é **fictícia**. Para usar com a sua, clique no logo e nos dados do topo do orçamento e troque: tudo fica salvo só no seu navegador.

### 🔗 [Ver demonstração online](https://orcamentoonlineshopping.netlify.app/?demo=1)

> Abre com produtos, clientes e orçamentos **fictícios** para você testar à vontade. Os dados ficam só no seu navegador. Para usar do zero, abra [orcamentoonlineshopping.netlify.app](https://orcamentoonlineshopping.netlify.app/).

![Demonstração do sistema](docs/img/demonstracao.gif)

---

## ✨ Funcionalidades

**Orçamento**
- 🖥️ **Montador de PC:** escolha processador, placa-mãe, memória, placa de vídeo e fonte, e o sistema confere **soquete, tipo de memória (DDR4/DDR5), potência da fonte e vídeo integrado**, identificando tudo pelo nome do produto
- 📦 **Kits prontos** ("PC Office", "Upgrade SSD + RAM"...) adicionados com um clique, sempre com o preço atual do catálogo
- 💼 **Margem e lucro** do orçamento, visíveis só para o vendedor (nunca vão para o PDF, impressão ou WhatsApp), com alerta de venda com prejuízo
- Busca de produtos no catálogo enquanto digita, com as palavras em qualquer ordem ("fury 16" encontra "Kingston Fury Beast 16GB")
- **Estoque integrado:** produto sem estoque entra como *Sob encomenda* e a linha fica em vermelho
- Cálculo automático de subtotal, desconto (com trava de 20%), parcelamento e acréscimo do cartão
- **Validade da proposta** (padrão de 3 dias), impressa no orçamento e enviada no WhatsApp
- Numeração automática (ORC-001, ORC-002...) sem repetir códigos
- Tudo é salvo automaticamente: fechar a aba não perde o orçamento

**Cliente**
- **CNPJ ou CPF**, com máscara e validação dos dígitos verificadores
- CNPJ consultado na Receita Federal ([BrasilAPI](https://brasilapi.com.br)) e preenchido sozinho
- **CRM:** o cliente fica salvo e pode ser encontrado depois pelo **nome** ou pelo documento

**Saída**
- 📄 **PDF direto**, sem campos de formulário nem botões; no celular, abre o menu de compartilhar
- 🖨️ Impressão em **A4** ou **cupom térmico de 80 mm**
- 💬 Resumo pronto para o **WhatsApp do cliente**

**Gestão**
- Dashboard com faturamento, ticket médio e taxa de conversão
- 📊 **Relatórios por período:** produtos mais orçados e mais vendidos, motivos de perda e vendas por vendedor
- ❌ **Motivo de perda:** ao cancelar, o sistema pergunta por que o cliente não fechou
- 📣 **Aviso de cobrança** ao abrir o sistema: "você tem 3 clientes para cobrar hoje"
- Histórico com status (pendente, aprovado, cancelado), alerta de orçamento parado há mais de 3 dias, aviso de validade vencida e botão de **cobrança pelo WhatsApp**
- **Duplicar orçamento:** cria um novo a partir de um antigo, com número e validade novos
- Catálogo editável com **custo, estoque e categoria**, e **importação/exportação de planilha CSV** (integração com o controle de estoque)
- Backup completo em JSON, com **lembrete automático** quando passa de 7 dias sem backup

**Extras**
- 📲 **Instala como app (PWA)** no computador ou celular e **funciona sem internet**
- ⌨️ **Atalhos de teclado** (aperte `?` no sistema para ver todos)
- 🤖 Gerador de mensagens de venda com IA (Google Gemini). A chave fica no servidor, nunca no navegador.
- 🌙 Modo escuro (o PDF e a impressão sempre saem claros)
- 📱 Layout adaptado para celular
- 🧪 Modo demonstração com dados fictícios (`?demo=1`)

## 📸 Telas

| Orçamento | PDF gerado |
|---|---|
| ![Tela de orçamento](docs/img/orcamento.png) | ![PDF gerado](docs/img/pdf.png) |

| Montador de PC | Avisando incompatibilidade |
|---|---|
| ![Montador de PC](docs/img/montador.png) | ![Montador com erro](docs/img/montador-erro.png) |

| Relatórios | Margem e kits |
|---|---|
| ![Relatórios](docs/img/relatorios.png) | ![Kits e margem](docs/img/kits.png) |

| Painel de gestão | Catálogo com estoque |
|---|---|
| ![Painel](docs/img/painel.png) | ![Catálogo](docs/img/catalogo.png) |

| Modo escuro | Celular |
|---|---|
| ![Modo escuro](docs/img/modo-escuro.png) | ![Celular](docs/img/celular.png) |

## 🛠️ Tecnologias

- **Front-end:** HTML, CSS e JavaScript puro (sem framework), organizado em módulos por responsabilidade
- **Back-end:** Node.js + Express (servidor local) e Netlify Functions (produção)
- **APIs:** Google Gemini (IA), BrasilAPI (CNPJ), WhatsApp (link `api.whatsapp.com`)
- **PDF:** html2pdf.js, carregado só quando o botão é usado
- **Testes:** `node:test` + **Playwright** (navegador real), rodando no **GitHub Actions** a cada push
- **PWA:** manifesto + service worker (modo offline)
- **Armazenamento:** `localStorage` do navegador, com backup/restauração em JSON

## 🚀 Como rodar no seu computador

Pré-requisito: [Node.js](https://nodejs.org) 20 ou mais recente.

```bash
git clone https://github.com/Accelerator13/Orcamento.git
cd Orcamento
npm install
cp .env.example .env      # no Windows: copy .env.example .env
```

Edite o `.env` e coloque sua chave do Gemini (crie uma em [aistudio.google.com/apikey](https://aistudio.google.com/apikey)):

```
GEMINI_API_KEY=sua_chave_aqui
```

Depois:

```bash
npm start
```

Acesse **http://localhost:3000**. Para ver com dados de exemplo: **http://localhost:3000/?demo=1**

> 💡 Sem a chave do Gemini, ou abrindo o `public/index.html` direto, tudo funciona, **menos** o Gerador IA.

### Testes

```bash
npm test                      # servidor, IA e função da Netlify
npx playwright install chromium   # só na primeira vez
npm run test:e2e              # abre o sistema num navegador e testa como um vendedor
```

Os dois rodam sozinhos no GitHub a cada push (aba **Actions**). O Gemini nunca é chamado de verdade nos testes: nos testes do servidor a função recebe um `fetch` falso, e nos testes do navegador o endpoint `/api/gerar-mensagem` é interceptado com `page.route`, então nenhuma cota da API é gasta.

### Instalar como aplicativo

Com o sistema aberto em `http://localhost:3000` ou no endereço da Netlify, clique em **📲 Instalar app** na barra de botões (Chrome/Edge). No celular, use **Adicionar à tela inicial**. Depois de aberto uma vez, ele funciona sem internet, mas a busca de CNPJ e a IA precisam de conexão.

### Atalhos de teclado

| Atalho | Ação |
|---|---|
| `Ctrl` + `Enter` | Adicionar item |
| `Ctrl` + `P` | Salvar e imprimir |
| `Alt` + `P` | Salvar e baixar PDF |
| `Alt` + `W` | Enviar pelo WhatsApp |
| `Alt` + `K` | Kits prontos |
| `Alt` + `M` | Montador de PC |
| `Alt` + `G` | Painel de gestão |
| `Alt` + `N` | Novo orçamento |
| `?` | Lista de atalhos |

## 🌐 Publicar na Netlify

O projeto já vem configurado (`netlify.toml`): o site é a pasta `public/`, e o Gerador IA roda como função serverless.

1. Em [app.netlify.com](https://app.netlify.com), clique em **Add new site → Import an existing project** e escolha este repositório do GitHub.
2. Não mude nada nas configurações de build (o `netlify.toml` cuida disso).
3. Em **Site configuration → Environment variables**, crie `GEMINI_API_KEY` com a sua chave.
4. Faça o deploy e acesse `https://seu-site.netlify.app/?demo=1`.

## 📑 Importar o catálogo de uma planilha

No painel, em **Gerenciar Catálogo → Importar planilha (CSV)**. Colunas aceitas (com ou sem cabeçalho, separador `;` ou `,`):

```csv
nome;preco;estoque;custo;categoria
SSD Kingston NV2 1TB;389,90;8;300,00;Armazenamento
Monitor 24" IPS;699,00;0;560,00;Outros
```

Só `nome` e `preco` são obrigatórias. A categoria pode ficar em branco: o sistema descobre pelo nome do produto.

Produtos com o mesmo nome são **atualizados** (preço e estoque); os demais são **adicionados**. Arquivos salvos pelo Excel com acentos funcionam normalmente.

## 📁 Estrutura

```
├── public/              → o site (o que o navegador recebe)
│   ├── index.html
│   ├── style.css
│   ├── logo.png
│   └── js/
│       ├── config.js      constantes (formas de pagamento, limites, catálogo padrão)
│       ├── utils.js       armazenamento, formatação de moeda, telefone, download
│       ├── dados.js       catálogo, estoque, custo e CRM
│       ├── pecas.js       identifica categoria e especificações das peças pelo nome
│       ├── cliente.js     CNPJ/CPF, BrasilAPI e busca de clientes
│       ├── orcamento.js   linhas de produto, cálculos e busca no catálogo
│       ├── historico.js   rascunho, numeração, validade e histórico
│       ├── impressao.js   impressão A4 / cupom 80 mm
│       ├── pdf.js         geração do PDF
│       ├── gestao.js      painel: dashboard, histórico, catálogo e CRM
│       ├── backup.js      backup JSON, lembrete e planilha CSV
│       ├── demo.js        modo demonstração
│       ├── vendas.js      margem, motivo de perda e aviso de cobrança
│       ├── kits.js        kits prontos
│       ├── montador.js    montador de PC
│       ├── relatorios.js  relatórios por período
│       ├── atalhos.js     atalhos de teclado
│       ├── acoes.js       WhatsApp, logo, tema e limpar tela
│       ├── ia.js          tela do Gerador IA
│       ├── app.js         eventos gerais e inicialização
│       └── pwa.js         instalação como app
│   ├── sw.js              service worker (modo offline)
│   ├── manifest.webmanifest
│   └── icons/
├── lib/gerar-mensagem.js  lógica da IA (usada pelo servidor e pela Netlify)
├── lib/protecao.js        limite por IP e checagem de origem do endpoint da IA
├── netlify/functions/     função serverless da IA
├── server.js              servidor local (Express)
├── server.test.js         testes do servidor
├── tests/e2e.test.js      testes no navegador (Playwright)
├── .github/workflows/     testes automáticos no GitHub Actions
└── netlify.toml           configuração de deploy
```

## 🔒 Segurança

- A chave da IA fica só no servidor (`.env` local ou variável de ambiente na Netlify)
- Limite de 10 pedidos por minuto por IP, no servidor local e na função da Netlify (`lib/protecao.js`). Na Netlify a contagem fica na memória da função, então é uma primeira barreira; para um limite rígido seria preciso guardar a contagem fora dela (ex.: Redis).
- A função da Netlify só aceita chamadas feitas pelo navegador a partir do próprio site: pedidos com `Origin` de outro domínio recebem 403
- Entrada validada antes de chegar à IA: objetivo de até 300 caracteres e tom só da lista permitida (evita *prompt injection* pelo campo de tom)
- Todo texto vindo do usuário ou de backups é escapado antes de ir para a tela (proteção contra XSS)
- O servidor expõe apenas a pasta `public/`

## 🗺️ Próximos passos

- [ ] **Banco de dados na nuvem + login (Supabase):** hoje cada navegador tem os próprios dados. O caminho planejado é:
  1. Criar um projeto no [Supabase](https://supabase.com) com as tabelas `orcamentos`, `produtos`, `clientes` e `kits`
  2. Ativar login por e-mail (um usuário por vendedor) e regras de acesso (RLS)
  3. Trocar as funções `lerArmazenamento`/`escreverArmazenamento` (em `utils.js`) por chamadas ao Supabase, mantendo o `localStorage` como cópia offline
- [ ] Migração para React + TypeScript

---

Desenvolvido por **Alexandre Pereira de Paula** · [LinkedIn](https://linkedin.com/in/alexandre-pereira1318xd) · [GitHub](https://github.com/Accelerator13)
