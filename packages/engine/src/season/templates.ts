import type { Competition, Divisao, FonteFase, Stage } from '../types';
import type { Day } from '../core/date';
import { DOM, QUA, QUI, SAB, SEG, TER, dy, escolherDatas, pausasClubes, slots, type Periodo } from './calendar';


export function mkStage(p: Partial<Stage> & Pick<Stage, 'nome' | 'tipo'>): Stage {
  return {
    datas: [],
    turnos: 1,
    grupos: [],
    ties: [],
    idaVolta: false,
    prorrogacao: false,
    neutro: false,
    pareamento: 'sorteio',
    esperados: 0,
    participantes: [],
    gerada: false,
    concluida: false,
    jogos: [],
    ...p,
  };
}

export function mkComp(
  id: string,
  tipo: string,
  nome: string,
  curto: string,
  ano: number,
  fases: Stage[],
  o: Partial<Competition> = {},
): Competition {
  return {
    id,
    tipo,
    nome,
    curto,
    ano,
    selecoes: false,
    base: false,
    continental: false,
    fases,
    faseAtual: 0,
    encerrada: false,
    premio: { participacao: 0, porFase: [], campeao: 0, vice: 0 },
    prioridade: 50,
    importancia: 3,
    artilharia: {},
    ...o,
  };
}

const M = 1_000_000;

/** Fase de mata-mata padrão. */
function mata(nome: string, esperados: number, datas: Day[], o: Partial<Stage> = {}): Stage {
  return mkStage({ nome, tipo: 'mata', esperados, datas, idaVolta: datas.length > 1, pareamento: 'chave', ...o });
}

// ───────────── Brasileirão ─────────────

export function serieA(ano: number, times: string[]): Competition {
  const p = pausasClubes(ano);
  const meio = slots(dy(ano, 1, 28), dy(ano, 3, 4), [QUA], p);
  const doms = slots(dy(ano, 3, 15), dy(ano, 11, 29), [DOM], p);
  const final = dy(ano, 12, 2);
  const precisa = 38 - meio.length - 1;
  const secundarios = slots(dy(ano, 3, 15), dy(ano, 11, 29), [QUA], p);
  const corpo = escolherDatas(precisa, doms, secundarios);
  const datas = [...meio, ...corpo, final].sort((a, b) => a - b);
  return mkComp(`BRA_A-${ano}`, 'BRA_A', 'Campeonato Brasileiro Série A', 'Série A', ano, [
    mkStage({ nome: 'Pontos corridos', tipo: 'pontos', turnos: 2, datas, esperados: times.length, participantes: [...times], nGrupos: 1 }),
  ], { divisao: 'A', prioridade: 60, importancia: 5, premio: { participacao: 0, porFase: [], campeao: 0, vice: 0 } });
}

export function serieB(ano: number, times: string[]): Competition {
  const p = pausasClubes(ano);
  const sabs = slots(dy(ano, 3, 21), dy(ano, 11, 28), [SAB], p);
  const sec = slots(dy(ano, 3, 21), dy(ano, 11, 28), [TER], p);
  const datas = escolherDatas(38, sabs, sec);
  return mkComp(`BRA_B-${ano}`, 'BRA_B', 'Campeonato Brasileiro Série B', 'Série B', ano, [
    mkStage({ nome: 'Pontos corridos', tipo: 'pontos', turnos: 2, datas, esperados: times.length, participantes: [...times], nGrupos: 1 }),
    mata('Playoff de acesso', 4, [dy(ano, 12, 1), dy(ano, 12, 5)], {
      fontes: [{ fase: 0, tipo: 'posicao', pos: [3, 4, 5, 6] }],
      pareamento: 'ranking',
      vantagemMelhor: true,
    }),
  ], { divisao: 'B', prioridade: 55, importancia: 4 });
}

