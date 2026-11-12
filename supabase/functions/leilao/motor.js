// Gerado por scripts/funcao-leilao.mjs a partir de packages/engine. Não edite à mão.

// packages/engine/src/match/formations.ts
var B4 = [
  { pos: "GOL", x: 4, y: 34 },
  { pos: "LE", x: 28, y: 9 },
  { pos: "ZAG", x: 21, y: 26 },
  { pos: "ZAG", x: 21, y: 42 },
  { pos: "LD", x: 28, y: 59 }
];
var FORMACOES = {
  "4-4-2": [
    ...B4,
    { pos: "PE", x: 56, y: 10 },
    { pos: "MC", x: 49, y: 27 },
    { pos: "MC", x: 49, y: 41 },
    { pos: "PD", x: 56, y: 58 },
    { pos: "ATA", x: 78, y: 28 },
    { pos: "ATA", x: 78, y: 40 }
  ],
  "4-3-3": [
    ...B4,
    { pos: "MC", x: 52, y: 22 },
    { pos: "VOL", x: 40, y: 34 },
    { pos: "MC", x: 52, y: 46 },
    { pos: "PE", x: 78, y: 11 },
    { pos: "ATA", x: 84, y: 34 },
    { pos: "PD", x: 78, y: 57 }
  ],
  "4-2-3-1": [
    ...B4,
    { pos: "VOL", x: 42, y: 26 },
    { pos: "VOL", x: 42, y: 42 },
    { pos: "PE", x: 68, y: 12 },
    { pos: "MEI", x: 66, y: 34 },
    { pos: "PD", x: 68, y: 56 },
    { pos: "ATA", x: 85, y: 34 }
  ],
  "3-5-2": [
    { pos: "GOL", x: 4, y: 34 },
    { pos: "ZAG", x: 22, y: 18 },
    { pos: "ZAG", x: 19, y: 34 },
    { pos: "ZAG", x: 22, y: 50 },
    { pos: "LE", x: 52, y: 7 },
    { pos: "MC", x: 55, y: 24 },
    { pos: "VOL", x: 42, y: 34 },
    { pos: "MC", x: 55, y: 44 },
    { pos: "LD", x: 52, y: 61 },
    { pos: "ATA", x: 80, y: 27 },
    { pos: "ATA", x: 80, y: 41 }
  ],
  "5-3-2": [
    { pos: "GOL", x: 4, y: 34 },
    { pos: "LE", x: 32, y: 7 },
    { pos: "ZAG", x: 20, y: 20 },
    { pos: "ZAG", x: 18, y: 34 },
    { pos: "ZAG", x: 20, y: 48 },
    { pos: "LD", x: 32, y: 61 },
    { pos: "MC", x: 48, y: 22 },
    { pos: "VOL", x: 44, y: 34 },
    { pos: "MC", x: 48, y: 46 },
    { pos: "ATA", x: 78, y: 28 },
    { pos: "ATA", x: 78, y: 40 }
  ],
  "4-1-4-1": [
    ...B4,
    { pos: "VOL", x: 38, y: 34 },
    { pos: "PE", x: 62, y: 10 },
    { pos: "MC", x: 56, y: 26 },
    { pos: "MC", x: 56, y: 42 },
    { pos: "PD", x: 62, y: 58 },
    { pos: "ATA", x: 84, y: 34 }
  ],
  "3-4-3": [
    { pos: "GOL", x: 4, y: 34 },
    { pos: "ZAG", x: 22, y: 18 },
    { pos: "ZAG", x: 19, y: 34 },
    { pos: "ZAG", x: 22, y: 50 },
    { pos: "LE", x: 50, y: 8 },
    { pos: "MC", x: 48, y: 28 },
    { pos: "MC", x: 48, y: 40 },
    { pos: "LD", x: 50, y: 60 },
    { pos: "PE", x: 78, y: 14 },
    { pos: "ATA", x: 84, y: 34 },
    { pos: "PD", x: 78, y: 54 }
  ],
  "4-5-1": [
    ...B4,
    { pos: "PE", x: 58, y: 10 },
    { pos: "MC", x: 50, y: 24 },
    { pos: "VOL", x: 44, y: 34 },
    { pos: "MC", x: 50, y: 44 },
    { pos: "PD", x: 58, y: 58 },
    { pos: "ATA", x: 80, y: 34 }
  ],
  "4-4-2L": [
    ...B4,
    { pos: "VOL", x: 40, y: 34 },
    { pos: "MC", x: 52, y: 20 },
    { pos: "MC", x: 52, y: 48 },
    { pos: "MEI", x: 64, y: 34 },
    { pos: "ATA", x: 80, y: 27 },
    { pos: "ATA", x: 80, y: 41 }
  ]
};
function taticaPadrao(formacao = "4-3-3", mentalidade = 3) {
  return {
    formacao,
    mentalidade,
    linha: 2,
    pressao: 2,
    ritmo: 2,
    largura: 2,
    passe: 2,
    contraAtaque: false,
    bolaParada: "area",
    marcacao: "zona",
    papeis: FORMACOES[formacao].map(() => "padrao"),
    subsAuto: true
  };
}

// packages/engine/src/types.ts
var A = {
  FIN: 0,
  CAB: 1,
  PAS: 2,
  CRU: 3,
  DRI: 4,
  CON: 5,
  DES: 6,
  MAR: 7,
  VIS: 8,
  DEC: 9,
  POS: 10,
  GAR: 11,
  LID: 12,
  CMP: 13,
  VEL: 14,
  RES: 15,
  FOR: 16,
  AGI: 17,
  REF: 18,
  MAO: 19,
  SAI: 20
};
var N_ATTR = 21;

// packages/engine/src/core/date.ts
function daysFromCivil(y, m, d) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
var EPOCH = daysFromCivil(2026, 1, 1);

