import type { Club, Confed, EstadualDef, Nation, Participantes, Player, Pos } from '../types';
import { Rng } from '../core/rng';
import { clamp } from '../core/math';
import { gerarJogador, categoriaPorIdade } from '../player/generate';
import { taticaPadrao } from '../match/formations';
import type { WorldInput } from './create';

export const UFS = ['SP', 'RJ', 'MG', 'RS', 'PR', 'SC', 'BA', 'PE', 'CE', 'GO', 'PA', 'AM', 'MA', 'PB', 'RN', 'AL', 'SE', 'PI', 'MT', 'MS', 'DF', 'ES', 'TO', 'RO', 'AC', 'AP', 'RR'];
const PESO_UF: Record<string, number> = { SP: 14, RJ: 8, MG: 8, RS: 7, PR: 6, SC: 6, BA: 6, PE: 6, CE: 5, GO: 5 };

export const NACOES_BASE: { id: string; nome: string; confed: Confed; pontos: number; cores: [string, string] }[] = [
  ['ARG', 'Argentina', 'CONMEBOL', 1880], ['BRA', 'Brasil', 'CONMEBOL', 1760], ['URU', 'Uruguai', 'CONMEBOL', 1670], ['COL', 'Colômbia', 'CONMEBOL', 1690],
  ['ECU', 'Equador', 'CONMEBOL', 1590], ['PAR', 'Paraguai', 'CONMEBOL', 1500], ['BOL', 'Bolívia', 'CONMEBOL', 1300], ['VEN', 'Venezuela', 'CONMEBOL', 1460],
  ['PER', 'Peru', 'CONMEBOL', 1480], ['CHI', 'Chile', 'CONMEBOL', 1450],
  ['ESP', 'Espanha', 'UEFA', 1880], ['FRA', 'França', 'UEFA', 1860], ['ENG', 'Inglaterra', 'UEFA', 1820], ['POR', 'Portugal', 'UEFA', 1770],
  ['NED', 'Holanda', 'UEFA', 1750], ['BEL', 'Bélgica', 'UEFA', 1740], ['GER', 'Alemanha', 'UEFA', 1720], ['CRO', 'Croácia', 'UEFA', 1710],
  ['SUI', 'Suíça', 'UEFA', 1650], ['AUT', 'Áustria', 'UEFA', 1580], ['NOR', 'Noruega', 'UEFA', 1550], ['SWE', 'Suécia', 'UEFA', 1520],
  ['SCO', 'Escócia', 'UEFA', 1500], ['TUR', 'Turquia', 'UEFA', 1580], ['CZE', 'Tchéquia', 'UEFA', 1500], ['BIH', 'Bósnia', 'UEFA', 1400],
  ['ITA', 'Itália', 'UEFA', 1720], ['DEN', 'Dinamarca', 'UEFA', 1630], ['POL', 'Polônia', 'UEFA', 1520], ['UKR', 'Ucrânia', 'UEFA', 1550],
  ['SRB', 'Sérvia', 'UEFA', 1510], ['WAL', 'País de Gales', 'UEFA', 1480], ['IRL', 'Irlanda', 'UEFA', 1440], ['GRE', 'Grécia', 'UEFA', 1460],
  ['HUN', 'Hungria', 'UEFA', 1490], ['ROU', 'Romênia', 'UEFA', 1450], ['SVK', 'Eslováquia', 'UEFA', 1470],
  ['MAR', 'Marrocos', 'CAF', 1700], ['SEN', 'Senegal', 'CAF', 1630], ['EGY', 'Egito', 'CAF', 1530], ['ALG', 'Argélia', 'CAF', 1520],
  ['TUN', 'Tunísia', 'CAF', 1490], ['CIV', 'Costa do Marfim', 'CAF', 1520], ['GHA', 'Gana', 'CAF', 1420], ['RSA', 'África do Sul', 'CAF', 1420],
  ['CPV', 'Cabo Verde', 'CAF', 1380], ['COD', 'RD Congo', 'CAF', 1450], ['NGA', 'Nigéria', 'CAF', 1480], ['CMR', 'Camarões', 'CAF', 1460], ['MLI', 'Mali', 'CAF', 1450],
  ['JPN', 'Japão', 'AFC', 1650], ['IRN', 'Irã', 'AFC', 1610], ['KOR', 'Coreia do Sul', 'AFC', 1590], ['AUS', 'Austrália', 'AFC', 1570],
  ['QAT', 'Catar', 'AFC', 1450], ['KSA', 'Arábia Saudita', 'AFC', 1420], ['IRQ', 'Iraque', 'AFC', 1430], ['UZB', 'Uzbequistão', 'AFC', 1450],
  ['JOR', 'Jordânia', 'AFC', 1390], ['UAE', 'Emirados Árabes', 'AFC', 1380], ['CHN', 'China', 'AFC', 1340],
  ['USA', 'Estados Unidos', 'CONCACAF', 1680], ['MEX', 'México', 'CONCACAF', 1670], ['CAN', 'Canadá', 'CONCACAF', 1550], ['PAN', 'Panamá', 'CONCACAF', 1530],
  ['HAI', 'Haiti', 'CONCACAF', 1290], ['CUW', 'Curaçao', 'CONCACAF', 1300], ['CRC', 'Costa Rica', 'CONCACAF', 1470], ['JAM', 'Jamaica', 'CONCACAF', 1430], ['HON', 'Honduras', 'CONCACAF', 1380],
  ['NZL', 'Nova Zelândia', 'OFC', 1300],
].map(([id, nome, confed, pontos]) => ({ id: id as string, nome: nome as string, confed: confed as Confed, pontos: pontos as number, cores: ['#ffffff', '#222222'] as [string, string] }));

