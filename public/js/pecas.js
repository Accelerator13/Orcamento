// ==========================================================================
// PEÇAS DE PC: CATEGORIA E ESPECIFICAÇÕES A PARTIR DO NOME DO PRODUTO
// O vendedor não precisa cadastrar soquete, tipo de memória ou consumo: o
// sistema deduz pelo nome ("Placa-Mãe B550M AM4 DDR4" → AM4 + DDR4).
// Se o catálogo tiver "categoria" preenchida, ela tem prioridade.
// Os consumos de energia são ESTIMATIVAS para dimensionar a fonte.
// ==========================================================================
const CATEGORIAS_PECA = {
  cpu: "Processador",
  "placa-mae": "Placa-mãe",
  memoria: "Memória RAM",
  gpu: "Placa de vídeo",
  armazenamento: "Armazenamento",
  fonte: "Fonte",
  gabinete: "Gabinete",
  outros: "Outros"
};

// Chipset → soquete
const CHIPSETS = {
  AM4: ["A320", "B350", "X370", "B450", "X470", "A520", "B550", "X570"],
  AM5: ["A620", "B650", "B650E", "X670", "X670E", "B840", "B850", "X870", "X870E"],
  LGA1200: ["H410", "B460", "H470", "Z490", "H510", "B560", "H570", "Z590"],
  LGA1700: ["H610", "B660", "H670", "Z690", "B760", "H770", "Z790"],
  LGA1851: ["H810", "B860", "Z890"]
};

// Consumo típico (W) das placas de vídeo mais vendidas — estimativa
const CONSUMO_GPU = [
  [/rtx\s*5090/, 575], [/rtx\s*5080/, 360], [/rtx\s*5070\s*ti/, 300], [/rtx\s*5070/, 250], [/rtx\s*5060\s*ti/, 180], [/rtx\s*5060/, 145],
  [/rtx\s*4090/, 450], [/rtx\s*4080/, 320], [/rtx\s*4070\s*ti/, 285], [/rtx\s*4070\s*super/, 220], [/rtx\s*4070/, 200], [/rtx\s*4060\s*ti/, 160], [/rtx\s*4060/, 115],
  [/rtx\s*3090/, 350], [/rtx\s*3080/, 320], [/rtx\s*3070/, 220], [/rtx\s*3060\s*ti/, 200], [/rtx\s*3060/, 170], [/rtx\s*3050/, 130],
  [/gtx\s*1660/, 125], [/gtx\s*1650/, 75],
  [/rx\s*9070\s*xt/, 304], [/rx\s*9070/, 220], [/rx\s*9060\s*xt/, 160],
  [/rx\s*7900\s*xtx/, 355], [/rx\s*7900/, 315], [/rx\s*7800/, 263], [/rx\s*7700/, 245], [/rx\s*7600/, 165],
  [/rx\s*6750/, 250], [/rx\s*6700/, 230], [/rx\s*6650/, 180], [/rx\s*6600/, 132], [/rx\s*6500/, 107],
  [/arc\s*b580/, 190], [/arc\s*a770/, 225], [/arc\s*a750/, 225]
];

