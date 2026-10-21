import { shiftToYear, weekday, ymd, type Day } from '../core/date';

/** Datas de referência em 2026; anos seguintes são deslocados para o mesmo dia da semana. */
export function d26(m: number, d: number): Day {
  return ymd(2026, m, d);
}

export function dy(ano: number, m: number, d: number): Day {
  return ano === 2026 ? ymd(2026, m, d) : shiftToYear(ymd(2026, m, d), ano);
}

export interface Periodo {
  inicio: Day;
  fim: Day;
}

export function isWorldCupYear(ano: number): boolean {
  return (ano - 2026) % 4 === 0;
}

export function isContinentalYear(ano: number): boolean {
  return (ano - 2028) % 4 === 0;
}

/** Datas FIFA do ano (sem a Copa). */
export function datasFifa(ano: number): Periodo[] {
  const base: [number, number, number, number][] = [
    [3, 23, 3, 31],
    [6, 1, 6, 9],
    [9, 21, 9, 29],
    [10, 5, 10, 13],
    [11, 9, 11, 17],
  ];
  return base.map(([m1, d1, m2, d2]) => ({ inicio: dy(ano, m1, d1), fim: dy(ano, m2, d2) }));
}

/** Copa do Mundo (anos de Copa) ou torneios continentais (2028, 2032…). */
export function periodoTorneioSelecoes(ano: number): Periodo | null {
  if (isWorldCupYear(ano)) return { inicio: dy(ano, 6, 11), fim: dy(ano, 7, 19) };
  if (isContinentalYear(ano)) return { inicio: dy(ano, 6, 14), fim: dy(ano, 7, 14) };
  return null;
}

/** Períodos em que o calendário de clubes pausa. */
export function pausasClubes(ano: number): Periodo[] {
  const p = [...datasFifa(ano)];
  if (isWorldCupYear(ano)) p.push({ inicio: dy(ano, 6, 10), fim: dy(ano, 7, 21) });
  return p;
}

export function emPausa(dia: Day, pausas: Periodo[]): boolean {
  return pausas.some((p) => dia >= p.inicio && dia <= p.fim);
}

/** Janelas de transferência do Brasil. */
export function janelas(ano: number): Periodo[] {
  return [
    { inicio: dy(ano, 1, 2), fim: dy(ano, 3, 3) },
    { inicio: dy(ano, 7, 20), fim: dy(ano, 9, 11) },
  ];
}

/** Lista dias com os dias da semana dados entre início e fim, fora das pausas. */
export function slots(inicio: Day, fim: Day, diasSemana: number[], pausas: Periodo[], excluir: Set<Day> = new Set()): Day[] {
  const out: Day[] = [];
  for (let d = inicio; d <= fim; d++) {
    if (!diasSemana.includes(weekday(d))) continue;
    if (emPausa(d, pausas) || excluir.has(d)) continue;
    out.push(d);
  }
  return out;
}

/**
 * Escolhe `n` datas espalhadas: primeiro os slots primários; se faltar, completa com secundários
 * (meio de semana) distribuídos uniformemente. Retorna em ordem crescente.
 */
export function escolherDatas(n: number, primarios: Day[], secundarios: Day[]): Day[] {
  if (primarios.length >= n) {
    // espalha uniformemente
    const out: Day[] = [];
    for (let i = 0; i < n; i++) out.push(primarios[Math.floor((i * primarios.length) / n)]);
    return out;
  }
  const faltam = n - primarios.length;
  const usados = new Set(primarios);
  const sec = secundarios.filter((d) => !usados.has(d) && !usados.has(d - 1) && !usados.has(d + 1));
  const extra: Day[] = [];
  for (let i = 0; i < faltam && sec.length; i++) {
    const idx = Math.floor(((i + 0.5) * sec.length) / faltam);
    const d = sec[Math.min(idx, sec.length - 1)];
    if (!extra.includes(d)) extra.push(d);
  }
  const out = [...primarios, ...extra].sort((a, b) => a - b);
  // se ainda faltar, acrescenta dias após o último
  while (out.length < n) out.push(out[out.length - 1] + 3);
  return out;
}

export const DOM = 0;
export const SEG = 1;
export const TER = 2;
export const QUA = 3;
export const QUI = 4;
export const SEX = 5;
export const SAB = 6;