// packages/engine/src/player/attributes.ts
var PESOS = {
  GOL: { REF: 0.3, MAO: 0.2, SAI: 0.15, POS: 0.1, DEC: 0.08, AGI: 0.07, CMP: 0.05, PAS: 0.05 },
  ZAG: { DES: 0.17, MAR: 0.17, CAB: 0.14, POS: 0.14, FOR: 0.1, VEL: 0.06, DEC: 0.07, CMP: 0.05, PAS: 0.05, GAR: 0.05 },
  LD: { VEL: 0.14, CRU: 0.12, DES: 0.12, MAR: 0.1, RES: 0.1, PAS: 0.1, DRI: 0.07, POS: 0.08, AGI: 0.07, DEC: 0.05, CON: 0.05 },
  LE: { VEL: 0.14, CRU: 0.12, DES: 0.12, MAR: 0.1, RES: 0.1, PAS: 0.1, DRI: 0.07, POS: 0.08, AGI: 0.07, DEC: 0.05, CON: 0.05 },
  VOL: { DES: 0.16, MAR: 0.12, PAS: 0.14, POS: 0.13, DEC: 0.1, RES: 0.08, FOR: 0.08, GAR: 0.07, VIS: 0.06, CMP: 0.06 },
  MC: { PAS: 0.18, VIS: 0.12, DEC: 0.12, CON: 0.12, RES: 0.09, DES: 0.08, POS: 0.07, DRI: 0.07, CMP: 0.08, FIN: 0.04, GAR: 0.03 },
  MEI: { PAS: 0.16, VIS: 0.16, CON: 0.15, DRI: 0.13, DEC: 0.1, FIN: 0.1, CMP: 0.08, AGI: 0.07, VEL: 0.05 },
  PD: { VEL: 0.17, DRI: 0.17, CRU: 0.1, CON: 0.12, FIN: 0.12, AGI: 0.1, PAS: 0.08, DEC: 0.06, VIS: 0.04, CMP: 0.04 },
  PE: { VEL: 0.17, DRI: 0.17, CRU: 0.1, CON: 0.12, FIN: 0.12, AGI: 0.1, PAS: 0.08, DEC: 0.06, VIS: 0.04, CMP: 0.04 },
  ATA: { FIN: 0.25, CAB: 0.12, CMP: 0.12, POS: 0.12, CON: 0.1, VEL: 0.09, FOR: 0.08, DRI: 0.06, AGI: 0.06 }
};
var PESOS_VET = Object.fromEntries(
  Object.keys(PESOS).map((p) => {
    const v = new Array(N_ATTR).fill(0);
    for (const [k, w] of Object.entries(PESOS[p])) v[A[k]] = w;
    return [p, v];
  })
);
var VIZINHAS = {
  GOL: [],
  ZAG: ["VOL", "LD", "LE"],
  LD: ["LE", "PD", "ZAG"],
  LE: ["LD", "PE", "ZAG"],
  VOL: ["MC", "ZAG"],
  MC: ["VOL", "MEI"],
  MEI: ["MC", "PD", "PE", "ATA"],
  PD: ["PE", "MEI", "ATA", "LD"],
  PE: ["PD", "MEI", "ATA", "LE"],
  ATA: ["PD", "PE", "MEI"]
};
function ratingAt(a, pos) {
  const w = PESOS_VET[pos];
  let s = 0;
  for (let i = 0; i < N_ATTR; i++) s += a[i] * w[i];
  return s;
}
function fatorPosicao(origem, secundarias, pos) {
  if (pos === origem) return 1;
  if (secundarias.includes(pos)) return 0.97;
  if (pos === "GOL" || origem === "GOL") return 0.4;
  if (VIZINHAS[origem].includes(pos)) return 0.9;
  return 0.75;
}

// packages/engine/src/core/rng.ts
function rotl(x, k) {
  return (x << k | x >>> 32 - k) >>> 0;
}
function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return h >>> 0;
}
function splitmix32(a) {
  return () => {
    a = a + 2654435769 >>> 0;
    let t = a ^ a >>> 16;
    t = Math.imul(t, 569420461);
    t = t ^ t >>> 15;
    t = Math.imul(t, 1935289751);
    t = t ^ t >>> 15;
    return t >>> 0;
  };
}
function seedState(seed) {
  const n = typeof seed === "string" ? hashString(seed) : seed >>> 0;
  const sm = splitmix32(n);
  const s = [sm(), sm(), sm(), sm()];
  if ((s[0] | s[1] | s[2] | s[3]) === 0) s[0] = 1;
  return s;
}
var Rng = class _Rng {
  s;
  constructor(seed) {
    this.s = Array.isArray(seed) ? [seed[0], seed[1], seed[2], seed[3]] : seedState(seed);
  }
  /** Próximo inteiro sem sinal de 32 bits. */
  nextU32() {
    const s = this.s;
    const result = Math.imul(rotl(Math.imul(s[1], 5) >>> 0, 7), 9) >>> 0;
    const t = s[1] << 9 >>> 0;
    s[2] = (s[2] ^ s[0]) >>> 0;
    s[3] = (s[3] ^ s[1]) >>> 0;
    s[1] = (s[1] ^ s[2]) >>> 0;
    s[0] = (s[0] ^ s[3]) >>> 0;
    s[2] = (s[2] ^ t) >>> 0;
    s[3] = rotl(s[3], 11);
    return result;
  }
  /** Float em [0, 1). */
  next() {
    return this.nextU32() / 4294967296;
  }
  /** Inteiro em [min, max] inclusivo. */
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  range(min, max) {
    return min + this.next() * (max - min);
  }
  chance(p) {
    return this.next() < p;
  }
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }
  /** Escolha ponderada; pesos ≥ 0. Retorna índice. */
  weightedIndex(weights) {
    let total = 0;
    for (const w of weights) total += w > 0 ? w : 0;
    if (total <= 0) return Math.floor(this.next() * weights.length);
    let r = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      const w = weights[i] > 0 ? weights[i] : 0;
      if (r < w) return i;
      r -= w;
    }
    return weights.length - 1;
  }
  weighted(items, weight) {
    return items[this.weightedIndex(items.map(weight))];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
  /** Aproximação de normal (soma de 4 uniformes), média 0, desvio ~1. */
  normal() {
    return (this.next() + this.next() + this.next() + this.next() - 2) * 1.7320508075688772;
  }
  gauss(mean, sd) {
    return mean + this.normal() * sd;
  }
  /** Gera um sub-RNG independente e determinístico a partir de uma chave. */
  fork(key) {
    return new _Rng(hashString(key) ^ this.nextU32());
  }
};
function rngFor(...parts) {
  return new Rng(hashString(parts.join("|")));
}

