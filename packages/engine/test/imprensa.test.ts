import { describe, expect, it } from 'vitest';
import { createWorld, mundoSintetico, aplicarComando, simularDias, hashValue } from '../src/index';

describe('coletiva e jornal', () => {
  it('coletivas com 2 ou 3 perguntas, resposta com reação e impacto; jornal com polêmicas; tudo determinístico', () => {
    const w = createWorld(mundoSintetico(61));
    const clube = w.participantes.serieA[0];
    expect(aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'Tite', clube } }).ok).toBe(true);
    const copia = JSON.parse(JSON.stringify(w)) as typeof w;
    let respondidas = 0;
    const coach = Object.values(w.coaches).find((c) => c.humano === 'u1')!;
    for (let d = 0; d < 120; d++) {
      simularDias(w, 1);
      simularDias(copia, 1);
      // responde a coletiva pendente (como o jogador faria), nos dois mundos
      for (const mundo of [w, copia]) {
        const pend = mundo.entrevistas.filter((e) => e.humano === 'u1' && e.respondida === undefined);
        for (const e of pend) {
          const antes = mundo.coaches[coach.id].rel.imprensa;
          const r = aplicarComando(mundo, { seq: 2, humano: 'u1', cmd: { tipo: 'entrevista', id: e.id, opcao: e.opcoes.length - 1 } });
          expect(r.ok).toBe(true);
          expect(r.msg.length).toBeGreaterThan(10);
          if (mundo === w) {
            respondidas++;
            const ef = e.opcoes[e.opcoes.length - 1].efeito.imprensa;
            expect(mundo.coaches[coach.id].rel.imprensa).toBe(Math.min(100, Math.max(0, antes + ef)));
          }
        }
      }
    }
    const coletivas = new Map<string, number>();
    for (const e of w.entrevistas) if (e.coletiva) coletivas.set(e.coletiva, (coletivas.get(e.coletiva) ?? 0) + 1);
    expect(coletivas.size).toBeGreaterThan(0);
    for (const n of coletivas.values()) expect(n === 2 || n === 3).toBe(true);
    expect(respondidas).toBeGreaterThanOrEqual(4);
    expect(w.noticias.filter((n) => n.tipo === 'polemica').length).toBeGreaterThan(10);
    // a mesma coisa nos dois "aparelhos"
    expect(hashValue(w)).toBe(hashValue(copia));
  });
});
