import { describe, expect, it } from 'vitest';
import { createWorld, mundoSintetico, aplicarComando, criarOferta, verbaTransferencias, fatorRendimento, overallAt, rendimentoAt } from '../src/index';

describe('verba de contratação', () => {
  it('o técnico humano só compra dentro da verba liberada; a confiança da diretoria muda a verba', () => {
    const w = createWorld(mundoSintetico(11));
    const clube = w.participantes.serieA[0];
    expect(aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'Tite', clube } }).ok).toBe(true);
    const c = w.clubs[clube];
    c.fin.caixa = 100_000_000;
    c.fin.verbaBase = 10_000_000;
    c.fin.gastoTransf = 0;
    c.fin.vendasTransf = 0;
    c.diretoria.confianca = 60;
    expect(verbaTransferencias(c).disponivel).toBe(10_000_000);

    const alvo = Object.values(w.players).find((p) => p.clube && p.clube !== clube && !p.emp && !p.base && !p.aposentado)!;
    const acima = criarOferta(w, { jogador: alvo.id, de: clube, tipo: 'compra', valor: 12_000_000 });
    expect(acima.ok).toBe(false);
    expect(acima.msg).toMatch(/verba/);

    c.diretoria.confianca = 100; // 1,4× → 14 mi
    expect(verbaTransferencias(c).disponivel).toBe(14_000_000);
    expect(criarOferta(w, { jogador: alvo.id, de: clube, tipo: 'compra', valor: 12_000_000 }).ok).toBe(true);

    // gasto desconta, metade das vendas volta, nunca passa do caixa
    c.fin.gastoTransf = 9_000_000;
    c.fin.vendasTransf = 4_000_000;
    expect(verbaTransferencias(c).disponivel).toBe(14_000_000 + 2_000_000 - 9_000_000);
    c.fin.caixa = 1_000_000;
    expect(verbaTransferencias(c).disponivel).toBe(1_000_000);
  });

  it('rendimento: descansado e normal = overall; cansado rende menos; lesionado não joga', () => {
    const w = createWorld(mundoSintetico(12));
    const p = Object.values(w.players).find((x) => x.clube && !x.lesao)!;
    p.cond = 100;
    p.moral = 50;
    p.forma = 50;
    expect(fatorRendimento(p)).toBeCloseTo(1, 5);
    expect(rendimentoAt(p)).toBe(Math.round(overallAt(p, p.pos)));
    p.cond = 60;
    expect(rendimentoAt(p)).toBeLessThan(Math.round(overallAt(p, p.pos)));
    p.lesao = { tipo: 'Estiramento', dias: 10 };
    expect(rendimentoAt(p)).toBe(0);
  });
});