// packages/engine/src/match/draft.ts
var DRAFT_TITULARES = 11;
var DRAFT_RESERVAS = 2;
var DRAFT_POR_TIME = DRAFT_TITULARES + DRAFT_RESERVAS;
function raridade(ovr, c) {
  return ovr >= c[0] ? "lenda" : ovr >= c[1] ? "ouro" : ovr >= c[2] ? "prata" : "bronze";
}
function aplicarAjuste(escolhas, titulares, reservas) {
  const porId = new Map(escolhas.map((x) => [x.carta.id, x.carta]));
  const todos = [...titulares, ...reservas];
  if (titulares.length !== DRAFT_TITULARES || todos.length !== escolhas.length || new Set(todos).size !== todos.length || !todos.every((id) => porId.has(id))) return null;
  return [...titulares.map((id, vaga) => ({ carta: porId.get(id), vaga })), ...reservas.map((id) => ({ carta: porId.get(id), vaga: -1 }))];
}
function ovrNaPosicao(c, pos) {
  return Math.round(ratingAt(c.a, pos) * fatorPosicao(c.pos, c.posSec, pos));
}
var CORES_DRAFT = [
  ["#7c3aed", "#ffffff"],
  ["#a3e635", "#0b0614"]
];
function fichaDraft(lado, nome, formacao, mentalidade, escolhas) {
  const tit = escolhas.filter((x) => x.vaga >= 0).sort((a, b) => a.vaga - b.vaga);
  const res = escolhas.filter((x) => x.vaga < 0);
  const jogadores = {};
  [...tit, ...res].forEach(({ carta: c }, i) => {
    jogadores[c.id] = { id: c.id, nome: c.nome, num: i + 1, pos: c.pos, posSec: c.posSec, a: c.a, cond: 100, moral: 70, forma: 50, temp: c.temp, pres: c.pres, gk: c.pos === "GOL", idade: c.idade };
  });
  const melhor = (f) => tit.map((x) => x.carta).sort((a, b) => f(b) - f(a))[0]?.id;
  const sigla = nome.trim().split(/\s+/).map((p) => p[0] ?? "").join("").toUpperCase().slice(0, 3) || (lado === 0 ? "ANF" : "CON");
  return {
    id: `x1-draft-${lado}`,
    nome: `Time de ${nome}`.slice(0, 30),
    sigla,
    cores: CORES_DRAFT[lado],
    tatica: taticaPadrao(formacao, mentalidade),
    escalacao: {
      titulares: tit.map((x) => x.carta.id),
      reservas: res.map((x) => x.carta.id),
      capitao: melhor((c) => c.ovr + c.idade / 4),
      penalti: melhor((c) => c.pos === "GOL" ? 0 : c.ovr)
    },
    jogadores,
    ia: false,
    entrosamento: 0.95
  };
}

// packages/engine/src/match/x1.ts
function inputX1(casa, fora, seed) {
  return { casa, fora, ctx: { seed: `x1:${seed}`, neutro: true, decisivo: true, prorrogacao: false, mando: 0, classico: false, maxSubs: 5, eventos: true } };
}

