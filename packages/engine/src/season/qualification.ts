import type { Competition, Participantes, WorldState } from '../types';
import { groupStandings } from '../competition/progress';
import { rngFor } from '../core/rng';

function comp(w: WorldState, tipo: string, ano: number): Competition | undefined {
  return w.comps[`${tipo}-${ano}`];
}

function tabela(w: WorldState, c: Competition | undefined, fase = 0): string[] {
  if (!c) return [];
  return groupStandings(w, c, fase, 0).map((r) => r.time);
}

/** Classificação final de um estadual (campeão, vice, depois campanha). */
export function classificacaoEstadual(w: WorldState, uf: string, ano: number): string[] {
  const c = comp(w, `EST_${uf}`, ano);
  if (!c) return w.estaduais.find((e) => e.uf === uf)?.times ?? [];
  return c.classificacaoFinal ?? c.fases[0].participantes;
}

function unicos(lista: string[]): string[] {
  return [...new Set(lista)];
}

function rep(w: WorldState, id: string): number {
  return w.clubs[id]?.rep ?? 0;
}

/** Distribui `total` vagas proporcionalmente às cotas. */
function escalarCotas(cotas: Record<string, number>, total: number): Record<string, number> {
  const soma = Object.values(cotas).reduce((a, b) => a + b, 0) || 1;
  const out: Record<string, number> = {};
  let usado = 0;
  const resto: [string, number][] = [];
  for (const [k, v] of Object.entries(cotas)) {
    const x = (v * total) / soma;
    out[k] = Math.floor(x);
    usado += out[k];
    resto.push([k, x - out[k]]);
  }
  resto.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  for (let i = 0; usado < total && i < resto.length * 3; i++) {
    out[resto[i % resto.length][0]]++;
    usado++;
  }
  return out;
}

