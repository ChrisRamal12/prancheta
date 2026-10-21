/**
 * Matemática determinística: só + - * / sqrt floor (idênticos em todas as engines JS).
 * Math.exp/log/pow podem variar no último bit entre navegadores — por isso as versões próprias.
 */

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const LN2 = 0.6931471805599453;

/** e^x determinístico (redução por ln2 + série de Taylor de 14 termos). */
export function dexp(x: number): number {
  if (x > 700) x = 700;
  if (x < -700) return 0;
  const k = Math.round(x / LN2);
  const r = x - k * LN2;
  let term = 1;
  let sum = 1;
  for (let i = 1; i < 15; i++) {
    term = (term * r) / i;
    sum += term;
  }
  let p = 1;
  let base = k >= 0 ? 2 : 0.5;
  let n = k >= 0 ? k : -k;
  while (n > 0) {
    if (n & 1) p *= base;
    base *= base;
    n >>= 1;
  }
  return sum * p;
}

/** ln(x) determinístico (redução a [1,2) + série atanh). */
export function dlog(x: number): number {
  if (x <= 0) return -700;
  let k = 0;
  while (x >= 2) {
    x /= 2;
    k++;
  }
  while (x < 1) {
    x *= 2;
    k--;
  }
  const y = (x - 1) / (x + 1);
  const y2 = y * y;
  let term = y;
  let sum = 0;
  for (let i = 1; i < 40; i += 2) {
    sum += term / i;
    term *= y2;
  }
  return 2 * sum + k * LN2;
}

export function dpow(base: number, exp: number): number {
  if (base <= 0) return 0;
  return dexp(exp * dlog(base));
}

/** Logística 1/(1+e^-x). */
export function sigmoid(x: number): number {
  return 1 / (1 + dexp(-x));
}

export function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

export function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

/** Arredonda valores monetários para múltiplos "bonitos". */
export function niceMoney(x: number): number {
  if (x <= 0) return 0;
  const steps = [1_000, 5_000, 10_000, 50_000, 100_000, 250_000, 500_000];
  let step = 500;
  for (const s of steps) if (x >= s * 20) step = s;
  return Math.round(x / step) * step;
}

export function sum(arr: readonly number[]): number {
  let s = 0;
  for (const v of arr) s += v;
  return s;
}

export function avg(arr: readonly number[]): number {
  return arr.length ? sum(arr) / arr.length : 0;
}
