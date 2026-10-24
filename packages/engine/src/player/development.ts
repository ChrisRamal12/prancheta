import type { Club, Player, TreinoColetivo, TreinoIndividual, WorldState } from '../types';
import { fatorEvolucaoAtleta } from '../career/atleta-base';
import { A, N_ATTR } from '../types';
import { PESOS_VET, calcValor, ratingAt } from './attributes';
import { ageAt } from '../core/date';
import { clamp } from '../core/math';
import { rngFor, type Rng } from '../core/rng';

const FOCO: Record<TreinoIndividual, number[]> = {
  finalizacao: [A.FIN, A.CMP, A.CAB],
  passe: [A.PAS, A.VIS, A.CRU],
  fisico: [A.VEL, A.RES, A.FOR, A.AGI],
  defesa: [A.DES, A.MAR, A.POS],
  tecnica: [A.DRI, A.CON, A.AGI],
  goleiro: [A.REF, A.MAO, A.SAI],
  mental: [A.DEC, A.CMP, A.GAR, A.LID],
};

const COLETIVO: Record<TreinoColetivo, { attrs: number[]; dev: number; risco: number }> = {
  equilibrado: { attrs: [], dev: 1, risco: 1 },
  fisico: { attrs: [A.VEL, A.RES, A.FOR], dev: 1.03, risco: 1.35 },
  tatico: { attrs: [A.POS, A.DEC, A.MAR], dev: 1, risco: 0.9 },
  ataque: { attrs: [A.FIN, A.DRI, A.PAS], dev: 1, risco: 1 },
  defesa: { attrs: [A.DES, A.MAR, A.CAB], dev: 1, risco: 1 },
  bola_parada: { attrs: [A.CRU, A.CAB, A.FIN], dev: 0.98, risco: 0.85 },
  recuperacao: { attrs: [], dev: 0.85, risco: 0.6 },
};

export function riscoTreino(c: Club | undefined): number {
  return c ? COLETIVO[c.treino].risco : 1;
}

/** Fator de treino do clube (CT). Clubes estrangeiros: pela reputação. */
export function fatorCT(c: Club | undefined): number {
  if (!c) return 0.8;
  const nivel = c.pais === 'BRA' ? c.est.ct : clamp(Math.round(c.rep / 10), 3, 10);
  return 0.75 + nivel * 0.05;
}

const PHYS = new Set<number>([A.VEL, A.RES, A.AGI, A.FOR]);
const MENT = new Set<number>([A.DEC, A.VIS, A.LID, A.CMP, A.POS]);

/** Aplica variação de overall distribuída nos atributos. */
function aplicarDelta(p: Player, delta: number, rng: Rng, foco: number[], coletivo: number[]): void {
  const w = PESOS_VET[p.pos];
  const antes = ratingAt(p.a, p.pos);
  const pesos: number[] = new Array(N_ATTR).fill(0);
  let tot = 0;
  for (let i = 0; i < N_ATTR; i++) {
    let x = w[i] > 0 ? w[i] : 0.02;
    if (foco.includes(i)) x *= delta > 0 ? 2.2 : 1;
    if (coletivo.includes(i)) x *= delta > 0 ? 1.4 : 1;
    if (delta < 0) {
      if (PHYS.has(i)) x *= 2;
      if (MENT.has(i)) x *= 0.3;
    }
    x *= rng.range(0.5, 1.5);
    pesos[i] = x;
    tot += x;
  }
  // ajusta para que a variação de overall seja ~delta
  let wsum = 0;
  for (let i = 0; i < N_ATTR; i++) wsum += (pesos[i] / tot) * w[i];
  const escala = wsum > 0 ? delta / wsum : 0;
  for (let i = 0; i < N_ATTR; i++) {
    const inc = (pesos[i] / tot) * escala;
    p.a[i] = clamp(p.a[i] + inc, 1, 99);
  }
  // atributos de linha de goleiros/vice-versa não evoluem
  void antes;
  for (let i = 0; i < N_ATTR; i++) p.a[i] = Math.round(p.a[i] * 100) / 100;
}