function normalizarNomePeca(nome) {
  return String(nome || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function detectarCategoria(nome) {
  const n = normalizarNomePeca(nome);
  if (/placa de video|\b(rtx|gtx)\s*\d|radeon|\brx\s*\d{4}|\barc\s*[ab]\d{3}/.test(n)) return "gpu";
  if (/placa[- ]?mae|motherboard/.test(n)) return "placa-mae";
  if (/processador|\bryzen\b|\bcore\s*(i[3579]|ultra)|\bintel\s*core|\bathlon\b|\bxeon\b|\bpentium\b|\bceleron\b/.test(n)) return "cpu";
  if (/fonte|\bpsu\b/.test(n)) return "fonte";
  if (/memoria|\bram\b|\bddr[345]\b/.test(n)) return "memoria";
  if (/\bssd\b|\bnvme\b|\bhd\b|\bhdd\b|disco rigido/.test(n)) return "armazenamento";
  if (/gabinete/.test(n)) return "gabinete";
  return "outros";
}

function soqueteExplicito(n) {
  const m = n.match(/\b(am4|am5|lga\s*1200|lga\s*1700|lga\s*1851)\b/);
  return m ? m[1].replace(/\s+/g, "").toUpperCase() : null;
}

function soqueteDoChipset(n) {
  for (const [soquete, chipsets] of Object.entries(CHIPSETS)) {
    for (const c of chipsets) {
      if (new RegExp(`\\b${c.toLowerCase()}[a-z]?\\b`).test(n)) return soquete;
    }
  }
  return null;
}

function especificacoesCPU(n) {
  const spec = { soquete: soqueteExplicito(n), tdp: 65, videoIntegrado: null };
  const ryzen = n.match(/ryzen\s*[3579]\s*(\d{4})([a-z0-9]*)/);
  if (ryzen) {
    const serie = Number(ryzen[1][0]);
    const sufixo = ryzen[2] || "";
    if (!spec.soquete) spec.soquete = serie >= 7 ? "AM5" : "AM4";
    // TDP aproximado: X3D e Ryzen 9 gastam mais; Ryzen 5 e 5700X ficam em 65W
    if (sufixo.includes("x3d")) spec.tdp = 120;
    else if (/ryzen\s*9/.test(n)) spec.tdp = serie >= 7 ? 170 : 105;
    else if (/ryzen\s*7/.test(n) && sufixo.startsWith("x") && ryzen[1] !== "5700") spec.tdp = 105;
    // Ryzen 7000+ têm vídeo integrado (exceto "F"); Ryzen AM4 só os com "G"
    spec.videoIntegrado = serie >= 7 ? !sufixo.includes("f") : sufixo.includes("g");
  }
  const intel = n.match(/i[3579][-\s]*(\d{4,5})([a-z]*)/);
  if (intel) {
    const num = intel[1];
    const geracao = num.length === 5 ? Number(num.slice(0, 2)) : Number(num[0]);
    if (!spec.soquete) {
      if (geracao >= 12 && geracao <= 14) spec.soquete = "LGA1700";
      else if (geracao === 10 || geracao === 11) spec.soquete = "LGA1200";
    }
    if (intel[2].includes("k")) spec.tdp = 125;
    spec.videoIntegrado = !intel[2].includes("f");
  }
  const ultra = n.match(/core\s*ultra\s*[3579]\s*(2\d{2})([a-z]*)/);
  if (ultra) {
    if (!spec.soquete) spec.soquete = "LGA1851";
    if (ultra[2].includes("k")) spec.tdp = 125;
    spec.videoIntegrado = !ultra[2].includes("f");
  }
  return spec;
}

function especificacoesPlacaMae(n) {
  const soquete = soqueteExplicito(n) || soqueteDoChipset(n);
  // "DDR4" ou a abreviação "D4"/"D5" que alguns fabricantes usam (ex.: B760M-A D4)
  let memoria = (n.match(/\bddr([345])\b/) || n.match(/\bd([45])\b/) || [])[1];
  memoria = memoria ? `DDR${memoria}` : (soquete === "AM5" || soquete === "LGA1851" ? "DDR5" : soquete === "AM4" || soquete === "LGA1200" ? "DDR4" : null);
  return { soquete, memoria };
}

function especificacoesGPU(n) {
  const achado = CONSUMO_GPU.find(([re]) => re.test(n));
  return { consumo: achado ? achado[1] : 200, consumoEstimado: !achado };
}

// Devolve { categoria, ...especificações } para um produto do catálogo
function especificacoesDaPeca(produto) {
  const nome = typeof produto === "string" ? produto : produto && produto.nome;
  const n = normalizarNomePeca(nome);
  const categoria = (produto && CATEGORIAS_PECA[produto.categoria]) ? produto.categoria : detectarCategoria(nome);
  const spec = { categoria };
  if (categoria === "cpu") Object.assign(spec, especificacoesCPU(n));
  if (categoria === "placa-mae") Object.assign(spec, especificacoesPlacaMae(n));
  if (categoria === "memoria") {
    const tipo = (n.match(/\bddr([345])\b/) || [])[1];
    spec.tipo = tipo ? `DDR${tipo}` : null;
  }
  if (categoria === "gpu") Object.assign(spec, especificacoesGPU(n));
  if (categoria === "fonte") {
    const w = n.match(/(\d{3,4})\s*w\b/);
    spec.potencia = w ? Number(w[1]) : null;
  }
  return spec;
}

// Potência de fonte recomendada: (processador + placa de vídeo + resto) com folga de 30%
function fonteRecomendada(tdpCPU, consumoGPU) {
  const total = (tdpCPU || 65) + (consumoGPU || 0) + 100;
  return Math.ceil((total * 1.3) / 50) * 50;
}

// Confere uma montagem. pecas = { cpu, "placa-mae", memoria, gpu, fonte, ... }
// (cada uma é um produto do catálogo ou null). Devolve lista de avisos
// { nivel: "erro" | "aviso" | "ok", texto }.
function verificarCompatibilidade(pecas) {
  const avisos = [];
  const spec = {};
  for (const [cat, p] of Object.entries(pecas)) if (p) spec[cat] = especificacoesDaPeca(p);
  const cpu = spec.cpu, placa = spec["placa-mae"], mem = spec.memoria, gpu = spec.gpu, fonte = spec.fonte;

  if (cpu && placa) {
    if (cpu.soquete && placa.soquete) {
      if (cpu.soquete !== placa.soquete) avisos.push({ nivel: "erro", texto: `Processador (${cpu.soquete}) não encaixa na placa-mãe (${placa.soquete}).` });
      else avisos.push({ nivel: "ok", texto: `Processador e placa-mãe compatíveis (${cpu.soquete}).` });
    } else {
      avisos.push({ nivel: "aviso", texto: "Não deu para identificar o soquete do processador ou da placa-mãe. Confira manualmente." });
    }
  }
  if (mem && placa) {
    if (mem.tipo && placa.memoria) {
      if (mem.tipo !== placa.memoria) avisos.push({ nivel: "erro", texto: `A memória é ${mem.tipo}, mas a placa-mãe usa ${placa.memoria}.` });
      else avisos.push({ nivel: "ok", texto: `Memória ${mem.tipo} compatível com a placa-mãe.` });
    } else {
      avisos.push({ nivel: "aviso", texto: "Não deu para identificar o tipo de memória (DDR4/DDR5). Confira manualmente." });
    }
  }
  if (cpu && !pecas.gpu) {
    if (cpu.videoIntegrado === false) avisos.push({ nivel: "erro", texto: "Esse processador não tem vídeo integrado: a montagem precisa de placa de vídeo." });
    else if (cpu.videoIntegrado === true) avisos.push({ nivel: "ok", texto: "Sem placa de vídeo: o processador tem vídeo integrado." });
  }
  if (fonte && (cpu || gpu)) {
    const recomendada = fonteRecomendada(cpu && cpu.tdp, gpu && gpu.consumo);
    if (!fonte.potencia) {
      avisos.push({ nivel: "aviso", texto: `Não deu para ler a potência da fonte. Recomendado: ${recomendada}W ou mais.` });
    } else if (fonte.potencia < recomendada) {
      const consumoBruto = (cpu ? cpu.tdp : 65) + (gpu ? gpu.consumo : 0) + 100;
      avisos.push({
        nivel: fonte.potencia < consumoBruto ? "erro" : "aviso",
        texto: `Fonte de ${fonte.potencia}W é pouca para esta montagem. Recomendado: ${recomendada}W ou mais.`
      });
    } else {
      avisos.push({ nivel: "ok", texto: `Fonte de ${fonte.potencia}W atende (recomendado: ${recomendada}W).` });
    }
    if (gpu && gpu.consumoEstimado) avisos.push({ nivel: "aviso", texto: "Consumo da placa de vídeo estimado em 200W (modelo não reconhecido)." });
  } else if (!fonte && gpu) {
    avisos.push({ nivel: "aviso", texto: `Falta a fonte. Para essa placa de vídeo, use ${fonteRecomendada(cpu && cpu.tdp, gpu.consumo)}W ou mais.` });
  }
  ["cpu", "placa-mae", "memoria", "armazenamento", "fonte"].forEach(cat => {
    if (!pecas[cat]) avisos.push({ nivel: "aviso", texto: `Falta escolher: ${CATEGORIAS_PECA[cat]}.` });
  });
  return avisos;
}
