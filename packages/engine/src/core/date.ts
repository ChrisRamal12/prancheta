/**
 * Datas como inteiros: dias desde 01/01/2026 (dia 0). Sem objetos Date (determinismo).
 * Algoritmo civil de Howard Hinnant.
 */
export type Day = number;

function daysFromCivil(y: number, m: number, d: number): number {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

const EPOCH = daysFromCivil(2026, 1, 1);

export function ymd(y: number, m: number, d: number): Day {
  return daysFromCivil(y, m, d) - EPOCH;
}

export function toCivil(day: Day): { y: number; m: number; d: number } {
  const z = day + EPOCH + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return { y, m, d };
}

/** 0 = domingo ... 6 = sábado. 01/01/2026 foi quinta-feira (4). */
export function weekday(day: Day): number {
  return (((day + 4) % 7) + 7) % 7;
}

export function yearOf(day: Day): number {
  return toCivil(day).y;
}

export function monthOf(day: Day): number {
  return toCivil(day).m;
}

/** Converte 'AAAA-MM-DD' em Day. */
export function parseISO(s: string): Day {
  const [y, m, d] = s.split('-').map((x) => parseInt(x, 10));
  return ymd(y, m, d || 1);
}

export function toISO(day: Day): string {
  const { y, m, d } = toCivil(day);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function fmtDate(day: Day, opts: { ano?: boolean; semana?: boolean } = {}): string {
  const { y, m, d } = toCivil(day);
  let s = `${String(d).padStart(2, '0')}/${MESES[m - 1]}`;
  if (opts.ano !== false) s += `/${y}`;
  if (opts.semana) s = `${DIAS_SEMANA[weekday(day)]}, ${s}`;
  return s;
}

export function fmtMonth(day: Day): string {
  const { y, m } = toCivil(day);
  return `${MESES_LONGOS[m - 1]} de ${y}`;
}

export function ageAt(birth: Day, day: Day): number {
  const b = toCivil(birth);
  const t = toCivil(day);
  let a = t.y - b.y;
  if (t.m < b.m || (t.m === b.m && t.d < b.d)) a--;
  return a;
}

export function isFirstOfMonth(day: Day): boolean {
  return toCivil(day).d === 1;
}

/** Desloca uma data de 2026 para o mesmo dia da semana mais próximo no ano alvo. */
export function shiftToYear(day2026: Day, year: number): Day {
  const { m, d } = toCivil(day2026);
  const dd = m === 2 && d === 29 ? 28 : d;
  const base = ymd(year, m, dd);
  const wantWd = weekday(day2026);
  let diff = wantWd - weekday(base);
  if (diff > 3) diff -= 7;
  if (diff < -3) diff += 7;
  return base + diff;
}
