import { describe, expect, it } from 'vitest';
import { Rng, hashString } from '../src/core/rng';
import { ymd, toCivil, weekday, ageAt, shiftToYear, toISO, parseISO } from '../src/core/date';
import { dexp, dlog, dpow } from '../src/core/math';

describe('rng', () => {
  it('é determinístico por seed', () => {
    const a = new Rng(123);
    const b = new Rng(123);
    for (let i = 0; i < 100; i++) expect(a.nextU32()).toBe(b.nextU32());
  });
  it('fork é reproduzível', () => {
    const a = new Rng('x').fork('k');
    const b = new Rng('x').fork('k');
    expect(a.next()).toBe(b.next());
  });
  it('int fica no intervalo', () => {
    const r = new Rng(1);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(3, 7);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(7);
    }
  });
  it('hashString estável', () => {
    expect(hashString('flamengo')).toBe(hashString('flamengo'));
    expect(hashString('a')).not.toBe(hashString('b'));
  });
});

describe('datas', () => {
  it('01/01/2026 é o dia 0 e quinta-feira', () => {
    expect(ymd(2026, 1, 1)).toBe(0);
    expect(weekday(0)).toBe(4);
  });
  it('ida e volta civil', () => {
    for (const d of [-20000, -1, 0, 59, 365, 4000, 9000]) {
      const c = toCivil(d);
      expect(ymd(c.y, c.m, c.d)).toBe(d);
    }
    expect(toISO(parseISO('2026-06-11'))).toBe('2026-06-11');
  });
  it('idade', () => {
    expect(ageAt(ymd(2000, 6, 15), ymd(2026, 6, 14))).toBe(25);
    expect(ageAt(ymd(2000, 6, 15), ymd(2026, 6, 15))).toBe(26);
  });
  it('desloca para o mesmo dia da semana em outro ano', () => {
    const d = ymd(2026, 1, 28);
    expect(weekday(shiftToYear(d, 2027))).toBe(weekday(d));
  });
});

describe('matemática determinística', () => {
  it('aproxima exp/log/pow', () => {
    expect(Math.abs(dexp(1) - Math.E)).toBeLessThan(1e-12);
    expect(Math.abs(dlog(10) - Math.log(10))).toBeLessThan(1e-12);
    expect(Math.abs(dpow(10, -0.5) - Math.pow(10, -0.5))).toBeLessThan(1e-12);
  });
});
