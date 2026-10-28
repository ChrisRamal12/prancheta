import { describe, expect, it } from 'vitest';
import { aplicarComando, createWorld, criarOferta, exigencias, mundoSintetico, pacoteLeilao, processarOfertas, proporContrato } from '../src/index';

/** Mundo com dois técnicos humanos (como numa liga) e um jogador livre que os dois querem. */
function mundoDeDisputa(seed: number) {
  const w = createWorld(mundoSintetico(seed));
  const [c1, c2] = w.participantes.serieA;
  expect(aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'Ana', clube: c1 } }).ok).toBe(true);
  expect(aplicarComando(w, { seq: 2, humano: 'u2', cmd: { tipo: 'assumir', nome: 'Beto', clube: c2 } }).ok).toBe(true);
  w.settings.maxDiasTurno = 7;
  // um livre: tira um jogador do clube dele
  const p = Object.values(w.players).find((x) => x.clube && x.clube !== c1 && x.clube !== c2 && !x.emp && !x.base && !x.aposentado)!;
  const dono = w.clubs[p.clube!];
  dono.elenco = dono.elenco.filter((id) => id !== p.id);
  p.clube = null;
  w.clubs[c1].fin.caixa = 500_000_000;
  w.clubs[c2].fin.caixa = 500_000_000;
  return { w, c1, c2, p };
}

describe('leilão de livre entre técnicos humanos', () => {
  it('dois técnicos cobrem o mesmo livre: o leilão fecha no dia seguinte e o maior pacote leva', () => {
    const { w, c1, c2, p } = mundoDeDisputa(61);
    const ex = exigencias(w, p, w.clubs[c1], 0);
    expect('recusa' in ex, 'o livre aceita negociar com os dois').toBe(false);
    if ('recusa' in ex) return;
    const a = criarOferta(w, { jogador: p.id, de: c1, tipo: 'compra', valor: 0 }).oferta!;
    const b = criarOferta(w, { jogador: p.id, de: c2, tipo: 'compra', valor: 0 }).oferta!;
    // o clube já aceita (livre): cada técnico propõe os termos ao jogador
    processarOfertas(w);
    expect(a.status).toBe('negociando');
    expect(b.status).toBe('negociando');
    const exB = exigencias(w, p, w.clubs[c2], 0);
    if ('recusa' in exB) return;
    expect(proporContrato(w, a.id, ex.salario, ex.luvas, ex.anos).ok).toBe(true);
    expect(a.status).toBe('leilao'); // não fecha na hora: outro técnico ainda pode cobrir
    expect(p.clube).toBeNull();
    expect(proporContrato(w, b.id, Math.round(exB.salario * 1.6), exB.luvas, exB.anos).ok).toBe(true);
    expect(b.status).toBe('leilao');
    expect(pacoteLeilao(b)).toBeGreaterThan(pacoteLeilao(a));

    // ainda no mesmo dia nada muda
    processarOfertas(w);
    expect(p.clube).toBeNull();
    // no dia seguinte o leilão fecha
    w.dia += 1;
    processarOfertas(w);
    expect(p.clube).toBe(c2);
    expect(b.status).toBe('concluida');
    expect(['recusada', 'cancelada']).toContain(a.status);
    expect(w.clubs[c2].elenco).toContain(p.id);
    expect(w.clubs[c1].elenco).not.toContain(p.id);
    // o técnico que perdeu foi avisado
    expect(w.noticias.some((n) => n.titulo.startsWith('Leilão perdido') && n.humanos?.includes('u1'))).toBe(true);
  });

  it('com um técnico humano só (jogo solo) a contratação de um livre continua imediata', () => {
    const w = createWorld(mundoSintetico(62));
    const c1 = w.participantes.serieA[0];
    expect(aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'assumir', nome: 'Ana', clube: c1 } }).ok).toBe(true);
    const p = Object.values(w.players).find((x) => x.clube && x.clube !== c1 && !x.emp && !x.base && !x.aposentado)!;
    const dono = w.clubs[p.clube!];
    dono.elenco = dono.elenco.filter((id) => id !== p.id);
    p.clube = null;
    w.clubs[c1].fin.caixa = 500_000_000;
    w.janelaAberta = true;
    const o = criarOferta(w, { jogador: p.id, de: c1, tipo: 'compra', valor: 0 }).oferta!;
    processarOfertas(w);
    const ex = exigencias(w, p, w.clubs[c1], 0);
    if ('recusa' in ex) return;
    expect(proporContrato(w, o.id, ex.salario, ex.luvas, ex.anos).ok).toBe(true);
    expect(o.status).toBe('concluida');
    expect(p.clube).toBe(c1);
  });
});
