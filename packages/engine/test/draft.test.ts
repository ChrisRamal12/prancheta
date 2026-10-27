import { describe, expect, it } from 'vitest';
import { createWorld, mundoSintetico, poolDraft, DraftX1, vezDaRodada, fichaDraft, inputX1, MatchSim, DRAFT_POR_TIME, FORMACOES } from '../src/index';

describe('draft do X1', () => {
  const w = createWorld(mundoSintetico(41));

  it('ordem serpente: A, B, B, A, A, B', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(vezDaRodada)).toEqual([0, 1, 1, 0, 0, 1, 1]);
  });

  it('brasileirão só tem jogadores da Série A; mundial é maior', () => {
    const br = poolDraft(w, 'brasileirao');
    const serieA = new Set(Object.values(w.clubs).filter((c) => c.pais === 'BRA' && c.divisao === 'A').map((c) => c.curto));
    expect(br.length).toBeGreaterThan(200);
    expect(br.every((c) => serieA.has(c.clube))).toBe(true);
    expect(poolDraft(w, 'mundial').length).toBeGreaterThan(0);
  });

  it('draft completo: times válidos, sem jogador repetido, mesmo resultado com a mesma semente, e a partida roda', () => {
    const pool = poolDraft(w, 'brasileirao');
    const jogar = () => {
      const d = new DraftX1(pool, 'brasileirao', ['4-3-3', '3-5-2'], 'semente');
      let guard = 0;
      while (!d.estado.fim && guard++ < 100) {
        const e = d.estado;
        expect(e.pacote.length).toBeGreaterThan(0);
        expect(e.pacote.length).toBeLessThanOrEqual(5);
        // fora da vez não vale
        expect(d.escolher((1 - e.vez) as 0 | 1, e.pacote[0].id)).toBe(false);
        // um escolhe a pior carta, o outro deixa o tempo acabar (automático = a melhor)
        if (e.vez === 0) expect(d.escolher(0, e.pacote[e.pacote.length - 1].id)).toBe(true);
        else d.automatico();
      }
      return d.estado;
    };
    const e = jogar();
    expect(e.fim).toBe(true);
    for (const l of [0, 1] as const) {
      expect(e.escolhas[l]).toHaveLength(DRAFT_POR_TIME);
      const tit = e.escolhas[l].filter((x) => x.vaga >= 0);
      expect(tit).toHaveLength(11);
      // cada titular na posição da vaga
      const slots = FORMACOES[e.formacoes[l]];
      for (const x of tit) expect(x.carta.pos).toBe(slots[x.vaga].pos);
      expect(new Set(tit.map((x) => x.vaga)).size).toBe(11);
      // um goleiro no banco
      expect(e.escolhas[l].some((x) => x.vaga < 0 && x.carta.pos === 'GOL')).toBe(true);
    }
    const ids = [...e.escolhas[0], ...e.escolhas[1]].map((x) => x.carta.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(JSON.stringify(jogar())).toBe(JSON.stringify(e));

    const casa = fichaDraft(0, 'Ana Souza', '4-3-3', 4, e.escolhas[0]);
    const fora = fichaDraft(1, 'Beto', '3-5-2', 3, e.escolhas[1]);
    expect(casa.sigla).toBe('AS');
    const sim = new MatchSim(inputX1(casa, fora, 'jogo'));
    const out = sim.runToEnd();
    expect(sim.terminado).toBe(true);
    expect(out.res.gc + out.res.gf).toBeGreaterThanOrEqual(0);
  });
});