/** Calcula acesso/rebaixamento e participantes da próxima temporada. */
export function calcularParticipantes(w: WorldState, ano: number): Participantes {
  const prox = ano + 1;
  const P = w.participantes;
  const A = comp(w, 'BRA_A', ano);
  const B = comp(w, 'BRA_B', ano);
  const C = comp(w, 'BRA_C', ano);
  const D = comp(w, 'BRA_D', ano);

  const tabA = tabela(w, A);
  const tabB = tabela(w, B);
  const sobeB = [...tabB.slice(0, 2), ...(B?.fases[1]?.ties.map((t) => t.vencedor!).filter(Boolean) ?? [])];
  while (sobeB.length < 4 && tabB.length) {
    const prox = tabB.find((t) => !sobeB.includes(t));
    if (!prox) break;
    sobeB.push(prox);
  }
  const caiA = tabA.slice(-4);
  const caiB = tabB.slice(-4);
  const serieA = unicos([...tabA.filter((t) => !caiA.includes(t)), ...sobeB]);

  // Série C
  const tabC0 = tabela(w, C, 0);
  const sobeC: string[] = [];
  if (C && C.fases[1]) {
    for (let g = 0; g < C.fases[1].grupos.length; g++) sobeC.push(...groupStandings(w, C, 1, g).slice(0, 2).map((r) => r.time));
  }
  while (sobeC.length < 4 && tabC0.length) {
    const p = tabC0.find((t) => !sobeC.includes(t));
    if (!p) break;
    sobeC.push(p);
  }
  // Série D: semifinalistas + vencedores da repescagem
  const sobeD: string[] = [];
  if (D) {
    const semi = D.fases.find((s) => s.nome === 'Semifinal');
    const rep = D.fases.find((s) => s.nome === 'Repescagem do acesso');
    if (semi) sobeD.push(...semi.participantes);
    if (rep) sobeD.push(...rep.ties.map((t) => t.vencedor!).filter(Boolean));
  }
  const tamC = 24;
  const relC = Math.max(0, P.serieC.length + caiB.length + sobeD.length - sobeC.length - tamC);
  const caiC = relC > 0 ? tabC0.filter((t) => !sobeC.includes(t)).slice(-relC) : [];

  const serieB = unicos([...tabB.filter((t) => !sobeB.includes(t) && !caiB.includes(t)), ...caiA, ...sobeC]);
  const serieC = unicos([...P.serieC.filter((t) => !sobeC.includes(t) && !caiC.includes(t)), ...caiB, ...sobeD]);
  const nacionais = new Set([...serieA, ...serieB, ...serieC]);

  // Série D: rebaixados da C + vagas estaduais
  const vagasEstaduais = 96 - caiC.length;
  const cotasD = escalarCotas(Object.fromEntries(w.estaduais.map((e) => [e.uf, e.vagasD])), vagasEstaduais);
  const serieD: string[] = [...caiC];
  for (const e of w.estaduais) {
    const cls = classificacaoEstadual(w, e.uf, ano).filter((t) => !nacionais.has(t) && !serieD.includes(t));
    serieD.push(...cls.slice(0, cotasD[e.uf] ?? 0));
  }
  // completa com antigos da D por reputação
  const sobra = [...P.serieD].filter((t) => !nacionais.has(t) && !serieD.includes(t)).sort((a, b) => rep(w, b) - rep(w, a));
  while (serieD.length < 96 && sobra.length) serieD.push(sobra.shift()!);
  const serieDf = serieD.slice(0, 96 - (96 - serieD.length > 0 ? 0 : 0));
  // ajusta para múltiplo de 6 (grupos)
  while (serieDf.length % 6 !== 0) serieDf.pop();

  // Copa do Brasil
  const cdbAtual = comp(w, 'CDB', ano);
  const campC = C?.campeao;
  const campD = D?.campeao;
  const campVerde = comp(w, 'VERDE', ano)?.campeao;
  const campNE = comp(w, 'NE', ano)?.campeao;
  const r5 = [...serieA];
  const r3 = unicos([campC, campD, campVerde, campNE].filter((t): t is string => !!t && !serieA.includes(t)));
  const ja = new Set([...r5, ...r3]);
  const cotasCdb = escalarCotas(Object.fromEntries(w.estaduais.map((e) => [e.uf, e.vagasCdb])), 102);
  const outros: string[] = [];
  for (const e of w.estaduais) {
    const cls = classificacaoEstadual(w, e.uf, ano).filter((t) => !ja.has(t) && !outros.includes(t));
    outros.push(...cls.slice(0, cotasCdb[e.uf] ?? 0));
  }
  const reserva = [...serieB, ...serieC, ...serieDf].filter((t) => !ja.has(t) && !outros.includes(t)).sort((a, b) => rep(w, b) - rep(w, a));
  while (outros.length < 102 && reserva.length) outros.push(reserva.shift()!);
  outros.length = Math.min(outros.length, 102);
  const ordenados = [...outros].sort((a, b) => rep(w, a) - rep(w, b));
  const r1 = ordenados.slice(0, 28);
  const r2 = ordenados.slice(28);
  void cdbAtual;

  // Libertadores / Sul-Americana
  const libAtual = comp(w, 'LIB', ano);
  const sulAtual = comp(w, 'SUL', ano);
  const campLib = libAtual?.campeao;
  const campSul = sulAtual?.campeao;
  const campCdb = comp(w, 'CDB', ano)?.campeao;
  const brOrdem = unicos([...(campCdb ? [campCdb] : []), ...tabA.filter((t) => serieA.includes(t) || tabA.indexOf(t) < 16)]);
  const brLib = brOrdem.filter((t) => w.clubs[t]?.pais === 'BRA').slice(0, 8);
  const libGrupos: string[] = brLib.slice(0, 6);
  const libE2: string[] = brLib.slice(6, 8);
  const libE1: string[] = [];
  const brSul = tabA.filter((t) => !brLib.includes(t) && t !== campLib && t !== campSul && serieA.includes(t)).slice(0, 6);
  const sulGrupos: string[] = [...brSul];
  const sulPrimeira: string[] = [];
  if (campLib && !libGrupos.includes(campLib) && !libE2.includes(campLib)) libGrupos.push(campLib);
  if (campSul && !libGrupos.includes(campSul) && !libE2.includes(campSul)) libGrupos.push(campSul);
  const usados = new Set([...libGrupos, ...libE2, ...sulGrupos]);
  // estrangeiros por país
  const BERTH: Record<string, { g: number; e2: number; e1: number; sul: number; sulGrupos?: boolean }> = {
    ARG: { g: 5, e2: 1, e1: 0, sul: 6, sulGrupos: true },
    BOL: { g: 2, e2: 1, e1: 1, sul: 4 },
    CHI: { g: 2, e2: 2, e1: 0, sul: 4 },
    COL: { g: 2, e2: 2, e1: 0, sul: 4 },
    ECU: { g: 2, e2: 1, e1: 1, sul: 4 },
    PAR: { g: 2, e2: 1, e1: 1, sul: 4 },
    PER: { g: 2, e2: 1, e1: 1, sul: 4 },
    URU: { g: 2, e2: 1, e1: 1, sul: 4 },
    VEN: { g: 2, e2: 1, e1: 1, sul: 4 },
  };
  const rng = rngFor(w.seed, 'ligas-estrangeiras', prox);
  for (const [pais, b] of Object.entries(BERTH)) {
    // com liga jogável no país, as vagas saem da classificação; sem liga, por reputação com sorteio
    const liga = Object.values(w.comps).find((c) => c.ano === ano && c.tipo.startsWith('LIGA_') && (c.meta as { pais?: string; nivel?: number } | undefined)?.pais === pais && (c.meta as { nivel?: number }).nivel === 1);
    const tabelaLiga = liga ? groupStandings(w, liga, 0, 0).map((r) => r.time) : [];
    const pool = Object.values(w.clubs)
      .filter((c) => c.pais === pais && (c.continental || tabelaLiga.includes(c.id)) && !usados.has(c.id))
      .map((c) => {
        const pos = tabelaLiga.indexOf(c.id);
        return { id: c.id, s: pos >= 0 ? 1000 - pos : c.rep + rng.gauss(0, 7) };
      })
      .sort((x, y) => y.s - x.s)
      .map((x) => x.id);
    // quem passa a disputar a CONMEBOL precisa estar marcado como continental (elenco mantido, calendário de copa)
    for (const id of pool) w.clubs[id].continental = true;
    let i = 0;
    const take = (n: number) => {
      const r = pool.slice(i, i + n);
      i += n;
      return r;
    };
    const g = take(b.g);
    libGrupos.push(...g);
    libE2.push(...take(b.e2));
    libE1.push(...take(b.e1));
    const s = take(b.sul);
    if (b.sulGrupos) sulGrupos.push(...s);
    else sulPrimeira.push(...s);
  }
  // ajusta tamanhos: grupos = 28, e2 = 13, e1 = 6
  const ajustar = (lista: string[], n: number, overflow: string[]) => {
    while (lista.length > n) overflow.unshift(lista.pop()!);
  };
  ajustar(libGrupos, 28, libE2);
  ajustar(libE2, 13, libE1);
  libE1.length = Math.min(libE1.length, 6);
  while (libE1.length % 2 !== 0) libE1.pop();
  sulPrimeira.length = Math.min(sulPrimeira.length, 32);
  while (sulPrimeira.length % 2 !== 0) sulPrimeira.pop();

  // regionais
  const libProx = new Set([...libGrupos, ...libE2, ...libE1]);
  const pegar = (cotas: Record<string, number>, filtro: (id: string) => boolean): string[] => {
    const out: string[] = [];
    for (const [uf, n] of Object.entries(cotas)) {
      const cls = classificacaoEstadual(w, uf, ano).filter((t) => filtro(t) && !out.includes(t));
      out.push(...cls.slice(0, n));
    }
    return out;
  };
  const ne = pegar({ BA: 3, CE: 3, PE: 2, AL: 2, PB: 2, RN: 2, SE: 2, PI: 2, MA: 2 }, (t) => !libProx.has(t)).slice(0, 20);
  const sulse = pegar({ MG: 2, PR: 2, RJ: 2, RS: 2, SC: 2, SP: 2 }, (t) => !serieA.includes(t) && (serieB.includes(t) || serieC.includes(t))).slice(0, 12);
  const norte = pegar({ PA: 3, AM: 3, AC: 1, AP: 1, RO: 1, RR: 1, TO: 2 }, (t) => !serieA.includes(t)).slice(0, 12);
  const co = pegar({ DF: 3, GO: 3, MT: 3, MS: 2, ES: 1 }, (t) => !serieA.includes(t)).slice(0, 12);

  // base
  const comBase = Object.values(w.clubs).filter((c) => c.temBase && c.pais === 'BRA');
  const copinha = [...comBase].sort((a, b) => b.rep - a.rep).slice(0, 128).map((c) => c.id);
  while (copinha.length % 4 !== 0) copinha.pop();
  const sub20 = [...comBase].filter((c) => serieA.includes(c.id) || serieB.includes(c.id)).sort((a, b) => b.rep - a.rep).slice(0, 20).map((c) => c.id);

  // Supercopa e Recopa
  const campA = A?.campeao;
  const superA = campA ?? serieA[0];
  const superB = campCdb && campCdb !== superA ? campCdb : (A?.vice ?? serieA[1]);
  const recopa: [string, string] | null = campLib && campSul ? [campLib, campSul] : null;

  return {
    ano: prox,
    serieA,
    serieB,
    serieC,
    serieD: serieDf,
    cdb: { r1, r2, r3, r5 },
    lib: { e1: libE1, e2: libE2, grupos: libGrupos },
    sul: { primeira: sulPrimeira, grupos: sulGrupos },
    ne: ne.length >= 8 ? ne : [],
    sulse: sulse.length >= 4 ? sulse : [],
    norte: norte.length >= 8 ? norte : [],
    co: co.length >= 8 ? co : [],
    copinha,
    sub20: sub20.length >= 8 ? sub20 : [],
    supercopa: superA && superB ? [superA, superB] : null,
    recopa,
  };
}

