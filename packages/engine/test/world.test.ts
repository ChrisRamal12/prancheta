import { describe, expect, it } from 'vitest';
import { createWorld, mundoSintetico, simularDias, processarTurno, hashValue, aplicarComando, isParada, conhecimento, relatorio, estrelasScout, NIVEL_OBSERVACAO } from '../src/index';

describe('mundo', () => {
  it('cria 2026 com todas as competições', () => {
    const w = createWorld(mundoSintetico(3));
    const tipos = new Set(Object.values(w.comps).map((c) => c.tipo));
    for (const t of ['BRA_A', 'BRA_B', 'BRA_C', 'BRA_D', 'CDB', 'LIB', 'SUL', 'NE', 'SULSE', 'NORTE', 'CO', 'VERDE', 'SUPER', 'RECOPA', 'COPINHA', 'SUB20', 'WC', 'EST_SP']) {
      expect(tipos.has(t)).toBe(true);
    }
    expect(w.comps['BRA_A-2026'].fases[0].jogos.length).toBe(380);
  });

  it('simulação é determinística (lockstep)', () => {
    const a = createWorld(mundoSintetico(5));
    const b = createWorld(mundoSintetico(5));
    simularDias(a, 45);
    simularDias(b, 45);
    expect(hashValue(a)).toBe(hashValue(b));
  });

  it('estado serializado e restaurado continua idêntico', () => {
    const a = createWorld(mundoSintetico(6));
    simularDias(a, 20);
    const b = JSON.parse(JSON.stringify(a));
    simularDias(a, 20);
    simularDias(b, 20);
    expect(hashValue(a)).toBe(hashValue(b));
  });

  it('turno com humano para no dia do jogo dele e aceita comandos', () => {
    const w = createWorld(mundoSintetico(9));
    const clube = w.participantes.serieA[0];
    const r = aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'Tite', clube, selecao: 'BRA' } });
    expect(r.ok).toBe(true);
    for (let i = 0; i < 5; i++) {
      const t = processarTurno(w, []);
      expect(t.diaFinal).toBeGreaterThan(t.diaInicial);
      expect(isParada(w, w.dia) || w.dia - t.diaInicial >= w.settings.maxDiasTurno).toBe(true);
    }
    const coach = w.coaches[w.humans.u1.coach];
    expect(coach.clube).toBe(clube);
    expect(coach.selecao).toBe('BRA');
  });

  it('segundo humano não pode pegar o mesmo clube', () => {
    const w = createWorld(mundoSintetico(9));
    const clube = w.participantes.serieA[1];
    expect(aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'A', clube } }).ok).toBe(true);
    expect(aplicarComando(w, { seq: 2, humano: 'u2', cmd: { tipo: 'assumir', nome: 'B', clube } }).ok).toBe(false);
  });

  it('olheiros: estrangeiro começa quase desconhecido; observação chega em 7 dias e revela conforme as estrelas', () => {
    const w = createWorld(mundoSintetico(9));
    const clube = w.participantes.serieA[0];
    expect(aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'Olheiro', clube } }).ok).toBe(true);
    const meu = w.clubs[clube];
    const gringo = Object.values(w.players).find((p) => p.clube && w.clubs[p.clube]?.pais !== meu.pais && !p.aposentado)!;
    expect(conhecimento(w, meu, gringo)).toBeLessThan(25);
    // jovem de fora também mostra potencial (faixa larga)
    const jovem = Object.values(w.players).find((p) => p.clube && w.clubs[p.clube]?.pais !== meu.pais && w.dia - p.nasc < 22 * 365)!;
    expect(relatorio(w, meu, jovem).potencial).not.toBeNull();
    expect(aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'observar', jogador: gringo.id } }).ok).toBe(true);
    expect(aplicarComando(w, { seq: 3, humano: 'u1', cmd: { tipo: 'observar', jogador: gringo.id } }).ok).toBe(false);
    const pronto = meu.observacoes![0].pronto;
    expect(pronto - w.dia).toBe(7);
    simularDias(w, 8);
    expect(meu.observacoes?.length ?? 0).toBe(0);
    expect(conhecimento(w, meu, gringo)).toBe(NIVEL_OBSERVACAO[estrelasScout(meu)]);
  });
});