export function serieC(ano: number, times: string[]): Competition {
  const p = pausasClubes(ano);
  const n = times.length;
  const rod1 = n - 1;
  const fins = slots(dy(ano, 4, 4), dy(ano, 10, 25), [DOM], p);
  const sec = slots(dy(ano, 4, 4), dy(ano, 10, 25), [QUA], p);
  const datas = escolherDatas(rod1 + 6 + 2, fins, sec);
  return mkComp(`BRA_C-${ano}`, 'BRA_C', 'Campeonato Brasileiro Série C', 'Série C', ano, [
    mkStage({ nome: 'Primeira fase', tipo: 'pontos', turnos: 1, datas: datas.slice(0, rod1), esperados: n, participantes: [...times], nGrupos: 1, classificam: 8 }),
    mkStage({ nome: 'Segunda fase', tipo: 'grupos', turnos: 2, datas: datas.slice(rod1, rod1 + 6), esperados: 8, nGrupos: 2, distribuicao: 'serpentina', classificam: 1 }),
    mata('Final', 2, datas.slice(rod1 + 6, rod1 + 8), { pareamento: 'ranking' }),
  ], { divisao: 'C', prioridade: 50, importancia: 3, premio: { participacao: 2 * M, porFase: [0, 1 * M, 1 * M], campeao: 2 * M, vice: 1 * M } });
}

export function serieD(ano: number, times: string[]): Competition {
  const p = pausasClubes(ano);
  const fins = slots(dy(ano, 4, 4), dy(ano, 9, 13), [DOM], p);
  const sec = slots(dy(ano, 4, 4), dy(ano, 9, 13), [QUA], p);
  const datas = escolherDatas(10 + 14, fins, sec);
  const nG = Math.max(1, Math.round(times.length / 6));
  let i = 10;
  const prox = () => {
    const r = datas.slice(i, i + 2);
    i += 2;
    return r;
  };
  const fases: Stage[] = [
    mkStage({ nome: 'Fase de grupos', tipo: 'grupos', turnos: 2, datas: datas.slice(0, 10), esperados: times.length, participantes: [...times], nGrupos: nG, distribuicao: 'regional', classificam: 4 }),
    mata('Segunda fase', nG * 4, prox(), { pareamento: 'ranking' }),
    mata('Terceira fase', nG * 2, prox()),
    mata('Oitavas de final', nG, prox()),
    mata('Quartas de final', nG / 2, prox()),
  ];
  const qf = fases.length - 1;
  const dPlay = prox();
  const dSemi = prox();
  const dFinal = prox();
  fases.push(mata('Repescagem do acesso', 4, dPlay, { fontes: [{ fase: qf, tipo: 'perdedores' }], pareamento: 'sorteio' }));
  fases.push(mata('Semifinal', 4, dSemi, { fontes: [{ fase: qf, tipo: 'vencedores' }] }));
  fases.push(mata('Final', 2, dFinal));
  return mkComp(`BRA_D-${ano}`, 'BRA_D', 'Campeonato Brasileiro Série D', 'Série D', ano, fases, {
    divisao: 'D',
    prioridade: 45,
    importancia: 3,
    premio: { participacao: 600_000, porFase: [0, 150_000, 200_000, 250_000, 300_000, 200_000, 400_000, 500_000], campeao: 1 * M, vice: 500_000 },
  });
}

// ───────────── Copa do Brasil ─────────────