export const GRUPOS_COPA_2026: string[][] = [
  ['MEX', 'RSA', 'KOR', 'CZE'],
  ['SUI', 'CAN', 'BIH', 'QAT'],
  ['BRA', 'MAR', 'SCO', 'HAI'],
  ['USA', 'AUS', 'PAR', 'TUR'],
  ['GER', 'CIV', 'ECU', 'CUW'],
  ['NED', 'JPN', 'SWE', 'TUN'],
  ['BEL', 'EGY', 'IRN', 'NZL'],
  ['ESP', 'CPV', 'URU', 'KSA'],
  ['FRA', 'NOR', 'SEN', 'IRQ'],
  ['ARG', 'AUT', 'ALG', 'JOR'],
  ['COL', 'POR', 'COD', 'UZB'],
  ['ENG', 'CRO', 'GHA', 'PAN'],
];

const POS_ELENCO: Pos[] = ['GOL', 'GOL', 'GOL', 'ZAG', 'ZAG', 'ZAG', 'ZAG', 'ZAG', 'LD', 'LD', 'LE', 'LE', 'VOL', 'VOL', 'VOL', 'MC', 'MC', 'MC', 'MEI', 'MEI', 'PD', 'PD', 'PE', 'PE', 'ATA', 'ATA', 'ATA'];

const CORES = ['#c8102e', '#000000', '#006437', '#0033a0', '#ffffff', '#ffd200', '#5b2c83', '#e35205', '#7a1f2b', '#00a3e0'];

export function clubeBase(id: string, nome: string, pais: string, uf: string | null, rep: number, rng: Rng, opts: Partial<Club> = {}): Club {
  const c1 = rng.pick(CORES);
  let c2 = rng.pick(CORES);
  if (c2 === c1) c2 = '#ffffff';
  const torcida = Math.round(clamp((rep / 100) * (rep / 100) * (rep / 100) * (rep / 100) * 40000, 5, 46000));
  return {
    id,
    nome,
    curto: nome,
    sigla: nome.replace(/[^A-Za-zÀ-ú]/g, '').slice(0, 3).toUpperCase(),
    pais,
    uf,
    cidade: nome,
    cores: [c1, c2],
    estadio: { nome: `Estádio ${nome}`, cap: Math.round(clamp(rep * rep * 8, 3000, 78000)) },
    torcida,
    rep,
    divisao: null,
    fin: {
      caixa: Math.round(rep * rep * rep * 30),
      divida: Math.round(rep * rep * rep * 40 * rng.range(0, 1.5)),
      orcSalarial: 0,
      orcTransf: 0,
      socios: Math.round(torcida * 1000 * 0.002),
      precoSocio: rep > 70 ? 40 : 20,
      ingresso: rep > 75 ? 60 : rep > 55 ? 40 : rep > 40 ? 25 : 15,
      mes: { mes: '2026-01', rec: {}, desp: {} },
      hist: [],
    },
    est: {
      ct: clamp(Math.round(rep / 11), 1, 10),
      medico: clamp(Math.round(rep / 11), 1, 10),
      scout: clamp(Math.round(rep / 12), 1, 10),
      base: clamp(Math.round(rep / 11), 1, 10),
      estadio: clamp(Math.round(rep / 12), 1, 10),
    },
    obras: [],
    saf: false,
    organizada: { forca: Math.round(rng.range(20, 80)), humor: 55 },
    rivais: [],
    tecnico: '',
    tatica: taticaPadrao('4-3-3'),
    treino: 'equilibrado',
    diretoria: { confianca: 60, metas: [], paciencia: rng.int(6, 16) },
    inscritos: {},
    conquistas: [],
    asset: id,
    temBase: pais === 'BRA' && rep >= 30,
    rankingCBF: rep,
    elenco: [],
    baseIds: [],
    shortlist: [],
    scoutInfo: {},
    olheiros: [],
    ...opts,
  };
}