/** Acesso e rebaixamento entre ligas estrangeiras do mesmo país (ex.: Premier League × Championship, 3 vagas). */
export function atualizarLigas(w: WorldState, ano: number): { sobem: string[]; caem: string[] } {
  const out = { sobem: [] as string[], caem: [] as string[] };
  const ligas = w.ligas ?? [];
  for (const l1 of ligas.filter((l) => l.nivel === 1)) {
    const l2 = ligas.find((l) => l.pais === l1.pais && l.nivel === 2);
    if (!l2) continue;
    const c1 = w.comps[`LIGA_${l1.id}-${ano}`];
    const c2 = w.comps[`LIGA_${l2.id}-${ano}`];
    if (!c1?.encerrada || !c2?.encerrada) continue;
    const t1 = groupStandings(w, c1, 0, 0).map((r) => r.time);
    const t2 = groupStandings(w, c2, 0, 0).map((r) => r.time);
    const n = Math.min(3, Math.floor(t1.length / 5), Math.floor(t2.length / 5));
    const caem = t1.slice(-n);
    const sobem = t2.slice(0, n);
    l1.times = [...l1.times.filter((t) => !caem.includes(t)), ...sobem];
    l2.times = [...l2.times.filter((t) => !sobem.includes(t)), ...caem];
    out.sobem.push(...sobem);
    out.caem.push(...caem);
  }
  return out;
}