// packages/engine/src/match/leilao.ts
var ORCAMENTO_LEILAO = 100;
var PRAZO_LANCE_MS = 1e4;
var EXTENSAO_LANCE_MS = 3e3;
function prazoAposLance(prazo, agora) {
  const resta = Math.max(0, prazo - agora);
  if (resta > EXTENSAO_LANCE_MS) return prazo;
  return agora + resta + EXTENSAO_LANCE_MS;
}
var MIN_TECNICOS_LEILAO = 2;
var MAX_TECNICOS_LEILAO = 16;
var COTAS_LEILAO = { GOL: 1, DEF: 4, MEI: 3, ATA: 3 };
var FORMACAO_LEILAO = "4-3-3";
function cotasFormacao(f) {
  const c = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
  for (const s of FORMACOES[f] ?? FORMACOES[FORMACAO_LEILAO]) c[setorDe(s.pos)]++;
  return c;
}
var VAGAS_LEILAO = 11;
function setorDe(pos) {
  if (pos === "GOL") return "GOL";
  if (pos === "ZAG" || pos === "LD" || pos === "LE") return "DEF";
  if (pos === "VOL" || pos === "MC" || pos === "MEI") return "MEI";
  return "ATA";
}
function embaralhar(l, rng) {
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}
var SETORES = Object.keys(COTAS_LEILAO);
function ofertaSetor(tecnicos, s) {
  return Math.ceil(tecnicos * COTAS_LEILAO[s] * 2.5) + 4;
}
var COTAS_MAX = { GOL: 1, DEF: 5, MEI: 4, ATA: 4 };
function sobrasSetor(tecnicos, s) {
  return tecnicos * COTAS_MAX[s] + 4;
}
var VOLTAS_MAX = 4;
var LeilaoElencos = class _LeilaoElencos {
  estado;
  porId = /* @__PURE__ */ new Map();
  /** quem ainda vai a leilão em cada setor (embaralhado): os lotes saem daqui, só dos setores que alguém ainda precisa */
  fila = { GOL: [], DEF: [], MEI: [], ATA: [] };
  /** não leiloados, do melhor para o pior: as sobras saem do fim */
  resto = { GOL: [], DEF: [], MEI: [], ATA: [] };
  cortes;
  ovrMin;
  ovrMax;
  seed;
  lotesMax;
  constructor(pool, modo, participantes, seed) {
    if (participantes.length < MIN_TECNICOS_LEILAO || participantes.length > MAX_TECNICOS_LEILAO) throw new Error(`O leil\xE3o aceita de ${MIN_TECNICOS_LEILAO} a ${MAX_TECNICOS_LEILAO} t\xE9cnicos.`);
    const ordenado = [...pool].sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1));
    const n = ordenado.length;
    const ovrEm = (f) => ordenado[Math.min(n - 1, Math.floor(n * f))]?.ovr ?? 0;
    this.cortes = [ovrEm(0.03), ovrEm(0.15), ovrEm(0.45)];
    const t = participantes.length;
    const rng = rngFor("leilao", seed);
    for (const s of SETORES) {
      const doSetor = ordenado.filter((c) => setorDe(c.pos) === s);
      const qtd = Math.min(doSetor.length, ofertaSetor(t, s));
      this.fila[s] = embaralhar(doSetor.slice(0, qtd), rng);
      this.resto[s] = doSetor.slice(qtd).slice(-sobrasSetor(t, s));
    }
    this.porId = new Map(SETORES.flatMap((s) => [...this.fila[s], ...this.resto[s]]).map((c) => [c.id, c]));
    const oferta = SETORES.flatMap((s) => this.fila[s]);
    this.ovrMin = Math.min(...oferta.map((c) => c.ovr));
    this.ovrMax = Math.max(...oferta.map((c) => c.ovr));
    this.seed = seed;
    this.lotesMax = t * VAGAS_LEILAO * VOLTAS_MAX + 20;
    this.estado = {
      modo,
      fim: false,
      n: 0,
      vagasRestam: t * VAGAS_LEILAO,
      vagasTotal: t * VAGAS_LEILAO,
      lote: null,
      tecnicos: participantes.map((p) => ({ id: p.id, nome: p.nome, bot: p.bot, saldo: ORCAMENTO_LEILAO, elenco: [] })),
      historico: []
    };
    this.proximo();
  }
  /** Tudo o que o leilão precisa para continuar depois (o servidor guarda isto entre uma chamada e outra). */
  exportar() {
    const ids = (l) => l.map((c) => c.id);
    const por = (m) => ({ GOL: ids(m.GOL), DEF: ids(m.DEF), MEI: ids(m.MEI), ATA: ids(m.ATA) });
    return { estado: this.estado, cartas: [...this.porId.values()], fila: por(this.fila), resto: por(this.resto), cortes: this.cortes, ovrMin: this.ovrMin, ovrMax: this.ovrMax, seed: this.seed, lotesMax: this.lotesMax };
  }
  static importar(d) {
    const l = Object.create(_LeilaoElencos.prototype);
    const porId = new Map(d.cartas.map((c) => [c.id, c]));
    const cartas = (ids) => ids.map((id) => porId.get(id)).filter((c) => !!c);
    const por = (m) => ({ GOL: cartas(m.GOL), DEF: cartas(m.DEF), MEI: cartas(m.MEI), ATA: cartas(m.ATA) });
    Object.assign(l, { estado: d.estado, porId, fila: por(d.fila), resto: por(d.resto), cortes: d.cortes, ovrMin: d.ovrMin, ovrMax: d.ovrMax, seed: d.seed, lotesMax: d.lotesMax });
    return l;
  }
  leve(c) {
    return { id: c.id, nome: c.nome, pos: c.pos, ovr: c.ovr, nac: c.nac, clube: c.clube, idade: c.idade, asset: c.asset, raridade: raridade(c.ovr, this.cortes) };
  }
  tecnico(id) {
    return this.estado.tecnicos.find((t) => t.id === id);
  }
  /** Vagas abertas do técnico em cada setor. */
  vagas(t) {
    const v = cotasFormacao(t.formacao ?? FORMACAO_LEILAO);
    for (const c of t.elenco) v[setorDe(c.carta.pos)]--;
    return v;
  }
  /**
   * A formação cabe no que o técnico já tem? Conta quem ele comprou e o jogador que está levando agora
   * (se o martelo bater, precisa de vaga para ele).
   */
  cabeFormacao(t, f) {
    if (!FORMACOES[f]) return false;
    const c = cotasFormacao(f);
    const ja = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
    for (const x of t.elenco) ja[setorDe(x.carta.pos)]++;
    const l = this.estado.lote;
    if (l && l.lider === t.id) ja[setorDe(l.carta.pos)]++;
    return SETORES.every((s) => ja[s] <= c[s]);
  }
  /** Troca a formação do técnico (as vagas de cada setor mudam). False se não couber no que ele já tem. */
  mudarFormacao(id, f) {
    const t = this.tecnico(id);
    if (!t || this.estado.fim || !this.cabeFormacao(t, f)) return false;
    t.formacao = f;
    return true;
  }
  /** Este técnico ainda pode cobrir o lance atual? */
  podeCobrir(t) {
    const l = this.estado.lote;
    return !!l && t.id !== l.lider && t.saldo > l.lance && this.vagas(t)[setorDe(l.carta.pos)] > 0;
  }
  /** Quantos jogadores ainda faltam em cada setor, contando só os técnicos que ainda têm dinheiro para comprar. */
  demanda() {
    const d = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
    for (const t of this.estado.tecnicos) {
      if (t.saldo < 1) continue;
      const v = this.vagas(t);
      for (const s of SETORES) d[s] += Math.max(0, v[s]);
    }
    return d;
  }
  registrar(ev) {
    this.estado.historico = [ev, ...this.estado.historico].slice(0, 8);
  }
  /**
   * Próximo jogador: só de um setor que alguém ainda precisa (e na proporção do que falta em cada um), então
   * nunca aparece quem ninguém pode levar. Se só o meu time ainda precisa de goleiro, só vêm goleiros.
   */
  proximo() {
    const e = this.estado;
    e.lote = null;
    e.vagasRestam = e.tecnicos.reduce((s, t) => s + VAGAS_LEILAO - t.elenco.length, 0);
    while (e.n < this.lotesMax) {
      const d = this.demanda();
      const aptos = SETORES.filter((s) => d[s] > 0 && (this.fila[s].length > 0 || this.resto[s].length > 0));
      if (!aptos.length) break;
      const rng = rngFor("lote", this.seed, e.n);
      let r = rng.next() * aptos.reduce((s, x) => s + d[x], 0);
      let setor = aptos[aptos.length - 1];
      for (const s of aptos) {
        r -= d[s];
        if (r < 0) {
          setor = s;
          break;
        }
      }
      const c = this.fila[setor].shift() ?? this.resto[setor].shift();
      e.n++;
      e.lote = { carta: this.leve(c), lance: 0, lider: null, passaram: [] };
      return;
    }
    this.encerrar();
  }
  /** Quem ficou sem dinheiro (ou sem jogador para a vaga): de graça, os piores jogadores do banco. */
  encerrar() {
    const e = this.estado;
    for (const t of e.tecnicos) {
      const v = this.vagas(t);
      for (const s of SETORES)
        for (let i = 0; i < v[s]; i++) {
          const c = this.resto[s].pop() ?? this.fila[s].pop();
          if (c) t.elenco.push({ carta: this.leve(c), preco: 0 });
        }
    }
    e.vagasRestam = e.tecnicos.reduce((s, t) => s + VAGAS_LEILAO - t.elenco.length, 0);
    e.fim = true;
  }
  /** Lance de um técnico. Retorna false se não vale (valor baixo, sem dinheiro, sem vaga ou já é o líder). */
  lance(id, valor) {
    const l = this.estado.lote;
    const t = this.tecnico(id);
    if (!l || !t || !Number.isInteger(valor) || valor <= l.lance || valor > t.saldo || !this.podeCobrir(t)) return false;
    l.lance = valor;
    l.lider = id;
    l.passaram = l.passaram.filter((x) => x !== id);
    return true;
  }
  /** O técnico desiste deste jogador (se todos desistirem, o lote fecha antes do tempo). */
  passar(id) {
    const l = this.estado.lote;
    if (!l || !this.tecnico(id) || l.lider === id || l.passaram.includes(id)) return false;
    l.passaram.push(id);
    return true;
  }
  /** Ninguém mais pode ou quer cobrir: dá para fechar sem esperar o tempo. */
  decidido() {
    const l = this.estado.lote;
    if (!l) return false;
    return this.estado.tecnicos.every((t) => !this.podeCobrir(t) || l.passaram.includes(t.id));
  }
  /** Bate o martelo: quem liderava paga e leva; abre o próximo jogador. */
  fecharLote() {
    const l = this.estado.lote;
    if (!l) return;
    const t = l.lider ? this.tecnico(l.lider) : void 0;
    if (t) {
      t.saldo -= l.lance;
      t.elenco.push({ carta: l.carta, preco: l.lance });
    } else {
      const c = this.porId.get(l.carta.id);
      this.fila[setorDe(c.pos)].push(c);
    }
    this.registrar({ carta: l.carta, para: t?.id ?? null, preco: t ? l.lance : 0 });
    this.proximo();
  }
  /** O que o bot faz neste lote: um valor (lance) ou null (desiste). */
  decisaoBot(id, rng) {
    const l = this.estado.lote;
    const t = this.tecnico(id);
    if (!l || !t || !this.podeCobrir(t)) return null;
    const v = this.vagas(t);
    const abertas = SETORES.reduce((s, x) => s + v[x], 0);
    const q = this.ovrMax > this.ovrMin ? (l.carta.ovr - this.ovrMin) / (this.ovrMax - this.ovrMin) : 0.5;
    const fim = abertas <= 2 ? 1.6 : 1;
    const teto = Math.min(t.saldo, Math.round(t.saldo / abertas * (0.35 + 3.2 * q * q) * (0.8 + 0.4 * rng.next()) * fim));
    const proximo = l.lance + 1;
    if (proximo > teto) return null;
    return Math.min(teto, proximo + (rng.next() < 0.25 ? 1 + Math.floor(rng.next() * 3) : 0));
  }
  /** Cartas completas do elenco (com atributos) para montar o time. */
  cartasDe(id) {
    return (this.tecnico(id)?.elenco ?? []).map((c) => this.porId.get(c.carta.id));
  }
};
function escalarLeilao(elenco, formacao) {
  const slots = FORMACOES[formacao];
  const pares = [];
  elenco.forEach((c) => slots.forEach((s, v) => pares.push({ c, v, r: ovrNaPosicao(c, s.pos) * (s.pos === "GOL" || c.pos === "GOL" ? s.pos === c.pos ? 2 : 0.1 : 1) })));
  pares.sort((a, b) => b.r - a.r || (a.c.id < b.c.id ? -1 : 1) || a.v - b.v);
  const usados = /* @__PURE__ */ new Set();
  const vagas = /* @__PURE__ */ new Set();
  const out = [];
  for (const p of pares) {
    if (usados.has(p.c.id) || vagas.has(p.v)) continue;
    usados.add(p.c.id);
    vagas.add(p.v);
    out.push({ carta: p.c, vaga: p.v });
  }
  for (const c of elenco) if (!usados.has(c.id)) out.push({ carta: c, vaga: -1 });
  return out;
}
var CORES_LEILAO = [
  ["#7c3aed", "#ffffff"],
  ["#a3e635", "#0b0614"],
  ["#ef4444", "#ffffff"],
  ["#0ea5e9", "#ffffff"],
  ["#f59e0b", "#0b0614"],
  ["#ec4899", "#ffffff"],
  ["#14b8a6", "#0b0614"],
  ["#f8fafc", "#0b0614"],
  ["#1d4ed8", "#ffffff"],
  ["#15803d", "#ffffff"],
  ["#b91c1c", "#fde047"],
  ["#0f172a", "#ffffff"],
  ["#c084fc", "#0b0614"],
  ["#fb923c", "#0b0614"],
  ["#84cc16", "#ffffff"],
  ["#64748b", "#ffffff"]
];
function fichaLeilao(i, nome, formacao, mentalidade, escolhas, ia) {
  const f = fichaDraft(0, nome, formacao, mentalidade, escolhas);
  f.id = `leilao-${i}`;
  f.cores = CORES_LEILAO[i % CORES_LEILAO.length];
  f.ia = ia;
  return f;
}
function pontosCorridos(n) {
  const lista = Array.from({ length: n }, (_, i) => i);
  if (n % 2) lista.push(null);
  const m = lista.length;
  const rodadas = [];
  for (let r = 0; r < m - 1; r++) {
    const jogos = [];
    for (let i = 0; i < m / 2; i++) {
      const a = lista[i];
      const b = lista[m - 1 - i];
      if (a === null || b === null) continue;
      const [casa, fora] = r % 2 ? [b, a] : [a, b];
      jogos.push({ id: `p${r}-${i}`, casa, fora });
    }
    rodadas.push({ nome: `Rodada ${r + 1}`, decisiva: false, jogos });
    lista.splice(1, 0, lista.pop());
  }
  return rodadas;
}
function nomeFase(vivos) {
  return vivos <= 2 ? "Final" : vivos <= 4 ? "Semifinal" : vivos <= 8 ? "Quartas de final" : vivos <= 16 ? "Oitavas de final" : "Fase preliminar";
}
function faseMata(e) {
  const v = e.vivos;
  let pot = 1;
  while (pot * 2 <= v.length) pot *= 2;
  const extras = v.length - pot;
  const jogam = extras ? v.slice(v.length - 2 * extras) : v;
  const jogos = [];
  for (let i = 0; i < jogam.length / 2; i++) jogos.push({ id: `m${e.rodadas.length}-${i}`, casa: jogam[i], fora: jogam[jogam.length - 1 - i] });
  e.rodadas.push({ nome: nomeFase(extras ? v.length * 2 : v.length), decisiva: true, jogos });
}
function iniciarCamp(n, formato, seed) {
  const e = { formato, n, rodadas: [], atual: 0, vivos: null, campeao: null, vice: null };
  if (formato === "mata") {
    e.vivos = embaralhar(Array.from({ length: n }, (_, i) => i), rngFor("camp", seed));
    faseMata(e);
  } else e.rodadas = pontosCorridos(n);
  return e;
}
function tabelaCamp(e) {
  const t = Array.from({ length: e.n }, (_, i) => ({ time: i, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0 }));
  for (const r of e.rodadas) {
    if (r.decisiva) continue;
    for (const j of r.jogos) {
      if (!j.res) continue;
      const a = t[j.casa];
      const b = t[j.fora];
      a.j++;
      b.j++;
      a.gp += j.res.gc;
      a.gc += j.res.gf;
      b.gp += j.res.gf;
      b.gc += j.res.gc;
      if (j.res.gc > j.res.gf) {
        a.v++;
        a.pts += 3;
        b.d++;
      } else if (j.res.gc < j.res.gf) {
        b.v++;
        b.pts += 3;
        a.d++;
      } else {
        a.e++;
        b.e++;
        a.pts++;
        b.pts++;
      }
    }
  }
  return t.sort((a, b) => b.pts - a.pts || b.v - a.v || b.gp - b.gc - (a.gp - a.gc) || b.gp - a.gp || a.time - b.time);
}
function vencedorJogo(j) {
  if (!j.res) return null;
  const { gc, gf, pc, pf } = j.res;
  if (gc !== gf) return gc > gf ? j.casa : j.fora;
  if (pc !== void 0 && pf !== void 0 && pc !== pf) return pc > pf ? j.casa : j.fora;
  return null;
}
function registrarJogo(e, id, res) {
  const j = e.rodadas[e.atual]?.jogos.find((x) => x.id === id);
  if (!j || j.res) return false;
  j.res = res;
  return true;
}
function rodadaFechada(e) {
  return !!e.rodadas[e.atual]?.jogos.every((j) => j.res);
}
function avancarCamp(e) {
  const r = e.rodadas[e.atual];
  if (!r || !rodadaFechada(e) || e.campeao !== null) return;
  if (r.decisiva) {
    const perdedores = new Set(r.jogos.map((j) => vencedorJogo(j) === j.casa ? j.fora : j.casa));
    const vivos = e.vivos.filter((t) => !perdedores.has(t));
    e.vivos = vivos;
    if (vivos.length === 1) {
      e.campeao = vivos[0];
      const f = r.jogos[r.jogos.length - 1];
      e.vice = vencedorJogo(f) === f.casa ? f.fora : f.casa;
      return;
    }
    faseMata(e);
  } else if (e.atual + 1 >= e.rodadas.length) {
    const t = tabelaCamp(e);
    if (e.formato === "pontos") {
      e.campeao = t[0].time;
      e.vice = t[1]?.time ?? null;
      return;
    }
    e.vivos = t.slice(0, e.n >= 4 ? 4 : 2).map((x) => x.time);
    faseMata(e);
  }
  e.atual++;
}
function inputCamp(casa, fora, seed, decisiva) {
  const b = inputX1(casa, fora, seed);
  return { ...b, ctx: { ...b.ctx, decisivo: decisiva } };
}

