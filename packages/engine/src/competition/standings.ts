import type { Fixture, StandingRow } from '../types';
import { hashString } from '../core/rng';

export function emptyRow(time: string): StandingRow {
  return { time, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0, cv: 0, ca: 0 };
}

/** Calcula a classificação de um conjunto de times a partir dos jogos disputados. */
export function computeStandings(times: string[], fixtures: Fixture[], salt = ''): StandingRow[] {
  const rows: Record<string, StandingRow> = {};
  for (const t of times) rows[t] = emptyRow(t);
  for (const f of fixtures) {
    if (!f.res) continue;
    const h = rows[f.casa];
    const a = rows[f.fora];
    if (!h || !a) continue;
    const { gc, gf } = f.res;
    h.j++;
    a.j++;
    h.gp += gc;
    h.gc += gf;
    a.gp += gf;
    a.gc += gc;
    if (gc > gf) {
      h.v++;
      h.pts += 3;
      a.d++;
    } else if (gc < gf) {
      a.v++;
      a.pts += 3;
      h.d++;
    } else {
      h.e++;
      a.e++;
      h.pts++;
      a.pts++;
    }
    for (const c of f.res.cartoes) {
      const r = c.time === 0 ? h : a;
      if (c.vermelho) r.cv++;
      else r.ca++;
    }
  }
  const list = Object.values(rows);
  list.sort((x, y) => compareRows(x, y, fixtures, salt));
  return list;
}

function h2h(x: string, y: string, fixtures: Fixture[]): number {
  let px = 0;
  let py = 0;
  for (const f of fixtures) {
    if (!f.res) continue;
    if (f.casa === x && f.fora === y) {
      if (f.res.gc > f.res.gf) px += 3;
      else if (f.res.gc < f.res.gf) py += 3;
      else {
        px++;
        py++;
      }
    } else if (f.casa === y && f.fora === x) {
      if (f.res.gc > f.res.gf) py += 3;
      else if (f.res.gc < f.res.gf) px += 3;
      else {
        px++;
        py++;
      }
    }
  }
  return py - px;
}

/** Critérios CBF: pontos, vitórias, saldo, gols pró, confronto direto, menos vermelhos, menos amarelos, sorteio. */
export function compareRows(x: StandingRow, y: StandingRow, fixtures: Fixture[], salt = ''): number {
  if (y.pts !== x.pts) return y.pts - x.pts;
  if (y.v !== x.v) return y.v - x.v;
  const sx = x.gp - x.gc;
  const sy = y.gp - y.gc;
  if (sy !== sx) return sy - sx;
  if (y.gp !== x.gp) return y.gp - x.gp;
  const d = h2h(x.time, y.time, fixtures);
  if (d !== 0) return d;
  if (x.cv !== y.cv) return x.cv - y.cv;
  if (x.ca !== y.ca) return x.ca - y.ca;
  return hashString(salt + x.time) - hashString(salt + y.time);
}

/** Ordena linhas de grupos diferentes (ex.: melhores terceiros). */
export function compareCampaign(x: StandingRow, y: StandingRow): number {
  const ppx = x.j ? x.pts / x.j : 0;
  const ppy = y.j ? y.pts / y.j : 0;
  if (ppy !== ppx) return ppy - ppx;
  const sx = x.gp - x.gc;
  const sy = y.gp - y.gc;
  if (sy !== sx) return sy - sx;
  if (y.gp !== x.gp) return y.gp - x.gp;
  return hashString(x.time) - hashString(y.time);
}