export function copaDoBrasil(ano: number, r1: string[], r2: string[], r3: string[], r5: string[]): Competition {
  const d = (m: number, dd: number) => dy(ano, m, dd);
  const n2 = r1.length / 2 + r2.length;
  const n3 = n2 / 2 + r3.length;
  const n4 = n3 / 2;
  const n5 = n4 / 2 + r5.length;
  const fases: Stage[] = [
    mata('Primeira fase', r1.length, [d(2, 18)], { participantes: [...r1], pareamento: 'potes', potesPorForca: true, mandoUnico: 'pior' }),
    mata('Segunda fase', n2, [d(2, 25)], { participantes: [...r2], fontes: [{ fase: 0, tipo: 'vencedores' }], pareamento: 'potes', potesPorForca: true, mandoUnico: 'pior' }),
    mata('Terceira fase', n3, [d(3, 11)], { participantes: [...r3], fontes: [{ fase: 1, tipo: 'vencedores' }], pareamento: 'potes', potesPorForca: true, mandoUnico: 'pior' }),
    mata('Quarta fase', n4, [d(3, 18)], { pareamento: 'sorteio', mandoUnico: 'pior' }),
    mata('Quinta fase', n5, [d(4, 22), d(5, 13)], { participantes: [...r5], fontes: [{ fase: 3, tipo: 'vencedores' }], pareamento: 'potes', potesPorForca: true }),
    mata('Oitavas de final', 16, [d(7, 29), d(8, 5)], { pareamento: 'sorteio' }),
    mata('Quartas de final', 8, [d(8, 26), d(9, 2)], { pareamento: 'sorteio' }),
    mata('Semifinal', 4, [d(11, 1), d(11, 8)], { pareamento: 'sorteio' }),
    mata('Final', 2, [d(12, 6)], { neutro: true, pareamento: 'fixo' }),
  ];
  return mkComp(`CDB-${ano}`, 'CDB', 'Copa do Brasil', 'Copa do Brasil', ano, fases, {
    prioridade: 70,
    importancia: 4,
    premio: { participacao: 0, porFase: [800_000, 1_000_000, 1_500_000, 2_000_000, 3_000_000, 3_800_000, 5_000_000, 10 * M, 0], campeao: 77 * M, vice: 33 * M },
  });
}

// ───────────── CONMEBOL ─────────────

export function libertadores(ano: number, e1: string[], e2: string[], grupos: string[]): Competition {
  const d = (m: number, dd: number) => dy(ano, m, dd);
  const fases: Stage[] = [
    mata('Primeira fase', e1.length, [d(2, 4), d(2, 11)], { participantes: [...e1], pareamento: 'sorteio' }),
    mata('Segunda fase', e1.length / 2 + e2.length, [d(2, 18), d(2, 25)], { participantes: [...e2], pareamento: 'sorteio' }),
    mata('Terceira fase', 8, [d(3, 4), d(3, 11)], { pareamento: 'chave' }),
    mkStage({
      nome: 'Fase de grupos',
      tipo: 'grupos',
      turnos: 2,
      nGrupos: 8,
      datas: [d(4, 8), d(4, 15), d(4, 29), d(5, 6), d(5, 20), d(5, 27)],
      esperados: 32,
      participantes: [...grupos],
      distribuicao: 'potes',
      classificam: 2,
    }),
    mata('Oitavas de final', 16, [d(8, 12), d(8, 19)], { pareamento: 'potes' }),
    mata('Quartas de final', 8, [d(9, 9), d(9, 16)]),
    mata('Semifinal', 4, [d(10, 14), d(10, 21)]),
    mata('Final', 2, [d(11, 28)], { neutro: true, prorrogacao: true, pareamento: 'fixo' }),
  ];
  return mkComp(`LIB-${ano}`, 'LIB', 'CONMEBOL Libertadores', 'Libertadores', ano, fases, {
    continental: true,
    prioridade: 80,
    importancia: 5,
    destinos: [
      { fase: 2, tipo: 'perdedores', comp: `SUL-${ano}`, faseDestino: 1 },
      { fase: 3, tipo: 'posicao', pos: 3, comp: `SUL-${ano}`, faseDestino: 2 },
    ],
    premio: { participacao: 0, porFase: [3 * M, 3.5 * M, 4 * M, 18 * M, 7 * M, 9 * M, 13 * M, 0], campeao: 130 * M, vice: 40 * M },
  });
}

