import { describe, expect, it } from 'vitest';
import { createWorld, mundoSintetico, processarTurno, aplicarComando, hashValue } from '../src/index';

/** Condição de conclusão (SPEC §15) no motor: 2 humanos, clube + seleção, temporada inteira por turnos. */
describe('temporada completa multiplayer', () => {
  it('dois humanos jogam 2026 inteiro (estadual, Brasileiro, copas e Copa do Mundo) em lockstep', async () => {
    const criar = () => {
      const w = createWorld(mundoSintetico(11));
      const [c1, c2] = w.participantes.serieA;
      expect(aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'Ana', clube: c1, selecao: 'BRA' } }).ok).toBe(true);
      expect(aplicarComando(w, { seq: 2, humano: 'u2', cmd: { tipo: 'assumir', nome: 'Beto', clube: c2, selecao: 'ARG' } }).ok).toBe(true);
      return w;
    };
    const w = criar();
    const espelho = criar();
    let turnos = 0;
    while (w.ano === 2026 && turnos < 400) {
      processarTurno(w, []);
      processarTurno(espelho, []);
      turnos++;
      // devolve o controle ao vitest de tempos em tempos (teste longo, CPU-bound)
      if (turnos % 10 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    expect(w.ano).toBe(2027);
    expect(hashValue(w)).toBe(hashValue(espelho));
    const t = w.historico.temporadas.find((x) => x.ano === 2026)!;
    const campeao = (comp: string) => t.campeoes.find((c) => c.comp === comp)?.campeao;
    for (const comp of ['BRA_A', 'BRA_B', 'CDB', 'LIB', 'SUL', 'WC']) expect(campeao(comp), comp).toBeTruthy();
    expect(t.campeoes.some((c) => c.comp.startsWith('EST_'))).toBe(true);
    // prêmios individuais e estatísticas de goleiro
    const ids = new Set((t.premios ?? []).map((p) => p.id));
    for (const p of ['bola_de_ouro', 'craque_BRA_A', 'artilheiro_BRA_A', 'garcom_BRA_A', 'luva_BRA_A', 'craque_WC']) expect(ids.has(p), p).toBe(true);
    expect((t.premios ?? []).filter((p) => p.id === 'selecao_BRA_A').length).toBe(11);
    const luva = t.premios!.find((p) => p.id === 'luva_BRA_A')!;
    expect(w.players[luva.jogador!].pos).toBe('GOL');
    expect(w.players[luva.jogador!].premios?.some((p) => p.ano === 2026)).toBe(true);
    // os dois treinadores seguem no mundo, com carreira registrada
    for (const h of ['u1', 'u2']) {
      const coach = w.coaches[w.humans[h].coach];
      expect(coach).toBeTruthy();
      expect(coach.humano).toBe(h);
      expect(coach.hist.length + (coach.clube ? 1 : 0)).toBeGreaterThan(0);
    }
  }, 300_000);
});
