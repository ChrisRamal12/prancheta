import { describe, expect, it } from 'vitest';
import { roundRobin, crossRounds } from '../src/competition/schedule';
import { computeStandings } from '../src/competition/standings';
import type { Fixture, MatchResult } from '../src/types';

function res(gc: number, gf: number): MatchResult {
  return {
    gc,
    gf,
    publico: 0,
    renda: 0,
    gols: [],
    cartoes: [],
    lesoes: [],
    stats: { posse: [50, 50], chutes: [0, 0], noAlvo: [0, 0], xg: [0, 0], passes: [0, 0], passesCertos: [0, 0], desarmes: [0, 0], faltas: [0, 0], escanteios: [0, 0], impedimentos: [0, 0], defesas: [0, 0] },
    notas: {},
  };
}

describe('tabelas', () => {
  it('turno e returno: cada par se enfrenta 2x com mandos invertidos', () => {
    const times = Array.from({ length: 20 }, (_, i) => `t${i}`);
    const r = roundRobin(times, 2);
    expect(r.length).toBe(38);
    const jogos = r.flat();
    expect(jogos.length).toBe(380);
    expect(new Set(jogos.map(([a, b]) => `${a}-${b}`)).size).toBe(380);
    for (const round of r) expect(new Set(round.flat()).size).toBe(20);
  });
  it('número ímpar de times usa folga', () => {
    const r = roundRobin(['a', 'b', 'c', 'd', 'e'], 1);
    expect(r.length).toBe(5);
    expect(r.flat().length).toBe(10);
  });
  it('grupos cruzados', () => {
    expect(crossRounds(['a1', 'a2', 'a3'], ['b1', 'b2', 'b3']).flat().length).toBe(9);
  });
});

describe('classificação', () => {
  it('ordena por pontos, vitórias, saldo e gols', () => {
    const fx: Fixture[] = [
      { id: 'f1', comp: 'c', fase: 0, rodada: 1, dia: 0, casa: 'a', fora: 'b', res: res(2, 0) },
      { id: 'f2', comp: 'c', fase: 0, rodada: 1, dia: 0, casa: 'c', fora: 'd', res: res(1, 1) },
      { id: 'f3', comp: 'c', fase: 0, rodada: 2, dia: 0, casa: 'b', fora: 'c', res: res(3, 0) },
      { id: 'f4', comp: 'c', fase: 0, rodada: 2, dia: 0, casa: 'd', fora: 'a', res: res(0, 0) },
    ];
    const t = computeStandings(['a', 'b', 'c', 'd'], fx);
    expect(t[0].time).toBe('a');
    expect(t[0].pts).toBe(4);
    expect(t[1].time).toBe('b');
  });
});