export function sulamericana(ano: number, primeira: string[], grupos: string[]): Competition {
  const d = (m: number, dd: number) => dy(ano, m, dd);
  const fases: Stage[] = [
    mata('Primeira fase', primeira.length, [d(3, 4)], { participantes: [...primeira], pareamento: 'sorteio' }),
    mkStage({
      nome: 'Fase de grupos',
      tipo: 'grupos',
      turnos: 2,
      nGrupos: 8,
      datas: [d(4, 7), d(4, 14), d(4, 28), d(5, 5), d(5, 19), d(5, 26)],
      esperados: 32,
      participantes: [...grupos],
      fontes: [{ fase: 0, tipo: 'vencedores' }],
      distribuicao: 'potes',
      classificam: 0,
    }),
    mata('Playoffs das oitavas', 16, [d(7, 22), d(7, 29)], { fontes: [{ fase: 1, tipo: 'posicao', pos: [2] }], pareamento: 'potes' }),
    mata('Oitavas de final', 16, [d(8, 13), d(8, 20)], {
      fontes: [
        { fase: 1, tipo: 'posicao', pos: [1] },
        { fase: 2, tipo: 'vencedores' },
      ],
      pareamento: 'potes',
    }),
    mata('Quartas de final', 8, [d(9, 10), d(9, 17)]),
    mata('Semifinal', 4, [d(10, 15), d(10, 22)]),
    mata('Final', 2, [d(11, 21)], { neutro: true, prorrogacao: true, pareamento: 'fixo' }),
  ];
  return mkComp(`SUL-${ano}`, 'SUL', 'CONMEBOL Sul-Americana', 'Sul-Americana', ano, fases, {
    continental: true,
    prioridade: 75,
    importancia: 4,
    premio: { participacao: 0, porFase: [1.5 * M, 5 * M, 3 * M, 3 * M, 4 * M, 6 * M, 0], campeao: 30 * M, vice: 12 * M },
  });
}

export function recopa(ano: number, a: string, b: string): Competition {
  return mkComp(`RECOPA-${ano}`, 'RECOPA', 'CONMEBOL Recopa', 'Recopa', ano, [
    mata('Final', 2, [dy(ano, 2, 19), dy(ano, 2, 26)], { participantes: [a, b], pareamento: 'fixo' }),
  ], { continental: true, prioridade: 85, importancia: 3, premio: { participacao: 0, porFase: [], campeao: 10 * M, vice: 4 * M } });
}

export function supercopa(ano: number, a: string, b: string): Competition {
  return mkComp(`SUPER-${ano}`, 'SUPER', 'Supercopa do Brasil', 'Supercopa', ano, [
    mata('Final', 2, [dy(ano, 2, 1)], { participantes: [a, b], neutro: true, pareamento: 'fixo' }),
  ], { prioridade: 85, importancia: 3, premio: { participacao: 0, porFase: [], campeao: 10 * M, vice: 5 * M } });
}

// ───────────── Regionais ─────────────

const REG_DATAS: [number, number][] = [
  [3, 25], [4, 1], [4, 8], [4, 15], [4, 22], [4, 29], [5, 6], [5, 13], [5, 27], [6, 3],
];

function regDatas(ano: number): Day[] {
  return REG_DATAS.map(([m, d]) => dy(ano, m, d));
}

export function copaNordeste(ano: number, times: string[]): Competition {
  const dt = regDatas(ano);
  return mkComp(`NE-${ano}`, 'NE', 'Copa do Nordeste', 'Copa do Nordeste', ano, [
    mkStage({ nome: 'Fase de grupos', tipo: 'grupos', turnos: 1, nGrupos: 4, cruzado: true, datas: dt.slice(0, 5), esperados: times.length, participantes: [...times], distribuicao: 'potes', classificam: 2 }),
    mata('Quartas de final', 8, [dt[5]], { pareamento: 'ranking' }),
    mata('Semifinal', 4, [dt[6], dt[7]]),
    mata('Final', 2, [dt[8], dt[9]]),
  ], { prioridade: 40, importancia: 3, premio: { participacao: 1 * M, porFase: [0, 500_000, 1 * M, 0], campeao: 5 * M, vice: 2 * M } });
}

