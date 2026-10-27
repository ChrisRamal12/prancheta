import {
  Rng,
  calcValor,
  categoriaPorIdade,
  clamp,
  estimarReceitaAnual,
  gerarAtributos,
  gerarJogador,
  gerarPersonalidade,
  multaPadrao,
  parseISO,
  posicoesSecundarias,
  salarioJusto,
  taticaPadrao,
  ymd,
  ageAt,
  type Club,
  type EstadualDef,
  type Nation,
  type Participantes,
  type Player,
  type Pos,
  type WorldInput,
} from '@prancheta/engine';
import type { ClubeSeed, EstadualSeed, JogadorSeed, LigaSeed, MetaSeed, ParticipantesSeed, RivalidadeSeed, SelecaoSeed } from './schema';

export interface Seeds {
  clubes: ClubeSeed[];
  jogadores: JogadorSeed[];
  selecoes: SelecaoSeed[];
  estaduais: EstadualSeed[];
  rivalidades: RivalidadeSeed[];
  /** ligas estrangeiras jogáveis (opcional) */
  ligas?: LigaSeed[];
  participantes: ParticipantesSeed;
  meta: MetaSeed;
}

/** Correções manuais (exportadas pelo editor de elencos). */
export interface Overrides {
  jogadores?: Record<string, Partial<Pick<Player, 'nome' | 'apelido' | 'pos' | 'pot' | 'nac' | 'clube'>> & { a?: number[]; ovr?: number }>;
  clubes?: Record<string, Partial<Pick<Club, 'nome' | 'curto' | 'sigla' | 'rep' | 'torcida'>> & { cores?: [string, string]; estadio?: { nome: string; cap: number } }>;
  novosJogadores?: JogadorSeed[];
}

const POS_ELENCO: Pos[] = ['GOL', 'GOL', 'GOL', 'ZAG', 'ZAG', 'ZAG', 'ZAG', 'LD', 'LD', 'LE', 'LE', 'VOL', 'VOL', 'VOL', 'MC', 'MC', 'MC', 'MEI', 'MEI', 'PD', 'PD', 'PE', 'PE', 'ATA', 'ATA', 'ATA'];
const ALVO_POR_POS: Record<Pos, number> = { GOL: 3, ZAG: 4, LD: 2, LE: 2, VOL: 3, MC: 3, MEI: 2, PD: 2, PE: 2, ATA: 3 };

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function nivelClube(c: Club): number {
  return 38 + c.rep * 0.38;
}

const PREFIXOS = /^(Club Atlético|Club Atletico|Club Deportivo|Club Social y Deportivo|Club de Deportes|Club Sportivo|Club Deportes|Corporación Deportiva|Corporacion Deportiva|Asociación Atlética|Asociacion Atletica|Club|C\.D\.|C\.A\.|CD|CA|FC|AFC|SC|Sport Club|Futebol Clube|Fútbol Club)\s+/i;
const SUFIXOS = /\s+(Association Football Club|Football Club|Association|F\.C\.|FC|A\.F\.C\.|AFC|C\.F\.|CF|S\.C\.|SC|Fútbol Club)$/i;
const NOMES_FIXOS: Record<string, string> = { 'Club Atlético River Plate': 'River Plate', 'San Lorenzo de Almagro': 'San Lorenzo', 'Estudiantes de La Plata': 'Estudiantes', 'Independiente Rivadavia': 'Ind. Rivadavia' };

