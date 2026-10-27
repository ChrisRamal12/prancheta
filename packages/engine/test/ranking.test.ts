import { describe, expect, it } from 'vitest';
import { createWorld, mundoSintetico, aplicarComando, simularDias, lancamentosRanking, pontosDoJogo, hashValue } from '../src/index';

describe('ranking por jogo', () => {
  it('cada jogo disputado do técnico humano vira um lançamento; leitura pura (não muda o estado)', () => {
    const w = createWorld(mundoSintetico(21));
    const clube = w.participantes.serieA[0];
    expect(aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'Tite', clube } }).ok).toBe(true);
    simularDias(w, 90);
    const coach = Object.values(w.coaches).find((c) => c.humano === 'u1')!;
    const antes = hashValue(w);
    const l = lancamentosRanking(w, coach);
    expect(hashValue(w)).toBe(antes);
    const jogos = l.filter((x) => x.r !== 'T');
    expect(jogos.length).toBeGreaterThan(5);
    expect(new Set(l.map((x) => x.id)).size).toBe(l.length);
    for (const x of jogos) {
      expect(x.pts).toBeGreaterThanOrEqual(0);
      expect(x.pts).toBeLessThanOrEqual(8);
      if (x.r === 'D') expect(x.pts).toBe(0);
      if (x.r === 'V') expect(x.pts).toBeGreaterThanOrEqual(3);
    }
    // jogos de outros clubes não entram
    const alheio = Object.values(w.fixtures).find((f) => f.res && f.casa !== clube && f.fora !== clube)!;
    expect(pontosDoJogo(w, alheio, clube)).toBeNull();
  });

  it('zebra vale mais que vitória sobre time mais fraco', () => {
    const w = createWorld(mundoSintetico(22));
    const f = Object.values(w.fixtures).find((x) => !w.comps[x.comp]?.base && !w.comps[x.comp]?.selecoes && w.clubs[x.casa] && w.clubs[x.fora])!;
    f.res = { gc: 1, gf: 0 } as typeof f.res;
    w.clubs[f.casa].rep = 50;
    w.clubs[f.fora].rep = 80;
    const zebra = pontosDoJogo(w, f, f.casa)!;
    w.clubs[f.fora].rep = 40;
    const normal = pontosDoJogo(w, f, f.casa)!;
    expect(zebra.r).toBe('V');
    expect(zebra.pts).toBeGreaterThan(normal.pts);
    expect(pontosDoJogo(w, f, f.fora)!.pts).toBe(0);
  });
});