export function copaSulSudeste(ano: number, times: string[]): Competition {
  const dt = regDatas(ano);
  return mkComp(`SULSE-${ano}`, 'SULSE', 'Copa Sul-Sudeste', 'Copa Sul-Sudeste', ano, [
    mkStage({ nome: 'Fase de grupos', tipo: 'grupos', turnos: 1, nGrupos: 2, cruzado: true, datas: dt.slice(0, 6), esperados: times.length, participantes: [...times], distribuicao: 'potes', classificam: 2 }),
    mata('Semifinal', 4, [dt[6], dt[7]], { pareamento: 'cruzado', fontes: [{ fase: 0, tipo: 'posicao', pos: [1, 2] }] }),
    mata('Final', 2, [dt[8], dt[9]]),
  ], { prioridade: 40, importancia: 2, premio: { participacao: 800_000, porFase: [0, 500_000, 0], campeao: 3 * M, vice: 1.5 * M } });
}

function copaRegional12(id: string, tipo: string, nome: string, ano: number, times: string[]): Competition {
  const dt = regDatas(ano);
  return mkComp(`${id}-${ano}`, tipo, nome, nome, ano, [
    mkStage({ nome: 'Fase de grupos', tipo: 'grupos', turnos: 1, nGrupos: 3, datas: dt.slice(0, 3), esperados: times.length, participantes: [...times], distribuicao: 'potes', classificam: 2, melhoresTerceiros: 2 }),
    mata('Quartas de final', 8, [dt[3]], { pareamento: 'ranking' }),
    mata('Semifinal', 4, [dt[4]]),
    mata('Final', 2, [dt[5], dt[6]]),
  ], {
    prioridade: 40,
    importancia: 2,
    premio: { participacao: 400_000, porFase: [0, 200_000, 300_000, 0], campeao: 1.5 * M, vice: 700_000 },
    destinos: [{ fase: 3, tipo: 'vencedores', comp: `VERDE-${ano}`, faseDestino: 0 }],
  });
}

export function copaNorte(ano: number, times: string[]): Competition {
  return copaRegional12('NORTE', 'NORTE', 'Copa Norte', ano, times);
}

export function copaCentroOeste(ano: number, times: string[]): Competition {
  return copaRegional12('CO', 'CO', 'Copa Centro-Oeste', ano, times);
}

export function copaVerde(ano: number): Competition {
  return mkComp(`VERDE-${ano}`, 'VERDE', 'Copa Verde', 'Copa Verde', ano, [
    mata('Final', 2, [dy(ano, 6, 4), dy(ano, 6, 7)], { pareamento: 'fixo' }),
  ], { prioridade: 42, importancia: 2, premio: { participacao: 0, porFase: [], campeao: 2 * M, vice: 800_000 } });
}

// ───────────── Base ─────────────

export function nomeFaseMata(n: number): string {
  if (n === 2) return 'Final';
  if (n === 4) return 'Semifinal';
  if (n === 8) return 'Quartas de final';
  if (n === 16) return 'Oitavas de final';
  if (n === 32) return '16 avos de final';
  return `Fase de ${n}`;
}