/** Nome curto legível para clubes estrangeiros (os rótulos da Wikidata costumam ser o nome oficial inteiro). */
export function nomeCurtoEstrangeiro(s: ClubeSeed): string {
  const titulo = s.wiki?.replace(/^\w+:/, '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
  // rótulos com 29+ caracteres vieram cortados no importador: usa só o título do artigo
  const cands = [s.curto.length >= 29 ? undefined : s.curto, titulo].filter((x): x is string => !!x);
  const limpar = (n: string) => {
    if (NOMES_FIXOS[n]) return NOMES_FIXOS[n];
    let x = n;
    for (let i = 0; i < 2; i++) x = x.replace(PREFIXOS, '').replace(SUFIXOS, '').trim();
    return x.length >= 3 ? x : n;
  };
  const limpos = cands.map(limpar).filter((x) => !x.endsWith(' de') && !/\s\w$/.test(x) && !/^de\s/.test(x));
  if (!limpos.length) return s.curto;
  return limpos.sort((a, b) => a.length - b.length)[0];
}

function montarClube(s: ClubeSeed): Club {
  const rep = s.rep;
  const nivelEst = (k: number) => clamp(Math.round(rep / 10 + k), 1, 10);
  const brasileiro = s.tipo === 'brasileiro';
  const rng = new Rng('fin:' + s.id);
  const caixa = brasileiro ? Math.round((rep * rep * rep * 60 + 300_000) * rng.range(0.6, 1.3)) : Math.round(rep * rep * rep * 120);
  const divida = brasileiro ? Math.round(rep * rep * rep * rep * 6 * rng.range(0.2, 1.4)) : 0;
  const cores: [string, string, string?] = [s.cores[0], s.cores[1] ?? (s.cores[0] === '#ffffff' ? '#111111' : '#ffffff'), s.cores[2]];
  return {
    id: s.id,
    nome: s.nome,
    curto: s.pais !== 'BRA' && (s.curto.length > 16 || /Association|Football Club|^Club /.test(s.curto)) ? nomeCurtoEstrangeiro(s) : s.curto,
    sigla: s.sigla,
    pais: s.pais,
    uf: s.uf,
    cidade: s.cidade,
    cores,
    estadio: { ...s.estadio },
    torcida: s.torcida,
    rep,
    divisao: s.divisao,
    mercado: s.tipo === 'mercado' || undefined,
    continental: s.tipo === 'continental' || undefined,
    fin: {
      caixa,
      divida,
      orcSalarial: 0,
      orcTransf: 0,
      socios: brasileiro ? Math.round(s.torcida * 1000 * 0.0022) : 0,
      precoSocio: rep >= 80 ? 45 : rep >= 60 ? 30 : 15,
      ingresso: s.divisao === 'A' ? (rep >= 80 ? 70 : 50) : s.divisao === 'B' ? 35 : s.divisao === 'C' ? 25 : 15,
      mes: { mes: '2026-01', rec: {}, desp: {} },
      hist: [],
    },
    est: { ct: nivelEst(0), medico: nivelEst(0), scout: nivelEst(-1), base: nivelEst(0), estadio: nivelEst(-1) },
    obras: [],
    saf: !!s.saf,
    organizada: { forca: clamp(Math.round(20 + Math.sqrt(s.torcida) * 0.6), 10, 90), humor: 55 },
    rivais: [],
    tecnico: '',
    tatica: taticaPadrao('4-3-3'),
    treino: 'equilibrado',
    diretoria: { confianca: 60, metas: [], paciencia: 6 + (hash(s.id) % 10) },
    inscritos: {},
    conquistas: [],
    asset: s.id,
    temBase: brasileiro && (rep >= 24 || s.divisao !== null),
    rankingCBF: rep,
    elenco: [],
    baseIds: [],
    shortlist: [],
    scoutInfo: {},
    olheiros: [],
    fundacao: s.fundacao,
  };
}

function montarJogador(s: JogadorSeed, clube: Club | undefined, coletado: number): Player {
  const rng = new Rng('jog:' + s.id);
  const a = gerarAtributos(rng, s.pos, s.ovr);
  const nasc = parseISO(s.nasc);
  const idade = ageAt(nasc, 0);
  const p: Player = {
    id: s.id,
    nome: s.nome,
    apelido: s.apelido,
    nasc,
    nac: s.nac,
    pos: s.pos,
    posSec: posicoesSecundarias(a, s.pos),
    pe: s.pe ?? (rng.chance(0.75) ? 'D' : 'E'),
    alt: s.alt,
    a,
    pot: s.pot,
    pers: gerarPersonalidade(rng),
    moral: 65,
    forma: 50,
    cond: 100,
    ritmo: 60,
    susp: {},
    cart: {},
    clube: clube ? clube.id : null,
    contrato: { salario: 0, fim: 0, multa: 0, est: true },
    valor: 0,
    temp: {},
    car: { j: 0, g: 0, a: 0, titulos: 0 },
    sel: { j: s.caps ?? 0, g: s.golsSelecao ?? 0 },
    hist: [],
    agente: `ag${hash(s.id) % 40}`,
    asset: s.id,
    wd: s.qid,
  };
  if (s.base && idade <= 20) p.base = categoriaPorIdade(idade) ?? 'S20';
  if (clube) {
    const anos = idade <= 22 ? 2 + (hash(s.id) % 4) : idade <= 29 ? 1 + (hash(s.id) % 4) : 1 + (hash(s.id) % 2);
    p.contrato = {
      salario: p.base ? (idade <= 16 ? 1_200 : idade <= 18 ? 2_500 : 4_500) : salarioJusto(p, 0, clube.rep),
      fim: ymd(2025 + anos, 12, 31),
      multa: 0,
      est: true,
    };
  } else {
    p.contrato = { salario: 0, fim: -30, multa: 0, est: true };
  }
  p.valor = calcValor(p, 0);
  p.contrato.multa = clube ? multaPadrao(p.valor, idade) : 0;
  void coletado;
  return p;
}

/** Converte os seeds em entrada do motor (determinístico pela seed). */
export function construirMundo(seeds: Seeds, opts: { seed: number; overrides?: Overrides } = { seed: 2026 }): WorldInput {
  const ov = opts.overrides ?? {};
  const clubs: Club[] = seeds.clubes.map((s) => {
    const c = montarClube(s);
    const o = ov.clubes?.[s.id];
    if (o) {
      if (o.nome) c.nome = o.nome;
      if (o.curto) c.curto = o.curto;
      if (o.sigla) c.sigla = o.sigla;
      if (o.rep) c.rep = o.rep;
      if (o.torcida) c.torcida = o.torcida;
      if (o.cores) c.cores = [o.cores[0], o.cores[1]];
      if (o.estadio) c.estadio = { ...o.estadio };
    }
    return c;
  });
  const porId = new Map(clubs.map((c) => [c.id, c]));
  for (const r of seeds.rivalidades) {
    const a = porId.get(r.a);
    const b = porId.get(r.b);
    if (a && b) {
      if (!a.rivais.includes(b.id)) a.rivais.push(b.id);
      if (!b.rivais.includes(a.id)) b.rivais.push(a.id);
    }
  }
  const coletado = parseISO(seeds.meta.coletadoEm);
  const players: Player[] = [];
  for (const s of [...seeds.jogadores, ...(ov.novosJogadores ?? [])]) {
    const clube = s.clube ? porId.get(s.clube) : undefined;
    const p = montarJogador(s, clube, coletado);
    const o = ov.jogadores?.[s.id];
    if (o) {
      if (o.nome) p.nome = o.nome;
      if (o.apelido) p.apelido = o.apelido;
      if (o.pos) p.pos = o.pos;
      if (o.nac) p.nac = o.nac;
      if (o.pot) p.pot = o.pot;
      if (o.a && o.a.length === p.a.length) p.a = [...o.a];
      else if (o.ovr) p.a = gerarAtributos(new Rng('jog:' + s.id), p.pos, o.ovr);
      if (o.clube !== undefined) p.clube = o.clube && porId.has(o.clube) ? o.clube : null;
      p.valor = calcValor(p, 0);
    }
    players.push(p);
  }
  // completar elencos (gerados) para clubes que disputam partidas
  const rng = new Rng(opts.seed);
  const porClube = new Map<string, Player[]>();
  for (const p of players) if (p.clube) (porClube.get(p.clube) ?? porClube.set(p.clube, []).get(p.clube)!).push(p);
  let seq = 1;
  const novoId = () => `pg-ini-${seq++}`;
  const emLiga = new Set((seeds.ligas ?? []).flatMap((l) => l.times));
  for (const c of clubs) {
    if (c.mercado) continue;
    const el = (porClube.get(c.id) ?? []).filter((p) => !p.base);
    const nivel = nivelClube(c);
    const conta: Record<string, number> = {};
    for (const p of el) conta[p.pos] = (conta[p.pos] ?? 0) + 1;
    const faltando: Pos[] = [];
    for (const [pos, n] of Object.entries(ALVO_POR_POS) as [Pos, number][]) for (let i = conta[pos] ?? 0; i < n; i++) faltando.push(pos);
    while (el.length + faltando.length < 24) faltando.push(POS_ELENCO[faltando.length % POS_ELENCO.length]);
    const nac = c.pais === 'INT' ? 'BRA' : c.pais;
    for (const pos of faltando) {
      const idade = rng.int(19, 33);
      const ovr = Math.round(clamp(rng.gauss(nivel - 4, 4), 28, 85));
      const p = gerarJogador(rng, { id: novoId(), nac, pos, ovr, idade, dia: 0, clube: c.id, repClube: c.rep, agente: `ag${rng.int(0, 39)}` });
      p.contrato.fim = ymd(2026 + rng.int(0, 2), 12, 31);
      players.push(p);
      el.push(p);
    }
    // base
    if (c.temBase) {
      const base = (porClube.get(c.id) ?? []).filter((p) => p.base);
      for (let i = base.length; i < 16; i++) {
        const idade = rng.int(15, 20);
        const pos = POS_ELENCO[rng.int(0, POS_ELENCO.length - 1)];
        const ovr = Math.round(clamp(rng.gauss(nivel - 24 + (idade - 15) * 3, 4), 18, 66));
        const p = gerarJogador(rng, { id: novoId(), nac: 'BRA', pos, ovr, idade, dia: 0, clube: c.id, repClube: c.rep, agente: `ag${rng.int(0, 39)}`, base: categoriaPorIdade(idade) ?? 'S20' });
        p.contrato.salario = idade <= 16 ? 1_200 : idade <= 18 ? 2_500 : 4_500;
        p.contrato.fim = ymd(2028, 12, 31);
        players.push(p);
      }
    }
  }
  // clubes estrangeiros de liga jogável: elenco completo (sorteio próprio, não altera os demais clubes)
  const rngLiga = new Rng(opts.seed + 7919);
  let seqLiga = 1;
  for (const c of clubs) {
    if (!c.mercado || !emLiga.has(c.id)) continue;
    const el = (porClube.get(c.id) ?? []).filter((p) => !p.base);
    const nivel = nivelClube(c);
    const conta: Record<string, number> = {};
    for (const p of el) conta[p.pos] = (conta[p.pos] ?? 0) + 1;
    const faltando: Pos[] = [];
    for (const [pos, n] of Object.entries(ALVO_POR_POS) as [Pos, number][]) for (let i = conta[pos] ?? 0; i < n; i++) faltando.push(pos);
    while (el.length + faltando.length < 22) faltando.push(POS_ELENCO[faltando.length % POS_ELENCO.length]);
    const nac = c.pais === 'INT' ? 'BRA' : c.pais;
    for (const pos of faltando) {
      const p = gerarJogador(rngLiga, { id: `pg-liga-${seqLiga++}`, nac, pos, ovr: Math.round(clamp(rngLiga.gauss(nivel - 4, 4), 28, 85)), idade: rngLiga.int(19, 33), dia: 0, clube: c.id, repClube: c.rep, agente: `ag${rngLiga.int(0, 39)}` });
      p.contrato.fim = ymd(2026 + rngLiga.int(0, 2), 12, 31);
      players.push(p);
      el.push(p);
    }
  }
  // seleções: garante ao menos 26 jogadores elegíveis por nacionalidade
  const porNac: Record<string, number> = {};
  for (const p of players) porNac[p.nac] = (porNac[p.nac] ?? 0) + 1;
  const nations: Nation[] = seeds.selecoes.map((s) => ({
    id: s.id,
    nome: s.nome,
    confed: s.confed,
    pontos: s.pontos,
    cores: s.cores,
    rep: 50,
    tecnico: '',
    tatica: taticaPadrao('4-3-3'),
    convocados: [],
    asset: s.id,
    confianca: 60,
    conquistas: [],
    posRanking: 0,
  }));
  for (const n of nations) {
    const falta = 30 - (porNac[n.id] ?? 0);
    const nivel = 44 + (n.pontos - 1200) / 22;
    const mercadoPais = clubs.filter((c) => c.mercado && c.pais === n.id);
    for (let i = 0; i < falta; i++) {
      const pos = POS_ELENCO[i % POS_ELENCO.length];
      const clube = mercadoPais.length ? mercadoPais[i % mercadoPais.length] : null;
      const p = gerarJogador(rng, { id: novoId(), nac: n.id, pos, ovr: Math.round(clamp(rng.gauss(nivel, 5), 35, 82)), idade: rng.int(20, 32), dia: 0, clube: clube?.id ?? null, repClube: clube?.rep ?? 45, agente: `ag${rng.int(0, 39)}` });
      if (!clube) p.contrato.fim = -30;
      players.push(p);
    }
  }
  // calibra folha salarial inicial para a receita de cada clube brasileiro
  const folhas = new Map<string, number>();
  for (const p of players) if (p.clube && !p.base) folhas.set(p.clube, (folhas.get(p.clube) ?? 0) + p.contrato.salario);
  for (const c of clubs) {
    if (c.pais !== 'BRA') continue;
    const alvo = (estimarReceitaAnual(c) / 12) * 0.62;
    const folha = folhas.get(c.id) ?? 0;
    if (folha <= 0) continue;
    const f = clamp(alvo / folha, 0.4, 2.5);
    for (const p of players) if (p.clube === c.id && !p.base) p.contrato.salario = Math.max(1_621, Math.round((p.contrato.salario * f) / 100) * 100);
  }
  const agentes = Array.from({ length: 40 }, (_, i) => ({ id: `ag${i}`, nome: `Agência ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? i - 25 : ''}`, ganancia: Math.round((0.7 + ((hash('ag' + i) % 80) / 100)) * 100) / 100 }));
  const estaduais: EstadualDef[] = seeds.estaduais.map((e) => ({ uf: e.uf, nome: e.nome, formato: e.formato, times: e.times.filter((t) => porId.has(t)), premio: e.premio, vagasCdb: e.vagasCdb, vagasD: e.vagasD }));
  const P = seeds.participantes;
  const ok = (l: string[]) => l.filter((t) => porId.has(t));
  const participantes: Participantes = {
    ano: 2026,
    serieA: ok(P.serieA),
    serieB: ok(P.serieB),
    serieC: ok(P.serieC),
    serieD: ok(P.serieD),
    cdb: { r1: ok(P.cdb.r1), r2: ok(P.cdb.r2), r3: ok(P.cdb.r3), r5: ok(P.cdb.r5) },
    lib: { e1: ok(P.lib.e1), e2: ok(P.lib.e2), grupos: ok(P.lib.grupos) },
    sul: { primeira: ok(P.sul.primeira), grupos: ok(P.sul.grupos) },
    ne: ok(P.ne),
    sulse: ok(P.sulse),
    norte: ok(P.norte),
    co: ok(P.co),
    copinha: ok(P.copinha),
    sub20: ok(P.sub20),
    supercopa: P.supercopa,
    recopa: P.recopa,
  };
  // Copinha: completa até 128 com clubes com base
  const comBase = clubs.filter((c) => c.temBase && !participantes.copinha.includes(c.id)).sort((a, b) => b.rep - a.rep);
  while (participantes.copinha.length < 128 && comBase.length) participantes.copinha.push(comBase.shift()!.id);
  for (const id of participantes.copinha) {
    const c = porId.get(id);
    if (c && !c.temBase) {
      c.temBase = true;
      const nivel = nivelClube(c);
      for (let i = 0; i < 16; i++) {
        const idade = rng.int(15, 20);
        const pos = POS_ELENCO[rng.int(0, POS_ELENCO.length - 1)];
        const ovr = Math.round(clamp(rng.gauss(nivel - 24 + (idade - 15) * 3, 4), 18, 66));
        const p = gerarJogador(rng, { id: novoId(), nac: 'BRA', pos, ovr, idade, dia: 0, clube: c.id, repClube: c.rep, agente: `ag${rng.int(0, 39)}`, base: categoriaPorIdade(idade) ?? 'S20' });
        p.contrato.salario = idade <= 16 ? 1_200 : idade <= 18 ? 2_500 : 4_500;
        p.contrato.fim = ymd(2028, 12, 31);
        players.push(p);
      }
    }
  }
  return {
    seed: opts.seed,
    coletadoEm: seeds.meta.coletadoEm,
    versaoDados: seeds.meta.versao,
    clubs,
    players,
    nations,
    agentes,
    estaduais,
    ligas: (seeds.ligas ?? []).map((l) => ({ id: l.id, pais: l.pais, nome: l.nome, curto: l.curto, nivel: l.nivel, times: l.times.filter((t) => porId.has(t)) })),
    participantes,
    copa2026: P.copa2026,
  };
}