/** Salário estimado ajustado à capacidade financeira do clube. */
function ajustarSalarios(players: Player[], club: Club): void {
  void players;
  void club;
}

export function gerarElenco(rng: Rng, club: Club, nivel: number, nacs: string[], seq: { n: number }, base = club.temBase): Player[] {
  const out: Player[] = [];
  for (const pos of POS_ELENCO) {
    const idade = rng.int(19, 34);
    const ovr = Math.round(clamp(rng.gauss(nivel, 4) - (pos === 'GOL' && out.filter((p) => p.pos === 'GOL').length > 0 ? 3 : 0), 25, 92));
    const id = `ps${seq.n++}`;
    out.push(gerarJogador(rng, { id, nac: rng.pick(nacs), pos, ovr, idade, dia: 0, clube: club.id, repClube: club.rep, agente: `ag${rng.int(0, 29)}` }));
  }
  if (base) {
    for (let i = 0; i < 16; i++) {
      const idade = rng.int(15, 20);
      const pos = rng.pick(POS_ELENCO);
      const ovr = Math.round(clamp(rng.gauss(nivel - 22 + (idade - 15) * 3, 5), 18, 70));
      const id = `ps${seq.n++}`;
      const p = gerarJogador(rng, { id, nac: club.pais, pos, ovr, idade, dia: 0, clube: club.id, repClube: club.rep, agente: `ag${rng.int(0, 29)}`, base: categoriaPorIdade(idade) ?? 'S20' });
      p.contrato.salario = 2000;
      out.push(p);
    }
  }
  ajustarSalarios(out, club);
  return out;
}