/** Evolução mensal de um jogador. */
export function evoluirJogador(w: WorldState, p: Player, rng: Rng, fatorGlobal = 1): void {
  if (p.aposentado) return;
  const idade = ageAt(p.nasc, w.dia);
  const ovr = ratingAt(p.a, p.pos);
  const club = p.clube ? w.clubs[p.clube] : undefined;
  const ct = fatorCT(club);
  const prof = 0.8 + p.pers.prof / 50;
  const minutos = 0.55 + clamp(p.ritmo, 0, 100) / 220;
  const col = club ? COLETIVO[club.treino] : COLETIVO.equilibrado;
  const foco = p.treino ? FOCO[p.treino] : [];
  let delta = 0;
  const gap = p.pot - ovr;
  if (idade <= 27 && gap > 0) {
    const k = idade <= 18 ? 0.05 : idade <= 21 ? 0.045 : idade <= 23 ? 0.035 : idade <= 25 ? 0.022 : 0.012;
    delta = gap * k * ct * prof * minutos * col.dev * fatorGlobal;
    if (p.base && !club?.temBase) delta *= 0.7;
    if (p.confTec !== undefined) delta *= fatorEvolucaoAtleta(w, p.id);
  }
  if (idade >= 30) {
    const queda = (idade - 29) * 0.055 * (1.25 - p.pers.prof / 40);
    delta -= queda * rng.range(0.6, 1.4);
  }
  if (p.lesao && p.lesao.dias > 30) delta -= 0.1;
  delta += rng.gauss(0, 0.12);
  if (delta !== 0) aplicarDelta(p, delta, rng, foco, col.attrs);
  // potencial oscila levemente nos jovens
  if (idade <= 22) p.pot = clamp(Math.round((p.pot + rng.gauss(0, 0.25)) * 100) / 100, 20, 97);
  if (ratingAt(p.a, p.pos) > p.pot) p.pot = Math.round(ratingAt(p.a, p.pos) * 100) / 100;
  p.valor = calcValor(p, w.dia);
}

/** Média de overall dos 300 melhores jogadores profissionais em atividade. */
export function mediaTop(w: WorldState, n = 300): number {
  const ovrs: number[] = [];
  for (const p of Object.values(w.players)) if (!p.aposentado && !p.base) ovrs.push(ratingAt(p.a, p.pos));
  ovrs.sort((a, b) => b - a);
  const top = ovrs.slice(0, n);
  return top.length ? top.reduce((a, b) => a + b, 0) / top.length : 0;
}

export function evolucaoMensal(w: WorldState): void {
  const rng = rngFor(w.seed, 'evolucao', w.dia);
  // realimentação: se a elite do mundo fica acima/abaixo da referência inicial, o crescimento se ajusta
  const atual = mediaTop(w);
  if (w.refTop === undefined) w.refTop = Math.round(atual * 100) / 100;
  const fator = clamp(1 - (atual - w.refTop) * 0.2, 0.3, 1.3);
  for (const p of Object.values(w.players)) evoluirJogador(w, p, rng, fator);
}

/** Atualização diária: condição física, ritmo, lesões, moral. */
export function atualizacaoDiaria(w: WorldState, rng: Rng): void {
  for (const p of Object.values(w.players)) {
    if (p.aposentado) continue;
    const club = p.clube ? w.clubs[p.clube] : undefined;
    const med = club ? (club.pais === 'BRA' ? club.est.medico : 6) : 4;
    if (p.lesao) {
      p.lesao.dias -= 1 + (rng.chance(med * 0.03) ? 1 : 0);
      if (p.lesao.dias <= 0) {
        delete p.lesao;
        p.cond = Math.min(p.cond, 75);
        p.ritmo = Math.min(p.ritmo, 45);
      }
      continue;
    }
    // ~6,5 por dia num clube médio: quem joga 90 minutos (≈ 74) volta a ~93% em 3 dias e inteiro em 4
    // jovem recupera mais rápido; depois dos 29 cada ano a mais pesa
    const idade = ageAt(p.nasc, w.dia);
    const fIdade = 1 + Math.max(0, 24 - idade) * 0.025 - Math.max(0, idade - 29) * 0.045;
    const recup = (3.6 + med * 0.25 + (club?.treino === 'recuperacao' ? 2.5 : 0) + (club ? club.est.ct * 0.12 : 0)) * Math.max(0.55, fIdade);
    p.cond = Math.min(100, p.cond + recup);
    if (p.ritmo > 35) p.ritmo -= 0.35;
    p.moral += (62 - p.moral) * 0.01;
  }
}

export { COLETIVO, FOCO };
