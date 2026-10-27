import { describe, expect, it } from 'vitest';
import { aplicarComando, createWorld, criarOferta, isParada, processarTurno, propostaParaAtleta } from '@prancheta/engine';
import { construirMundo } from '../src/build';
import { lerSeeds } from '../../../scripts/seeds';

describe('carreira de jogador no exterior', () => {
  it('atleta vendido para clube de liga estrangeira joga a liga do novo clube', async () => {
    const w = createWorld(construirMundo(lerSeeds(), { seed: 2026 }));
    const origem = w.participantes.serieC[0];
    const r = aplicarComando(w, { seq: 1, humano: 'u1', cmd: { tipo: 'criar_atleta', atleta: { nome: 'Teste Exterior', apelido: 'Exterior', pos: 'ATA', pe: 'D', nac: 'BRA', clube: origem, idade: 19 } } });
    expect(r.ok, r.msg).toBe(true);
    const pid = w.humans.u1.atleta!.jogador;

    // clube mais fraco do Paraguai: o atleta tem chance de entrar nos jogos
    const liga = (w.ligas ?? []).find((l) => l.id === 'PAR1')!;
    const destino = [...liga.times].sort((a, b) => w.clubs[a].rep - w.clubs[b].rep)[0];
    w.clubs[destino].fin.caixa += 50_000_000;
    const of = criarOferta(w, { jogador: pid, de: destino, tipo: 'compra', valor: w.players[pid].valor * 2 });
    expect(of.ok, of.msg).toBe(true);
    // o clube vendedor aceitou: a decisão final fica com o atleta
    propostaParaAtleta(w, 'u1', of.oferta!);
    const aceite = aplicarComando(w, { seq: 2, humano: 'u1', cmd: { tipo: 'atleta_proposta', oferta: of.oferta!.id, aceitar: true } });
    expect(aceite.ok, aceite.msg).toBe(true);

    // até a janela fechar e a liga rodar algumas rodadas
    let paradasNaLiga = 0;
    const comp = Object.values(w.comps).find((c) => c.tipo === 'LIGA_PAR1' && c.ano === 2026)!;
    while (w.dia < 140) {
      processarTurno(w, [], { maxDias: 7 });
      // devolve o controle ao vitest de tempos em tempos (teste longo, CPU-bound)
      await new Promise((r) => setTimeout(r, 0));
      const hoje = (w.agenda['d' + w.dia] ?? []).map((id) => w.fixtures[id]).some((f) => f && !f.res && f.comp === comp.id && (f.casa === destino || f.fora === destino));
      if (hoje && w.players[pid].clube === destino) {
        expect(isParada(w, w.dia)).toBe(true);
        paradasNaLiga++;
      }
    }
    expect(w.players[pid].clube).toBe(destino);
    expect(paradasNaLiga).toBeGreaterThan(2);
    const jogosLiga = w.humans.u1.atleta!.jogos.filter((j) => j.comp === comp.curto && j.time === destino);
    expect(jogosLiga.length).toBeGreaterThan(2);
  }, 300_000);
});