export function copinha(ano: number, todos: string[]): Competition {
  const d = (m: number, dd: number) => dy(ano, m, dd);
  const n = todos.length >= 128 ? 128 : todos.length >= 64 ? 64 : todos.length >= 32 ? 32 : 16;
  const times = todos.slice(0, n);
  const nG = n / 4;
  const koDatas = [d(1, 12), d(1, 14), d(1, 16), d(1, 18), d(1, 21), d(1, 25)];
  const fases: Stage[] = [
    mkStage({ nome: 'Fase de grupos', tipo: 'grupos', turnos: 1, nGrupos: nG, datas: [d(1, 3), d(1, 6), d(1, 9)], esperados: n, participantes: [...times], distribuicao: 'potes', classificam: 2 }),
  ];
  let k = nG * 2;
  const rodadas: number[] = [];
  while (k >= 2) {
    rodadas.push(k);
    k /= 2;
  }
  const off = koDatas.length - rodadas.length;
  rodadas.forEach((q, i) => {
    fases.push(mata(nomeFaseMata(q), q, [koDatas[Math.max(0, off + i)]], i === 0 ? { pareamento: 'cruzado', fontes: [{ fase: 0, tipo: 'posicao', pos: [1, 2] }] } : {}));
  });
  return mkComp(`COPINHA-${ano}`, 'COPINHA', 'Copa São Paulo de Futebol Júnior', 'Copinha', ano, fases, { base: true, prioridade: 30, importancia: 2, premio: { participacao: 0, porFase: [], campeao: 500_000, vice: 200_000 } });
}

export function brasileiroSub20(ano: number, times: string[]): Competition {
  const p: Periodo[] = [];
  const datas = escolherDatas(19 + 6, slots(dy(ano, 4, 11), dy(ano, 10, 31), [SEG], p), slots(dy(ano, 4, 11), dy(ano, 10, 31), [QUI], p));
  return mkComp(`SUB20-${ano}`, 'SUB20', 'Campeonato Brasileiro Sub-20', 'Brasileiro Sub-20', ano, [
    mkStage({ nome: 'Primeira fase', tipo: 'pontos', turnos: 1, datas: datas.slice(0, times.length - 1), esperados: times.length, participantes: [...times], nGrupos: 1, classificam: 8 }),
    mata('Quartas de final', 8, datas.slice(19, 21), { pareamento: 'ranking' }),
    mata('Semifinal', 4, datas.slice(21, 23)),
    mata('Final', 2, datas.slice(23, 25)),
  ], { base: true, prioridade: 30, importancia: 2, premio: { participacao: 0, porFase: [], campeao: 300_000, vice: 100_000 } });
}

// ───────────── Estaduais ─────────────

export interface FormatoEstadual {
  tipo: 'liga' | 'grupos';
  turnos?: 1 | 2;
  /** rodadas parciais (liga) */
  rodadas?: number;
  nGrupos?: number;
  cruzado?: boolean;
  /** classificados (liga: total; grupos: por grupo) */
  classificam: number;
  /** fases de mata-mata após a primeira fase: true = ida e volta */
  mata: { nome: string; idaVolta: boolean }[];
}

/** Datas disponíveis dos estaduais (11/jan–8/mar). */
export function datasEstaduais(ano: number): Day[] {
  const doms = slots(dy(ano, 1, 11), dy(ano, 3, 8), [DOM], []);
  const qui = slots(dy(ano, 1, 14), dy(ano, 2, 12), [QUI], []);
  return [...doms, ...qui].sort((a, b) => a - b);
}

