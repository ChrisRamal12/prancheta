import { describe, expect, it } from 'vitest';
import { MatchSim, simularPartida } from '../src/match/engine';
import { inputSintetico, timeSintetico } from './helpers';

describe('motor de partida', () => {
  const a = timeSintetico('casa', 70).sheet;
  const b = timeSintetico('fora', 70).sheet;

  it('é determinístico por seed', () => {
    const r1 = simularPartida(inputSintetico(a, b, 's1'));
    const r2 = simularPartida(inputSintetico(a, b, 's1'));
    expect(r1.res.gc).toBe(r2.res.gc);
    expect(r1.res.gf).toBe(r2.res.gf);
    expect(JSON.stringify(r1.res.stats)).toBe(JSON.stringify(r2.res.stats));
  });

  it('gravar eventos não altera o resultado', () => {
    const r1 = simularPartida(inputSintetico(a, b, 's2', false));
    const r2 = simularPartida(inputSintetico(a, b, 's2', true));
    expect(r1.res.gc).toBe(r2.res.gc);
    expect(r1.res.gf).toBe(r2.res.gf);
    expect(r2.eventos.length).toBeGreaterThan(300);
  });

  it('comandos ao vivo são reproduzíveis pelo passo', () => {
    const input = inputSintetico(a, b, 's3', true);
    const ao = new MatchSim(input);
    for (let i = 0; i < 400; i++) ao.step();
    const sai = input.casa.escalacao.titulares[10];
    const entra = input.casa.escalacao.reservas[7];
    const tc = ao.comando({ tipo: 'sub', time: 0, sai, entra });
    const tc2 = ao.comando({ tipo: 'tatica', time: 0, tatica: { mentalidade: 5 } });
    const out1 = ao.runToEnd();
    const replay = new MatchSim(inputSintetico(a, b, 's3', true), [tc, tc2]).runToEnd();
    expect(replay.res.gc).toBe(out1.res.gc);
    expect(replay.res.gf).toBe(out1.res.gf);
    expect(replay.eventos.length).toBe(out1.eventos.length);
    expect(replay.participantes[0]).toContain(entra);
  });

  it('média de gols e vantagem de mando plausíveis', () => {
    let gols = 0;
    let vc = 0;
    let vf = 0;
    const N = 300;
    for (let i = 0; i < N; i++) {
      const r = simularPartida(inputSintetico(a, b, 'm' + i)).res;
      gols += r.gc + r.gf;
      if (r.gc > r.gf) vc++;
      else if (r.gf > r.gc) vf++;
    }
    expect(gols / N).toBeGreaterThan(1.8);
    expect(gols / N).toBeLessThan(3.4);
    expect(vc).toBeGreaterThan(vf);
  });

  it('jogo decisivo empatado vai aos pênaltis', () => {
    let testou = false;
    for (let i = 0; i < 80 && !testou; i++) {
      const inp = inputSintetico(a, b, 'p' + i);
      inp.ctx.decisivo = true;
      const r = simularPartida(inp).res;
      if (r.gc === r.gf) {
        expect(r.pc).toBeDefined();
        expect(r.pc).not.toBe(r.pf);
        testou = true;
      }
    }
    expect(testou).toBe(true);
  });
});
