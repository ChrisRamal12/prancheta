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

  it('tática com posições livres (arrastadas): função pela zona, partida e replay iguais', async () => {
    const { FORMACOES, montarInput, MatchSim, slotsDe } = await import('../src/index');
    const w = createWorld(mundoSintetico(31));
    const clube = w.participantes.serieA[2];
    aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'T', clube } });
    const t = w.clubs[clube].tatica;
    const pos = FORMACOES[t.formacao].map((s) => ({ ...s }));
    pos[1] = { pos: 'ZAG', x: 60, y: 5 }; // lateral esquerdo arrastado lá para frente, colado na linha
    pos[9] = { pos: 'ZAG', x: 88, y: 34 }; // um atacante centralizado na frente
    const r = aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'tatica', alvo: 'clube', tatica: { ...t, posicoes: pos } } });
    expect(r.ok).toBe(true);
    const salvo = w.clubs[clube].tatica.posicoes!;
    expect(salvo[0]).toEqual({ pos: 'GOL', x: 4, y: 34 });
    expect(salvo[1].pos).toBe('PE');
    expect(salvo[9].pos).toBe('ATA');
    expect(slotsDe(w.clubs[clube].tatica)[1].x).toBe(60);
    // ninguém fica plantado na pequena área: a profundidade tem limite (mesmo em táticas salvas antes)
    expect(slotsDe({ formacao: t.formacao, posicoes: pos.map((p, i) => (i === 9 ? { ...p, x: 99 } : p)) })[9].x).toBe(86);
    const f = Object.values(w.fixtures).find((x) => !x.res && (x.casa === clube || x.fora === clube) && !w.comps[x.comp].base)!;
    const input = montarInput(w, f);
    const a = new MatchSim(structuredClone(input)).runToEnd();
    const b = new MatchSim(structuredClone(input)).runToEnd();
    expect([a.res.gc, a.res.gf, a.eventos.length]).toEqual([b.res.gc, b.res.gf, b.eventos.length]);
    // desenho sem a bola: salvo normalizado (goleiro fixo) e a partida segue determinística
    const sem = FORMACOES[t.formacao].map((x) => ({ x: x.x - 10, y: x.y }));
    sem[3] = { x: 999, y: -5 };
    expect(aplicarComando(w, { seq: 4, humano: 'u1', cmd: { tipo: 'tatica', alvo: 'clube', tatica: { ...w.clubs[clube].tatica, posicoesSem: sem } } }).ok).toBe(true);
    const ps = w.clubs[clube].tatica.posicoesSem!;
    expect(ps[0]).toEqual({ x: 4, y: 34 });
    expect(ps[3]).toEqual({ x: 80, y: 3 });
    const input2 = montarInput(w, f);
    const c1 = new MatchSim(structuredClone(input2)).runToEnd();
    const c2 = new MatchSim(structuredClone(input2)).runToEnd();
    expect([c1.res.gc, c1.res.gf, c1.eventos.length]).toEqual([c2.res.gc, c2.res.gf, c2.eventos.length]);
    // trocar de formação volta às âncoras da formação
    aplicarComando(w, { seq: 3, humano: 'u1', cmd: { tipo: 'tatica', alvo: 'clube', tatica: { ...w.clubs[clube].tatica, formacao: '4-4-2', posicoes: undefined, posicoesSem: undefined } } });
    expect(w.clubs[clube].tatica.posicoes).toBeUndefined();
    expect(w.clubs[clube].tatica.posicoesSem).toBeUndefined();
  });
});