export function estadual(ano: number, uf: string, nome: string, times: string[], f: FormatoEstadual, premioCampeao: number): Competition {
  const slotsAll = datasEstaduais(ano);
  const n = times.length;
  let rodadas: number;
  if (f.tipo === 'liga') rodadas = f.rodadas ?? (n - 1) * (f.turnos ?? 1);
  else {
    const g = f.nGrupos ?? 2;
    const tam = Math.ceil(n / g);
    rodadas = f.cruzado ? tam : (tam - 1) * (f.turnos ?? 1);
  }
  const datasKO: Day[][] = [];
  let fim = slotsAll.length;
  for (let i = f.mata.length - 1; i >= 0; i--) {
    const k = f.mata[i].idaVolta ? 2 : 1;
    datasKO.unshift(slotsAll.slice(fim - k, fim));
    fim -= k;
  }
  let datasPF = slotsAll.slice(0, Math.min(rodadas, fim));
  if (datasPF.length < rodadas) {
    // completa com quartas-feiras de janeiro/fevereiro
    const extras = slots(dy(ano, 1, 7), dy(ano, 2, 25), [QUA], []).filter((d) => !slotsAll.includes(d));
    datasPF = [...datasPF, ...extras].sort((a, b) => a - b).slice(0, rodadas);
  }
  const fases: Stage[] = [];
  if (f.tipo === 'liga') {
    fases.push(mkStage({ nome: 'Primeira fase', tipo: 'pontos', turnos: f.turnos ?? 1, rodadas: f.rodadas, datas: datasPF, esperados: n, participantes: [...times], nGrupos: 1, classificam: f.classificam }));
  } else {
    fases.push(mkStage({ nome: 'Primeira fase', tipo: 'grupos', turnos: f.turnos ?? 1, nGrupos: f.nGrupos ?? 2, cruzado: f.cruzado, datas: datasPF, esperados: n, participantes: [...times], distribuicao: 'potes', classificam: f.classificam }));
  }
  const nClass = f.tipo === 'liga' ? f.classificam : f.classificam * (f.nGrupos ?? 2);
  let esperados = nClass;
  f.mata.forEach((m, i) => {
    const fontes: FonteFase[] | undefined = i === 0 && f.tipo === 'grupos' && f.classificam === 2 && (f.nGrupos ?? 2) === 2 ? [{ fase: 0, tipo: 'posicao', pos: [1, 2] }] : undefined;
    const pare = i === 0 ? (fontes ? 'cruzado' : 'ranking') : 'chave';
    fases.push(mata(m.nome, esperados, datasKO[i], { idaVolta: m.idaVolta, pareamento: pare, fontes, mandoUnico: 'melhor' }));
    esperados = esperados / 2;
  });
  return mkComp(`EST_${uf}-${ano}`, `EST_${uf}`, nome, nome.replace('Campeonato ', ''), ano, fases, {
    uf,
    prioridade: 35,
    importancia: 3,
    premio: { participacao: Math.round(premioCampeao * 0.15), porFase: [], campeao: premioCampeao, vice: Math.round(premioCampeao * 0.4) },
  });
}

// ───────────── Ligas estrangeiras ─────────────

/**
 * Liga estrangeira jogável. Simplificação: todas correm no ano civil (fev–nov), como as sul-americanas,
 * para caber no calendário do mundo; até 20 clubes jogam turno e returno, acima disso turno único.
 */
export function ligaEstrangeira(ano: number, def: { id: string; nome: string; curto: string; pais: string; nivel: number; times: string[] }): Competition {
  const p = pausasClubes(ano);
  const n = def.times.length;
  const turnos: 1 | 2 = n <= 20 ? 2 : 1;
  const porTurno = n % 2 === 0 ? n - 1 : n;
  const rodadas = porTurno * turnos;
  const fins = slots(dy(ano, 2, 7), dy(ano, 11, 29), [SAB], p);
  const sec = slots(dy(ano, 2, 7), dy(ano, 11, 29), [TER], p);
  const datas = escolherDatas(rodadas, fins, sec);
  return mkComp(
    `LIGA_${def.id}-${ano}`,
    `LIGA_${def.id}`,
    def.nome,
    def.curto,
    ano,
    [mkStage({ nome: 'Pontos corridos', tipo: 'pontos', turnos, datas, esperados: n, participantes: [...def.times], nGrupos: 1 })],
    { prioridade: 50, importancia: def.nivel === 1 ? 4 : 3, meta: { pais: def.pais, liga: def.id, nivel: def.nivel }, premio: { participacao: 0, porFase: [], campeao: 0, vice: 0 } },
  );
}

export const DIVISAO_TIPO: Record<Divisao, string> = { A: 'BRA_A', B: 'BRA_B', C: 'BRA_C', D: 'BRA_D' };
void TER;
