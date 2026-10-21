/** Geração de tabelas (método do círculo) e confrontos entre grupos. */

export type Pairing = [string, string]; // [mandante, visitante]

/** Turno único pelo método do círculo; alterna mandos. Retorna lista de rodadas. */
export function roundRobin(times: string[], turnos: 1 | 2 = 1): Pairing[][] {
  const t = [...times];
  if (t.length % 2 === 1) t.push('__folga__');
  const n = t.length;
  const rounds: Pairing[][] = [];
  const fixed = t[0];
  let rot = t.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const arr = [fixed, ...rot];
    const round: Pairing[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a === '__folga__' || b === '__folga__') continue;
      // alterna mando para equilibrar
      const swap = i === 0 ? r % 2 === 1 : (r + i) % 2 === 1;
      round.push(swap ? [b, a] : [a, b]);
    }
    rounds.push(round);
    rot = [rot[rot.length - 1], ...rot.slice(0, rot.length - 1)];
  }
  if (turnos === 2) {
    const volta = rounds.map((r) => r.map(([a, b]) => [b, a] as Pairing));
    return [...rounds, ...volta];
  }
  return rounds;
}

/** Cada time de A enfrenta cada time de B uma vez (|A| rodadas se |A| = |B|). */
export function crossRounds(a: string[], b: string[], mandoAlternado = true): Pairing[][] {
  const n = Math.max(a.length, b.length);
  const rounds: Pairing[][] = [];
  for (let r = 0; r < n; r++) {
    const round: Pairing[] = [];
    for (let i = 0; i < a.length; i++) {
      const j = (i + r) % n;
      if (j >= b.length) continue;
      const home = mandoAlternado ? (i + r) % 2 === 0 : true;
      round.push(home ? [a[i], b[j]] : [b[j], a[i]]);
    }
    rounds.push(round);
  }
  return rounds;
}
