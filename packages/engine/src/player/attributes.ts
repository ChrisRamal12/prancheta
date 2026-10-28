import { A, N_ATTR, type Player, type Pos } from '../types';
import { clamp, dexp } from '../core/math';
import type { Rng } from '../core/rng';
import { ageAt, type Day } from '../core/date';

type W = Partial<Record<keyof typeof A, number>>;

/** Pesos de cada atributo no overall por posição (somam 1). */
const PESOS: Record<Pos, W> = {
  GOL: { REF: 0.3, MAO: 0.2, SAI: 0.15, POS: 0.1, DEC: 0.08, AGI: 0.07, CMP: 0.05, PAS: 0.05 },
  ZAG: { DES: 0.17, MAR: 0.17, CAB: 0.14, POS: 0.14, FOR: 0.1, VEL: 0.06, DEC: 0.07, CMP: 0.05, PAS: 0.05, GAR: 0.05 },
  LD: { VEL: 0.14, CRU: 0.12, DES: 0.12, MAR: 0.1, RES: 0.1, PAS: 0.1, DRI: 0.07, POS: 0.08, AGI: 0.07, DEC: 0.05, CON: 0.05 },
  LE: { VEL: 0.14, CRU: 0.12, DES: 0.12, MAR: 0.1, RES: 0.1, PAS: 0.1, DRI: 0.07, POS: 0.08, AGI: 0.07, DEC: 0.05, CON: 0.05 },
  VOL: { DES: 0.16, MAR: 0.12, PAS: 0.14, POS: 0.13, DEC: 0.1, RES: 0.08, FOR: 0.08, GAR: 0.07, VIS: 0.06, CMP: 0.06 },
  MC: { PAS: 0.18, VIS: 0.12, DEC: 0.12, CON: 0.12, RES: 0.09, DES: 0.08, POS: 0.07, DRI: 0.07, CMP: 0.08, FIN: 0.04, GAR: 0.03 },
  MEI: { PAS: 0.16, VIS: 0.16, CON: 0.15, DRI: 0.13, DEC: 0.1, FIN: 0.1, CMP: 0.08, AGI: 0.07, VEL: 0.05 },
  PD: { VEL: 0.17, DRI: 0.17, CRU: 0.1, CON: 0.12, FIN: 0.12, AGI: 0.1, PAS: 0.08, DEC: 0.06, VIS: 0.04, CMP: 0.04 },
  PE: { VEL: 0.17, DRI: 0.17, CRU: 0.1, CON: 0.12, FIN: 0.12, AGI: 0.1, PAS: 0.08, DEC: 0.06, VIS: 0.04, CMP: 0.04 },
  ATA: { FIN: 0.25, CAB: 0.12, CMP: 0.12, POS: 0.12, CON: 0.1, VEL: 0.09, FOR: 0.08, DRI: 0.06, AGI: 0.06 },
};

/** Pesos como vetores densos para velocidade. */
export const PESOS_VET: Record<Pos, number[]> = Object.fromEntries(
  (Object.keys(PESOS) as Pos[]).map((p) => {
    const v = new Array<number>(N_ATTR).fill(0);
    for (const [k, w] of Object.entries(PESOS[p])) v[A[k as keyof typeof A]] = w as number;
    return [p, v];
  }),
) as Record<Pos, number[]>;

/** Posições "vizinhas" e penalidade de adaptação. */
const VIZINHAS: Record<Pos, Pos[]> = {
  GOL: [],
  ZAG: ['VOL', 'LD', 'LE'],
  LD: ['LE', 'PD', 'ZAG'],
  LE: ['LD', 'PE', 'ZAG'],
  VOL: ['MC', 'ZAG'],
  MC: ['VOL', 'MEI'],
  MEI: ['MC', 'PD', 'PE', 'ATA'],
  PD: ['PE', 'MEI', 'ATA', 'LD'],
  PE: ['PD', 'MEI', 'ATA', 'LE'],
  ATA: ['PD', 'PE', 'MEI'],
};

export function ratingAt(a: readonly number[], pos: Pos): number {
  const w = PESOS_VET[pos];
  let s = 0;
  for (let i = 0; i < N_ATTR; i++) s += a[i] * w[i];
  return s;
}

/** Penalidade por jogar fora da posição de origem (1 na posição, 0,97 na secundária, 0,9 na vizinha…). */
export function fatorPosicao(origem: Pos, secundarias: readonly Pos[], pos: Pos): number {
  if (pos === origem) return 1;
  if (secundarias.includes(pos)) return 0.97;
  if (pos === 'GOL' || origem === 'GOL') return 0.4;
  if (VIZINHAS[origem].includes(pos)) return 0.9;
  return 0.75;
}

/** Overall do jogador na posição (com penalidade se fora de posição). */
export function overallAt(p: Player, pos: Pos): number {
  return ratingAt(p.a, pos) * fatorPosicao(p.pos, p.posSec, pos);
}

/**
 * Fator de rendimento do dia: condição física, moral e forma, com os mesmos pesos da partida
 * (match/engine.ts, refreshF), normalizado para 1 com o jogador descansado, moral e forma normais.
 * Lesionado não joga (0).
 */
export function fatorRendimento(p: Player): number {
  if (p.lesao) return 0;
  const c = 0.72 + 0.28 * (p.cond / 100);
  const m = 0.95 + 0.1 * (p.moral / 100);
  const fo = 0.97 + 0.06 * (p.forma / 100);
  return c * m * fo;
}