/** Mundo sintético completo (sem dados reais) — testes e simulações longas. */
export function mundoSintetico(seed = 42): WorldInput {
  const rng = new Rng(seed);
  const seq = { n: 1 };
  const clubs: Club[] = [];
  const players: Player[] = [];
  const add = (c: Club, nivel: number, nacs: string[]) => {
    clubs.push(c);
    players.push(...gerarElenco(rng, c, nivel, nacs, seq));
  };
  const ufDe = (i: number) => {
    const pesos = UFS.map((u) => PESO_UF[u] ?? 2);
    return UFS[(i * 7 + rng.weightedIndex(pesos)) % UFS.length];
  };
  const div: Record<string, string[]> = { A: [], B: [], C: [], D: [], X: [] };
  const tamanhos: [string, number, number, number][] = [
    ['A', 20, 72, 6],
    ['B', 20, 55, 5],
    ['C', 20, 43, 5],
    ['D', 96, 32, 6],
    ['X', 90, 22, 5],
  ];
  let k = 0;
  for (const [d, n, rep, sd] of tamanhos) {
    for (let i = 0; i < n; i++) {
      const r = Math.round(clamp(rng.gauss(rep, sd), 8, 96));
      const uf = d === 'A' ? ['SP', 'SP', 'SP', 'SP', 'RJ', 'RJ', 'RJ', 'RJ', 'MG', 'MG', 'RS', 'RS', 'PR', 'PR', 'BA', 'BA', 'SC', 'PE', 'CE', 'PA'][i] : ufDe(k);
      const id = `c_${d.toLowerCase()}${i + 1}`;
      const nome = `${uf} ${d}${i + 1}`;
      const c = clubeBase(id, nome, 'BRA', uf, r, rng);
      const nivel = 40 + r * 0.36;
      add(c, nivel, ['BRA', 'BRA', 'BRA', 'BRA', 'BRA', 'BRA', 'BRA', 'ARG', 'URU', 'COL']);
      div[d].push(id);
      k++;
    }
  }
  // rivalidades: pares do mesmo estado na Série A
  const porUf: Record<string, string[]> = {};
  for (const c of clubs) if (c.uf) (porUf[c.uf] ??= []).push(c.id);
  for (const ids of Object.values(porUf)) {
    const top = ids.filter((id) => div.A.includes(id) || div.B.includes(id)).slice(0, 4);
    for (const a of top) for (const b of top) if (a !== b) clubs.find((c) => c.id === a)!.rivais.push(b);
  }
  // estrangeiros continentais
  const paises: [string, number][] = [['ARG', 14], ['BOL', 8], ['CHI', 8], ['COL', 8], ['ECU', 8], ['PAR', 8], ['PER', 8], ['URU', 8], ['VEN', 8]];
  const continentais: Record<string, string[]> = {};
  for (const [pais, n] of paises) {
    for (let i = 0; i < n; i++) {
      const base = pais === 'ARG' ? 66 : pais === 'BOL' || pais === 'VEN' ? 48 : 56;
      const r = Math.round(clamp(rng.gauss(base, 7), 30, 90));
      const id = `c_${pais.toLowerCase()}${i + 1}`;
      const c = clubeBase(id, `${pais} ${i + 1}`, pais, null, r, rng, { continental: true, temBase: false });
      add(c, 40 + r * 0.36, [pais, pais, pais, pais, 'ARG', 'URU']);
      (continentais[pais] ??= []).push(id);
    }
  }
  // clubes de mercado (Europa etc.)
  const mercados: [string, number][] = [['ENG', 88], ['ESP', 86], ['GER', 82], ['ITA', 82], ['FRA', 80], ['POR', 74], ['NED', 72], ['TUR', 68], ['KSA', 70], ['USA', 64], ['MEX', 66], ['JPN', 58]];
  const todasNacs = NACOES_BASE.map((n) => n.id);
  for (const [pais, rep] of mercados) {
    for (let i = 0; i < 2; i++) {
      const r = rep - i * 8;
      const id = `c_m_${pais.toLowerCase()}${i + 1}`;
      const c = clubeBase(id, `${pais} FC ${i + 1}`, pais, null, r, rng, { mercado: true, temBase: false });
      add(c, 42 + r * 0.42, [pais, pais, pais, ...todasNacs.slice(0, 40)]);
    }
  }
  // garante 26+ jogadores por seleção: agentes livres e clubes de mercado genéricos
  const contagem: Record<string, number> = {};
  for (const p of players) contagem[p.nac] = (contagem[p.nac] ?? 0) + 1;
  const reserva = clubeBase('c_m_mundo', 'Global United', 'UAE', null, 55, rng, { mercado: true, temBase: false });
  clubs.push(reserva);
  for (const n of NACOES_BASE) {
    const falta = 30 - (contagem[n.id] ?? 0);
    for (let i = 0; i < falta; i++) {
      const pos = POS_ELENCO[i % POS_ELENCO.length];
      const ovr = Math.round(clamp(rng.gauss(40 + (n.pontos - 1200) / 16, 5), 35, 85));
      const id = `ps${seq.n++}`;
      players.push(gerarJogador(rng, { id, nac: n.id, pos, ovr, idade: rng.int(20, 32), dia: 0, clube: i % 3 === 0 ? null : reserva.id, repClube: 55, agente: `ag${rng.int(0, 29)}` }));
    }
  }
  const nations: Nation[] = NACOES_BASE.map((n) => ({
    id: n.id,
    nome: n.nome,
    confed: n.confed,
    pontos: n.pontos,
    cores: n.cores,
    rep: 50,
    tecnico: '',
    tatica: taticaPadrao('4-3-3'),
    convocados: [],
    asset: n.id,
    confianca: 60,
    conquistas: [],
    posRanking: 0,
  }));
  // estaduais
  const estaduais: EstadualDef[] = [];
  for (const uf of UFS) {
    const times = clubs.filter((c) => c.uf === uf).sort((a, b) => b.rep - a.rep).slice(0, uf === 'SP' ? 16 : 12).map((c) => c.id);
    if (times.length < 4) continue;
    const n = times.length;
    estaduais.push({
      uf,
      nome: `Campeonato ${uf}`,
      formato: n >= 12 ? { tipo: 'grupos', nGrupos: 2, classificam: 2, mata: [{ nome: 'Semifinal', idaVolta: false }, { nome: 'Final', idaVolta: true }] } : { tipo: 'liga', classificam: 4, mata: [{ nome: 'Semifinal', idaVolta: false }, { nome: 'Final', idaVolta: true }] },
      times,
      premio: 1_000_000,
      vagasCdb: PESO_UF[uf] ?? 2,
      vagasD: PESO_UF[uf] ? Math.ceil(PESO_UF[uf] / 2) + 1 : 3,
    });
  }
  const rep = (id: string) => clubs.find((c) => c.id === id)!.rep;
  const ordA = [...div.A].sort((a, b) => rep(b) - rep(a));
  const libBR = ordA.slice(0, 8);
  const sulBR = ordA.slice(8, 14);
  const estr = (p: string) => continentais[p];
  const libG = [...libBR.slice(0, 6), ...estr('ARG').slice(0, 6), ...['BOL', 'CHI', 'COL', 'ECU', 'PAR', 'PER', 'URU', 'VEN'].flatMap((p) => estr(p).slice(0, 2))];
  const libE2 = [...libBR.slice(6, 8), estr('ARG')[6], estr('BOL')[2], estr('CHI')[2], estr('CHI')[3], estr('COL')[2], estr('COL')[3], estr('ECU')[2], estr('PAR')[2], estr('PER')[2], estr('URU')[2], estr('VEN')[2]];
  const usados = new Set([...libG, ...libE2]);
  const libE1 = ['BOL', 'ECU', 'PAR', 'PER', 'URU', 'VEN'].map((p) => estr(p).find((x) => !usados.has(x))!);
  libE1.forEach((x) => usados.add(x));
  const sulG = [...sulBR, ...estr('ARG').filter((x) => !usados.has(x)).slice(0, 6)];
  sulG.forEach((x) => usados.add(x));
  const sulP = ['BOL', 'CHI', 'COL', 'ECU', 'PAR', 'PER', 'URU', 'VEN'].flatMap((p) => estr(p).filter((x) => !usados.has(x)).slice(0, 4));
  const naoA = [...div.B, ...div.C, ...div.D, ...div.X].sort((a, b) => rep(a) - rep(b));
  const cdbOutros = naoA.slice(-106);
  const regiao = (ufs: string[], n: number) => clubs.filter((c) => c.uf && ufs.includes(c.uf) && !div.A.includes(c.id)).sort((a, b) => b.rep - a.rep).slice(0, n).map((c) => c.id);
  const participantes: Participantes = {
    ano: 2026,
    serieA: div.A,
    serieB: div.B,
    serieC: div.C,
    serieD: div.D,
    cdb: { r1: cdbOutros.slice(0, 28), r2: cdbOutros.slice(28, 102), r3: cdbOutros.slice(102, 106), r5: div.A },
    lib: { e1: libE1, e2: libE2, grupos: libG },
    sul: { primeira: sulP.slice(0, 32), grupos: sulG },
    ne: regiao(['BA', 'PE', 'CE', 'MA', 'PB', 'RN', 'AL', 'SE', 'PI'], 20),
    sulse: regiao(['SP', 'RJ', 'MG', 'RS', 'PR', 'SC'], 12),
    norte: regiao(['PA', 'AM', 'AC', 'AP', 'RO', 'RR', 'TO'], 12),
    co: regiao(['GO', 'DF', 'MT', 'MS', 'ES'], 12),
    copinha: clubs.filter((c) => c.temBase).sort((a, b) => b.rep - a.rep).slice(0, 128).map((c) => c.id),
    sub20: ordA.slice(0, 20),
    supercopa: [ordA[0], ordA[1]],
    recopa: [ordA[0], estr('ARG')[0]],
  };
  const agentes = Array.from({ length: 30 }, (_, i) => ({ id: `ag${i}`, nome: `Empresário ${i + 1}`, ganancia: Math.round(rng.range(0.7, 1.5) * 100) / 100 }));
  return {
    seed,
    coletadoEm: 'sintetico',
    versaoDados: 'sintetico-1',
    clubs,
    players,
    nations,
    agentes,
    estaduais,
    participantes,
    copa2026: GRUPOS_COPA_2026,
  };
}
