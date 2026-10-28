import { describe, expect, it } from 'vitest';
import { createWorld, mundoSintetico, aplicarComando, simularDias, elencoProfissional, jogoDeHoje, contextoPrelecao, PRAZO_PROMESSA, hashValue } from '../src/index';

function mundoComTecnico(seed: number) {
  const w = createWorld(mundoSintetico(seed));
  const clube = w.participantes.serieA[0];
  expect(aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'Tite', clube } }).ok).toBe(true);
  return { w, clube };
}
const cmd = (w: ReturnType<typeof createWorld>, c: Parameters<typeof aplicarComando>[1]['cmd']) => aplicarComando(w, { seq: 9, humano: 'u1', cmd: c });

describe('vestiário', () => {
  it('preleção: só no dia do jogo, uma vez por jogo, e muda a moral do elenco', () => {
    const { w, clube } = mundoComTecnico(51);
    const c = w.clubs[clube];
    // anda até um dia de jogo do clube
    let f = jogoDeHoje(w, c);
    for (let i = 0; i < 60 && !f; i++) {
      simularDias(w, 1);
      f = jogoDeHoje(w, c);
    }
    expect(f).toBeTruthy();
    const ctx = contextoPrelecao(w, c, f!);
    expect(typeof ctx.diferenca).toBe('number');
    for (const p of elencoProfissional(w, clube)) p.moral = 40;
    const r = cmd(w, { tipo: 'prelecao', fixture: f!.id, tom: 'tranquilizar' });
    expect(r.ok).toBe(true);
    // elenco abalado (moral 40): tranquilizar rende bem
    expect(elencoProfissional(w, clube).every((p) => p.moral >= 48)).toBe(true);
    expect(cmd(w, { tipo: 'prelecao', fixture: f!.id, tom: 'motivar' }).ok).toBe(false);
  });

  it('conversa: intervalo de 14 dias; elogio sobe a moral; cobrança depende do profissionalismo', () => {
    const { w, clube } = mundoComTecnico(52);
    const [a, b] = elencoProfissional(w, clube);
    a.moral = 40;
    expect(cmd(w, { tipo: 'conversa', jogador: a.id, conversa: 'elogiar' }).ok).toBe(true);
    expect(a.moral).toBe(48);
    expect(cmd(w, { tipo: 'conversa', jogador: a.id, conversa: 'elogiar' }).ok).toBe(false);
    b.pers.prof = 18;
    b.forma = 50;
    expect(cmd(w, { tipo: 'conversa', jogador: b.id, conversa: 'cobrar' }).ok).toBe(true);
    expect(b.forma).toBe(58);
    // jogador de outro clube não
    const outro = Object.values(w.players).find((p) => p.clube && p.clube !== clube)!;
    expect(cmd(w, { tipo: 'conversa', jogador: outro.id, conversa: 'elogiar' }).ok).toBe(false);
  });

  it('promessa de minutos: tira a insatisfação; não cumprida, volta pior e é a mesma em todos os aparelhos', () => {
    const { w, clube } = mundoComTecnico(53);
    const reserva = elencoProfissional(w, clube).at(-1)!;
    reserva.insatisfeito = true;
    reserva.pers.amb = 15;
    reserva.moral = 30;
    expect(cmd(w, { tipo: 'conversa', jogador: reserva.id, conversa: 'prometer' }).ok).toBe(true);
    expect(reserva.insatisfeito).toBe(false);
    expect(reserva.moral).toBe(42);
    // não escala: a promessa vence sem os jogos
    reserva.lesao = { tipo: 'Estiramento', dias: 90 };
    const copia = JSON.parse(JSON.stringify(w));
    simularDias(w, PRAZO_PROMESSA + 1);
    simularDias(copia, PRAZO_PROMESSA + 1);
    expect(hashValue(w)).toBe(hashValue(copia));
    const p = w.players[reserva.id];
    expect(p.promessa).toBeUndefined();
    expect(p.insatisfeito).toBe(true);
    expect(w.noticias.some((n) => n.titulo.includes('se diz enganado'))).toBe(true);
  });
});