/** Rendimento atual na posição: overall na posição × fator do dia. */
export function rendimentoAt(p: Player, pos: Pos = p.pos): number {
  return Math.round(overallAt(p, pos) * fatorRendimento(p));
}

export function overall(p: Player): number {
  return Math.round(ratingAt(p.a, p.pos));
}

export function idade(p: Player, dia: Day): number {
  return ageAt(p.nasc, dia);
}

/** Valor de mercado em R$. */
export function calcValor(p: Player, dia: Day): number {
  const ovr = ratingAt(p.a, p.pos);
  const age = ageAt(p.nasc, dia);
  let v = 30_000 * dexp((ovr - 40) * 0.19);
  if (age <= 21) v *= 1 + clamp(p.pot - ovr, 0, 30) / 18;
  else if (age <= 24) v *= 1 + clamp(p.pot - ovr, 0, 20) / 30;
  else if (age <= 27) v *= 1;
  else if (age <= 29) v *= 0.85;
  else if (age <= 31) v *= 0.6;
  else if (age <= 33) v *= 0.35;
  else v *= 0.15;
  const restante = p.contrato.fim - dia;
  if (p.clube && restante < 180) v *= 0.45;
  else if (p.clube && restante < 365) v *= 0.7;
  if (p.lesao && p.lesao.dias > 60) v *= 0.8;
  if (p.base) v *= 0.6;
  return roundValor(v);
}

export function roundValor(v: number): number {
  if (v < 100_000) return Math.round(v / 5_000) * 5_000;
  if (v < 1_000_000) return Math.round(v / 25_000) * 25_000;
  if (v < 10_000_000) return Math.round(v / 100_000) * 100_000;
  return Math.round(v / 500_000) * 500_000;
}

/** Salário "justo" mensal (R$) para um jogador num clube de dada reputação. */
export function salarioJusto(p: Player, dia: Day, repClube: number): number {
  const ovr = ratingAt(p.a, p.pos);
  const age = ageAt(p.nasc, dia);
  let s = 1_500 * dexp((ovr - 40) * 0.135);
  if (age >= 30) s *= 1.1; // veteranos cobram pela experiência
  if (age <= 20) s *= 0.55;
  s *= 0.55 + repClube / 110;
  if (p.base) s = Math.min(s, 6_000);
  return Math.max(1_621, roundSalario(s));
}

export function roundSalario(s: number): number {
  if (s < 10_000) return Math.round(s / 100) * 100;
  if (s < 100_000) return Math.round(s / 1_000) * 1_000;
  return Math.round(s / 5_000) * 5_000;
}

/**
 * Gera vetor de atributos cujo overall na posição fica próximo de `alvo`.
 * Os atributos-chave da posição sobem e os irrelevantes caem.
 */
export function gerarAtributos(rng: Rng, pos: Pos, alvo: number): number[] {
  const w = PESOS_VET[pos];
  const a = new Array<number>(N_ATTR);
  for (let i = 0; i < N_ATTR; i++) {
    const relevancia = w[i] > 0 ? 1 : 0;
    const base = relevancia ? alvo + rng.gauss(0, 6) : alvo - 14 + rng.gauss(0, 9);
    a[i] = base;
  }
  // goleiros: atributos de linha baixos; linha: atributos de goleiro baixos
  if (pos === 'GOL') {
    for (const i of [A.FIN, A.DRI, A.CRU, A.CAB, A.DES, A.MAR]) a[i] = alvo - 30 + rng.gauss(0, 8);
  } else {
    for (const i of [A.REF, A.MAO, A.SAI]) a[i] = 8 + rng.int(0, 14);
  }
  // corrige para atingir o alvo exatamente na posição
  for (let iter = 0; iter < 4; iter++) {
    const r = ratingAt(a, pos);
    const diff = alvo - r;
    for (let i = 0; i < N_ATTR; i++) if (w[i] > 0) a[i] += diff;
  }
  for (let i = 0; i < N_ATTR; i++) a[i] = Math.round(clamp(a[i], 5, 99));
  return a;
}

/** Ajusta atributos de um jogador para mudar o overall em `delta`, priorizando os da posição. */
export function ajustarOverall(p: Player, delta: number, rng?: Rng): void {
  const w = PESOS_VET[p.pos];
  for (let i = 0; i < N_ATTR; i++) {
    if (w[i] > 0 || (rng && rng.chance(0.15))) {
      const jitter = rng ? rng.range(0.6, 1.4) : 1;
      p.a[i] = clamp(p.a[i] + delta * jitter * (w[i] > 0 ? 1 : 0.5), 5, 99);
    }
  }
}

export function arredondarAtributos(p: Player): void {
  for (let i = 0; i < N_ATTR; i++) p.a[i] = Math.round(clamp(p.a[i], 1, 99) * 10) / 10;
}

/** Melhor posição secundária plausível pela estrutura de atributos. */
export function posicoesSecundarias(a: readonly number[], principal: Pos): Pos[] {
  const r0 = ratingAt(a, principal);
  return VIZINHAS[principal].filter((p) => ratingAt(a, p) >= r0 - 4).slice(0, 2);
}

export function nivelTexto(ovr: number): string {
  if (ovr >= 85) return 'Craque mundial';
  if (ovr >= 78) return 'Estrela';
  if (ovr >= 72) return 'Titular de Série A';
  if (ovr >= 66) return 'Bom jogador';
  if (ovr >= 60) return 'Regular';
  if (ovr >= 52) return 'Limitado';
  return 'Fraco';
}