// packages/engine/src/match/leilaoSala.ts
var PRAZO_AJUSTE_SALA_MS = 6e4;
var PRAZO_PRE_RODADA_MS = 2e4;
var AUSENTE_MS = 2e4;
var RENOVA_VISTO_MS = 5e3;
var PAUSA_MARTELO_MS = 900;
var ESPERA_INICIO_JOGOS_MS = 4e3;
var DURACAO_JOGOS_MS = 18e4;
var BOTS = ["Professor Bot", "Mister Rob\xF4", "Seu Algoritmo", "Bot da V\xE1rzea", "Dona Planilha", "Tio do Excel", "Prancheta 3000", "Capit\xE3o Circuito", "Z\xE9 do Chip", "Vov\xF3 Cibern\xE9tica", "Doutor Dados", "Bot Retranqueiro", "Sargento Sil\xEDcio", "Mestre Wi-Fi", "Tia da Torcida", "Roboz\xE3o"];
function resumoSala(s, agora) {
  if (!s.cfg.publica || s.fase !== "sala" || !online(s, s.dono, agora)) return null;
  const dono = s.participantes.find((p) => p.id === s.dono);
  return { codigo: s.codigo, dono: dono?.nome ?? "T\xE9cnico", jogadores: humanos(s).filter((p) => online(s, p.id, agora)).length, maximo: MAX_TECNICOS_LEILAO, modo: s.cfg.modo, formato: s.cfg.formato, bots: s.bots };
}
function novaSala(codigo, dono, agora, seed, publica = false) {
  return {
    codigo,
    fase: "sala",
    dono: dono.id,
    cfg: { modo: "brasileirao", formato: "mata", publica },
    bots: 0,
    participantes: [{ id: dono.id, nome: limparNome(dono.nome), bot: false, token: dono.token }],
    visto: { [dono.id]: agora },
    seed,
    prazo: 0,
    proxBot: 0,
    decididoEm: null
  };
}
function limparNome(n) {
  return String(n ?? "").trim().slice(0, 30) || "T\xE9cnico";
}
var humanos = (s) => s.participantes.filter((p) => !p.bot);
var online = (s, id, agora) => agora - (s.visto[id] ?? 0) < AUSENTE_MS;
function autenticar(s, id, token) {
  const p = s.participantes.find((x) => x.id === id && !x.bot);
  return !!p && !!token && p.token === token;
}
function aplicarAcao(s, id, token, a, agora) {
  if (a.t === "entrar") {
    const ja = s.participantes.find((p) => p.id === id && !p.bot);
    if (ja) {
      if (ja.token !== token) return "Este aparelho j\xE1 est\xE1 na sala com outro acesso.";
      s.visto[id] = agora;
      return null;
    }
    if (s.fase !== "sala") return "Este leil\xE3o j\xE1 come\xE7ou.";
    if (humanos(s).length >= MAX_TECNICOS_LEILAO) return "A sala est\xE1 cheia.";
    if (!token) return "Acesso inv\xE1lido.";
    s.participantes.push({ id, nome: limparNome(a.nome), bot: false, token });
    s.bots = Math.min(s.bots, MAX_TECNICOS_LEILAO - humanos(s).length);
    s.visto[id] = agora;
    return null;
  }
  if (!autenticar(s, id, token)) return "Voc\xEA n\xE3o est\xE1 nesta sala.";
  if (agora - (s.visto[id] ?? 0) > RENOVA_VISTO_MS) s.visto[id] = agora;
  switch (a.t) {
    case "sinal":
      return null;
    case "config": {
      if (id !== s.dono) return "S\xF3 o dono da sala muda a configura\xE7\xE3o.";
      if (s.fase !== "sala") return "O leil\xE3o j\xE1 come\xE7ou.";
      if (a.cfg.modo !== "brasileirao" && a.cfg.modo !== "mundo") return "Modo inv\xE1lido.";
      if (!["mata", "pontos", "ambos"].includes(a.cfg.formato)) return "Formato inv\xE1lido.";
      s.cfg = { modo: a.cfg.modo, formato: a.cfg.formato, publica: typeof a.cfg.publica === "boolean" ? a.cfg.publica : !!s.cfg.publica };
      s.bots = Math.max(0, Math.min(Math.floor(a.bots) || 0, MAX_TECNICOS_LEILAO - humanos(s).length));
      return null;
    }
    case "comecar": {
      if (id !== s.dono) return "S\xF3 o dono da sala come\xE7a o leil\xE3o.";
      if (s.fase !== "sala") return null;
      s.participantes = s.participantes.filter((p) => p.id === s.dono || online(s, p.id, agora));
      const total = humanos(s).length + s.bots;
      if (total < 2) return "Precisa de pelo menos 2 t\xE9cnicos.";
      if (!Array.isArray(a.pool) || a.pool.length < 40) return "Banco de jogadores inv\xE1lido.";
      for (let i = 0; i < Math.min(s.bots, MAX_TECNICOS_LEILAO - humanos(s).length); i++) s.participantes.push({ id: `bot-${i}`, nome: BOTS[i % BOTS.length], bot: true });
      const l = new LeilaoElencos(a.pool, s.cfg.modo, s.participantes.map((p) => ({ id: p.id, nome: p.nome, bot: p.bot })), s.seed);
      s.leilao = l.exportar();
      s.fase = "leilao";
      reiniciarLote(s, agora);
      return null;
    }
    case "lance": {
      if (s.fase !== "leilao" || !s.leilao) return null;
      const l = LeilaoElencos.importar(s.leilao);
      if (a.n !== l.estado.n) return null;
      if (!l.lance(id, a.valor)) return null;
      s.leilao = l.exportar();
      s.prazo = prazoAposLance(s.prazo, agora);
      s.decididoEm = null;
      s.proxBot = Math.max(s.proxBot, agora + 700 + rngFor(s.seed, "ritmo", agora).next() * 900);
      return null;
    }
    case "formacao": {
      if (s.fase !== "leilao" || !s.leilao) return null;
      if (typeof a.f !== "string" || !FORMACOES[a.f]) return "Forma\xE7\xE3o inv\xE1lida.";
      const l = LeilaoElencos.importar(s.leilao);
      if (!l.mudarFormacao(id, a.f)) return "Essa forma\xE7\xE3o n\xE3o cabe nos jogadores que voc\xEA j\xE1 tem.";
      s.leilao = l.exportar();
      return null;
    }
    case "passo": {
      if (s.fase !== "leilao" || !s.leilao) return null;
      const l = LeilaoElencos.importar(s.leilao);
      if (a.n === l.estado.n && l.passar(id)) s.leilao = l.exportar();
      return null;
    }
    case "ajuste": {
      const t = s.times?.find((x) => x.id === id);
      const rodada = s.fase === "ajuste" ? -1 : s.fase === "pre" ? s.camp.atual : null;
      if (!t || rodada === null || a.rodada !== rodada) return null;
      const aj = a.ajuste;
      if (!aj || !FORMACOES[aj.formacao] || ![1, 2, 3, 4, 5].includes(aj.mentalidade)) return "T\xE1tica inv\xE1lida.";
      if (!aplicarAjuste(t.escolhas, aj.titulares, aj.reservas ?? [])) return "Escala\xE7\xE3o inv\xE1lida.";
      t.ajuste = { titulares: aj.titulares, reservas: aj.reservas ?? [], formacao: aj.formacao, mentalidade: aj.mentalidade, pronto: !!aj.pronto };
      return null;
    }
    case "resultados": {
      if (s.fase !== "jogo" || !s.camp || a.rodada !== s.camp.atual) return null;
      const r = s.camp.rodadas[s.camp.atual];
      s.resultados ??= {};
      for (const j of r.jogos) {
        const res = a.res?.[j.id];
        if (!s.resultados[j.id] && res && Number.isInteger(res.gc) && Number.isInteger(res.gf)) s.resultados[j.id] = res;
      }
      return null;
    }
    case "assisti": {
      if (s.fase === "jogo" && s.camp && a.rodada === s.camp.atual && !s.assistiram.includes(id)) s.assistiram.push(id);
      return null;
    }
  }
}
function reiniciarLote(s, agora) {
  s.prazo = agora + PRAZO_LANCE_MS;
  s.proxBot = agora + 700 + rngFor(s.seed, "ritmo", agora).next() * 900;
  s.decididoEm = null;
}
function avancarTempo(s, agora) {
  for (let voltas = 0; voltas < 5; voltas++) {
    const antes = s.fase;
    if (s.fase === "leilao") tempoLeilao(s, agora);
    else if (s.fase === "ajuste") {
      if (agora >= s.prazo || todosProntos(s, agora)) {
        s.camp = iniciarCamp(s.participantes.length, s.cfg.formato, s.seed);
        abrirPre(s, agora);
      }
    } else if (s.fase === "pre") {
      if (agora >= s.prazo || todosProntos(s, agora)) comecarRodada(s, agora);
    } else if (s.fase === "jogo") tempoJogo(s, agora);
    if (s.fase === antes) return;
  }
}
function tempoLeilao(s, agora) {
  const l = LeilaoElencos.importar(s.leilao);
  if (l.estado.fim) return abrirAjuste(s, l, agora);
  const lote = l.estado.lote;
  for (const t of l.estado.tecnicos) if (!t.bot && !online(s, t.id, agora) && l.podeCobrir(t) && !lote.passaram.includes(t.id)) l.passar(t.id);
  if (agora >= s.prazo) {
    l.fecharLote();
    reiniciarLote(s, agora);
    s.leilao = l.exportar();
    if (l.estado.fim) abrirAjuste(s, l, agora);
    return;
  }
  const botsNoLote = l.estado.tecnicos.some((t) => t.bot && l.podeCobrir(t) && !lote.passaram.includes(t.id));
  if (botsNoLote && agora >= s.proxBot) {
    const rng = rngFor(s.seed, "bots", l.estado.n, agora);
    const querem = [];
    for (const t of l.estado.tecnicos) {
      if (!t.bot || !l.podeCobrir(t) || lote.passaram.includes(t.id)) continue;
      const v = l.decisaoBot(t.id, rng);
      if (v === null) l.passar(t.id);
      else querem.push({ id: t.id, valor: v });
    }
    s.proxBot = agora + 600 + rng.next() * 900;
    if (querem.length) {
      const b = querem[Math.floor(rng.next() * querem.length)];
      if (l.lance(b.id, b.valor)) {
        s.prazo = prazoAposLance(s.prazo, agora);
        s.decididoEm = null;
      }
    }
  }
  let martelo = agora >= s.prazo;
  if (!martelo && l.decidido()) {
    if (s.decididoEm === null) s.decididoEm = agora;
    else if (agora - s.decididoEm >= PAUSA_MARTELO_MS) martelo = true;
  } else if (!l.decidido()) s.decididoEm = null;
  if (martelo) {
    l.fecharLote();
    reiniciarLote(s, agora);
  }
  s.leilao = l.exportar();
  if (l.estado.fim) abrirAjuste(s, l, agora);
}
function abrirAjuste(s, l, agora) {
  s.times = s.participantes.map((p) => {
    const formacao = l.tecnico(p.id)?.formacao ?? "4-3-3";
    const escolhas = escalarLeilao(l.cartasDe(p.id), formacao);
    const tit = escolhas.filter((x) => x.vaga >= 0).sort((a, b) => a.vaga - b.vaga).map((x) => x.carta.id);
    return { id: p.id, escolhas, ajuste: { titulares: tit, reservas: escolhas.filter((x) => x.vaga < 0).map((x) => x.carta.id), formacao, mentalidade: 3, pronto: p.bot } };
  });
  s.fase = "ajuste";
  s.prazo = agora + PRAZO_AJUSTE_SALA_MS;
}
function todosProntos(s, agora) {
  return (s.times ?? []).every((t) => {
    const p = s.participantes.find((x) => x.id === t.id);
    return p.bot || !online(s, p.id, agora) || t.ajuste.pronto;
  });
}
function abrirPre(s, agora) {
  s.fase = "pre";
  s.prazo = agora + PRAZO_PRE_RODADA_MS;
  for (const t of s.times) if (!s.participantes.find((p) => p.id === t.id).bot) t.ajuste = { ...t.ajuste, pronto: false };
}
function comecarRodada(s, agora) {
  s.fase = "jogo";
  s.resultados = {};
  s.assistiram = [];
  s.inicioJogos = agora + ESPERA_INICIO_JOGOS_MS;
  s.prazo = s.inicioJogos + DURACAO_JOGOS_MS;
}
function tempoJogo(s, agora) {
  const camp = s.camp;
  const r = camp.rodadas[camp.atual];
  const completos = r.jogos.every((j) => s.resultados?.[j.id]);
  if (!completos) return;
  const assistiram = humanos(s).every((p) => !online(s, p.id, agora) || s.assistiram.includes(p.id));
  if (agora < s.prazo && !assistiram) return;
  for (const j of r.jogos) registrarJogo(camp, j.id, s.resultados[j.id]);
  s.resultados = void 0;
  s.assistiram = void 0;
  s.inicioJogos = void 0;
  avancarCamp(camp);
  if (camp.campeao !== null) s.fase = "fim";
  else abrirPre(s, agora);
}
function inputsDaRodada(s) {
  if (!s.camp || !s.times || s.fase !== "jogo" && s.fase !== "pre") return [];
  const r = s.camp.rodadas[s.camp.atual];
  const ficha = (i) => {
    const t = s.times[i];
    const esc = aplicarAjuste(t.escolhas, t.ajuste.titulares, t.ajuste.reservas) ?? t.escolhas;
    return fichaLeilao(i, s.participantes[i].nome, t.ajuste.formacao, t.ajuste.mentalidade, esc, true);
  };
  return r.jogos.map((j) => ({ jogo: j.id, input: JSON.parse(JSON.stringify(inputCamp(ficha(j.casa), ficha(j.fora), `${s.seed}:${j.id}`, r.decisiva))) }));
}
function recortarPool(pool, tecnicos) {
  const ordenado = [...pool].sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1));
  const out = [];
  for (const s of ["GOL", "DEF", "MEI", "ATA"]) {
    const doSetor = ordenado.filter((c) => setorDe(c.pos) === s);
    const lotes = ofertaSetor(tecnicos, s);
    out.push(...doSetor.slice(0, lotes), ...doSetor.slice(lotes).slice(-sobrasSetor(tecnicos, s)));
  }
  const n = ordenado.length;
  for (const f of [0.03, 0.15, 0.45]) {
    const c = ordenado[Math.min(n - 1, Math.floor(n * f))];
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}
function publico(s, agora) {
  const camp = s.camp ? JSON.parse(JSON.stringify(s.camp)) : void 0;
  return {
    codigo: s.codigo,
    fase: s.fase,
    dono: s.dono,
    cfg: s.cfg,
    bots: s.bots,
    participantes: s.participantes.map((p) => ({ id: p.id, nome: p.nome, bot: p.bot, online: p.bot || online(s, p.id, agora) })),
    agora,
    prazo: s.prazo,
    ...s.leilao ? { leilao: s.leilao.estado } : {},
    ...camp ? { camp, nomes: s.participantes.map((p) => p.nome) } : {},
    ...s.times ? { prontos: s.times.filter((t) => t.ajuste.pronto).map((t) => t.id) } : {},
    ...s.inicioJogos ? { inicioJogos: s.inicioJogos } : {},
    ...s.fase === "jogo" && s.camp ? { faltamResultados: !s.camp.rodadas[s.camp.atual].jogos.every((j) => s.resultados?.[j.id]) } : {}
  };
}
function privado(s, id) {
  const t = s.times?.find((x) => x.id === id);
  return t ? { escolhas: t.escolhas, ajuste: t.ajuste } : {};
}
export {
  AUSENTE_MS,
  DURACAO_JOGOS_MS,
  ESPERA_INICIO_JOGOS_MS,
  PRAZO_AJUSTE_SALA_MS,
  PRAZO_PRE_RODADA_MS,
  aplicarAcao,
  autenticar,
  avancarTempo,
  inputsDaRodada,
  novaSala,
  privado,
  publico,
  recortarPool,
  resumoSala
};
