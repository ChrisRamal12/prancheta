import type { Lesao } from '../types';
import type { Rng } from '../core/rng';

const TIPOS: { tipo: string; min: number; max: number; peso: number }[] = [
  { tipo: 'Desconforto muscular', min: 3, max: 8, peso: 30 },
  { tipo: 'Contusão', min: 2, max: 10, peso: 20 },
  { tipo: 'Estiramento na coxa', min: 10, max: 25, peso: 16 },
  { tipo: 'Entorse no tornozelo', min: 7, max: 30, peso: 12 },
  { tipo: 'Lesão na panturrilha', min: 14, max: 35, peso: 8 },
  { tipo: 'Lesão muscular grau 2', min: 25, max: 50, peso: 6 },
  { tipo: 'Pubalgia', min: 20, max: 60, peso: 3 },
  { tipo: 'Fratura', min: 45, max: 100, peso: 2 },
  { tipo: 'Lesão no menisco', min: 40, max: 90, peso: 2 },
  { tipo: 'Ruptura do ligamento cruzado', min: 180, max: 270, peso: 1 },
];

/** Gera uma lesão; o nível do departamento médico (1-10) reduz a duração. */
export function gerarLesao(rng: Rng, nivelMedico: number, treino = false): Lesao {
  const pool = treino ? TIPOS.slice(0, 5) : TIPOS;
  const t = pool[rng.weightedIndex(pool.map((x) => x.peso))];
  const base = rng.int(t.min, t.max);
  const fator = 1.15 - nivelMedico * 0.035; // nível 10 → 0,80
  return { tipo: t.tipo, dias: Math.max(1, Math.round(base * fator)) };
}

/** Probabilidade diária de lesão em treino. */
export function chanceLesaoTreino(cond: number, nivelMedico: number, intensidade: number): number {
  return 0.0006 * intensidade * (1 + (100 - cond) / 50) * (1.3 - nivelMedico * 0.05);
}
