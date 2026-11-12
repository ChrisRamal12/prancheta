import { describe, expect, it } from 'vitest';
import { COTAS_LEILAO, cotasFormacao, EXTENSAO_LANCE_MS, FORMACOES, PRAZO_LANCE_MS, poolLeilao, prazoAposLance, LeilaoElencos, MatchSim, ORCAMENTO_LEILAO, VAGAS_LEILAO, avancarCamp, createWorld, escalarLeilao, fichaLeilao, iniciarCamp, inputCamp, mundoSintetico, poolDraft, registrarJogo, rngFor, rodadaFechada, setorDe, tabelaCamp, vencedorJogo, type EstadoCamp, type FormatoCamp, type ParticipanteLeilao } from '../src/index';

import { ofertaSetor } from '../src/index';
const pool = poolDraft(createWorld(mundoSintetico(71)), 'mundial', true);
const tecnicos = (n: number): ParticipanteLeilao[] => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, nome: `Técnico ${i}`, bot: true, saldo: 0 }) as ParticipanteLeilao);

/** Leilão inteiro só com bots, como o aparelho do dono conduz. */
function rodarBots(l: LeilaoElencos, seed: string) {
  const rng = rngFor(seed);
  let lotes = 0;
  while (!l.estado.fim) {
    expect(++lotes).toBeLessThan(5000);
    for (let voltas = 0; voltas < 300 && !l.decidido(); voltas++)
      for (const t of l.estado.tecnicos) {
        const v = l.decisaoBot(t.id, rng);
        if (v === null) l.passar(t.id);
        else l.lance(t.id, v);
      }
    l.fecharLote();
  }
}

describe('leilão de elencos', () => {
  it('o relógio corre normal com os lances; só um lance nos 3 últimos segundos soma 3 s', () => {
    const agora = 1_000_000;
    expect(prazoAposLance(agora + 10_000, agora)).toBe(agora + PRAZO_LANCE_MS);
    expect(prazoAposLance(agora + 8_000, agora), 'com 8 s, o lance não mexe no relógio').toBe(agora + 8_000);
    expect(prazoAposLance(agora + 5_000, agora), 'com 5 s, também não').toBe(agora + 5_000);
    expect(prazoAposLance(agora + 3_000, agora), 'com 3 s em diante soma 3 s').toBe(agora + 3_000 + EXTENSAO_LANCE_MS);
    expect(prazoAposLance(agora + 1_000, agora), 'no último segundo: só 4 s, não 10').toBe(agora + 4_000);
    expect(prazoAposLance(agora - 500, agora), 'tempo já esgotado: 3 s').toBe(agora + 3_000);
  });

  it('só vão a leilão jogadores de posições que alguém ainda precisa: sobrando só o goleiro, só vêm goleiros', () => {
    const l = new LeilaoElencos(pool, 'mundo', tecnicos(2), 'goleiro');
    const d = l.exportar();
    // os dois técnicos fecham o time inteiro, exceto o t0, que ainda precisa de goleiro
    const fake = (n: number, pos: 'ZAG' | 'MC' | 'ATA' | 'GOL', i: number) => ({ carta: { ...d.estado.lote!.carta, id: `falso-${n}-${i}`, pos }, preco: 0 });
    const sem = (n: number, goleiro: boolean) => {
      const out = [] as ReturnType<typeof fake>[];
      for (let i = 0; i < COTAS_LEILAO.DEF; i++) out.push(fake(n, 'ZAG', i));
      for (let i = 0; i < COTAS_LEILAO.MEI; i++) out.push(fake(n, 'MC', i));
      for (let i = 0; i < COTAS_LEILAO.ATA; i++) out.push(fake(n, 'ATA', i));
      if (!goleiro) return out;
      out.push({ carta: { ...d.estado.lote!.carta, id: `falso-${n}-gol`, pos: 'GOL' }, preco: 0 });
      return out;
    };
    d.estado.tecnicos[0].elenco = sem(0, false);
    d.estado.tecnicos[1].elenco = sem(1, true);
    const l2 = LeilaoElencos.importar(d);
    expect(l2.demanda()).toEqual({ GOL: 1, DEF: 0, MEI: 0, ATA: 0 });
    for (let i = 0; i < 12; i++) {
      l2.fecharLote(); // ninguém quer: o próximo sai da fila
      expect(l2.estado.lote?.carta.pos, `lote ${i + 1}`).toBe('GOL');
    }
  });

  it('com vários técnicos, todo lote é de uma posição que alguém ainda precisa e tem dinheiro para comprar', () => {
    const l = new LeilaoElencos(pool, 'mundo', tecnicos(8), 'inteligente');
    const rng = rngFor('bots-inteligentes');
    let lotes = 0;
    while (!l.estado.fim) {
      expect(++lotes).toBeLessThan(2000);
      const lote = l.estado.lote!;
      expect(l.demanda()[setorDe(lote.carta.pos)], `${lote.carta.pos} no lote ${l.estado.n}`).toBeGreaterThan(0);
      for (let v = 0; v < 300 && !l.decidido(); v++)
        for (const t of l.estado.tecnicos) {
          const x = l.decisaoBot(t.id, rng);
          if (x === null) l.passar(t.id);
          else l.lance(t.id, x);
        }
      l.fecharLote();
    }
    // quase todo o time saiu de lote de verdade (poucos completados de graça no fim)
    const compras = l.estado.tecnicos.flatMap((t) => t.elenco).filter((c) => c.preco > 0).length;
    expect(compras).toBeGreaterThan(l.estado.vagasTotal * 0.8);
    expect(l.estado.vagasRestam).toBe(0);
  });

  it('há bem mais jogadores que vagas em cada posição', () => {
    for (const s of ['GOL', 'DEF', 'MEI', 'ATA'] as const) expect(ofertaSetor(8, s)).toBeGreaterThanOrEqual(8 * COTAS_LEILAO[s] * 2.5);
  });
  it('Brasileirão traz só jogadores das Séries A e B; Mundo, os melhores do mundo', () => {
    const w = createWorld(mundoSintetico(73));
    const ab = new Set(Object.values(w.clubs).filter((c) => c.pais === 'BRA' && (c.divisao === 'A' || c.divisao === 'B')).map((c) => c.curto));
    const br = poolLeilao(w, 'brasileirao');
    expect(br.length).toBeGreaterThan(0);
    expect(br.every((c) => ab.has(c.clube))).toBe(true);
    const soA = new Set(Object.values(w.clubs).filter((c) => c.pais === 'BRA' && c.divisao === 'A').map((c) => c.curto));
    expect(br.some((c) => !soA.has(c.clube)), 'tem jogador da Série B').toBe(true);
    const mundo = poolLeilao(w, 'mundo');
    expect(mundo.every((c) => c.ovr >= 62)).toBe(true);
    expect(Math.max(...mundo.map((c) => c.ovr))).toBeGreaterThanOrEqual(Math.max(...br.map((c) => c.ovr)));
  });

  it('um lance só vale se cobre o atual, cabe no saldo e o técnico tem vaga; quem dá o maior lance leva e paga', () => {
    const l = new LeilaoElencos(pool, 'mundo', tecnicos(3), 'a');
    const carta = l.estado.lote!.carta;
    expect(l.lance('t0', 0)).toBe(false);
    expect(l.lance('t0', ORCAMENTO_LEILAO + 1)).toBe(false);
    expect(l.lance('t0', 1.5)).toBe(false);
    expect(l.lance('t0', 5)).toBe(true);
    expect(l.lance('t0', 6), 'já lidera').toBe(false);
    expect(l.lance('t1', 5), 'precisa cobrir').toBe(false);
    expect(l.lance('t1', 9)).toBe(true);
    expect(l.lance('ninguem', 50)).toBe(false);
    l.fecharLote();
    const t1 = l.tecnico('t1')!;
    expect(t1.saldo).toBe(ORCAMENTO_LEILAO - 9);
    expect(t1.elenco).toEqual([{ carta, preco: 9 }]);
    expect(l.tecnico('t0')!.saldo, 'quem perdeu não paga').toBe(ORCAMENTO_LEILAO);
    expect(l.estado.historico[0]).toMatchObject({ para: 't1', preco: 9 });
    expect(l.estado.lote!.carta.id, 'cada jogador aparece uma vez').not.toBe(carta.id);
  });

  it('o lote fecha antes do tempo quando todos passam, e sem lance ninguém paga', () => {
    const l = new LeilaoElencos(pool, 'mundo', tecnicos(2), 'b');
    expect(l.decidido()).toBe(false);
    l.passar('t0');
    expect(l.decidido()).toBe(false);
    l.passar('t1');
    expect(l.decidido()).toBe(true);
    l.fecharLote();
    expect(l.estado.historico[0]).toMatchObject({ para: null, preco: 0 });
    expect(l.tecnico('t0')!.saldo).toBe(ORCAMENTO_LEILAO);
    // quem lidera basta: o outro passou
    l.lance('t0', 3);
    expect(l.decidido()).toBe(false);
    l.passar('t1');
    expect(l.decidido()).toBe(true);
  });

  it('técnico sem vaga no setor não dá lance naquele setor', () => {
    const l = new LeilaoElencos(pool, 'mundo', tecnicos(2), 'c');
    let goleiros = 0;
    for (let i = 0; i < 400 && goleiros < COTAS_LEILAO.GOL; i++) {
      const lote = l.estado.lote!;
      if (lote.carta.pos === 'GOL') {
        expect(l.lance('t0', 1)).toBe(true);
        goleiros++;
      } else l.passar('t0'), l.passar('t1');
      l.fecharLote();
    }
    while (l.estado.lote!.carta.pos !== 'GOL') l.fecharLote();
    expect(l.lance('t0', 1), 'já tem os dois goleiros').toBe(false);
    expect(l.lance('t1', 1)).toBe(true);
  });

  for (const n of [2, 8, 16])
    it(`${n} técnicos: todos fecham ${VAGAS_LEILAO} vagas por setor, sem saldo negativo nem jogador repetido`, () => {
      const l = new LeilaoElencos(pool, 'mundo', tecnicos(n), `bots-${n}`);
      rodarBots(l, `r-${n}`);
      const vistos = new Set<string>();
      for (const t of l.estado.tecnicos) {
        expect(t.elenco).toHaveLength(VAGAS_LEILAO);
        expect(t.saldo).toBeGreaterThanOrEqual(0);
        expect(t.saldo).toBe(ORCAMENTO_LEILAO - t.elenco.reduce((s, c) => s + c.preco, 0));
        for (const [s, q] of Object.entries(COTAS_LEILAO)) expect(t.elenco.filter((c) => setorDe(c.carta.pos) === s)).toHaveLength(q);
        for (const c of t.elenco) {
          expect(vistos.has(c.carta.id)).toBe(false);
          vistos.add(c.carta.id);
        }
      }
      // os bots gastam: o leilão não termina com todo mundo cheio de dinheiro
      const gasto = l.estado.tecnicos.reduce((s, t) => s + ORCAMENTO_LEILAO - t.saldo, 0) / n;
      expect(gasto).toBeGreaterThan(50);
    });

  it('o time do leilão joga: os 11 nas vagas da formação, goleiro no gol, sem banco', () => {
    const l = new LeilaoElencos(pool, 'mundo', tecnicos(2), 'time');
    rodarBots(l, 'time');
    const fichas = l.estado.tecnicos.map((t, i) => {
      const esc = escalarLeilao(l.cartasDe(t.id), '4-3-3');
      expect(esc.filter((x) => x.vaga >= 0)).toHaveLength(11);
      expect(esc.filter((x) => x.vaga < 0)).toHaveLength(0);
      const gol = FORMACOES['4-3-3'].findIndex((s) => s.pos === 'GOL');
      expect(esc.find((x) => x.vaga === gol)!.carta.pos).toBe('GOL');
      return fichaLeilao(i, t.nome, '4-3-3', 3, esc, true);
    });
    expect(fichas[0].id).not.toBe(fichas[1].id);
    expect(fichas[0].cores).not.toEqual(fichas[1].cores);
    const out = new MatchSim(inputCamp(fichas[0], fichas[1], 'teste', true)).runToEnd();
    const { gc, gf, pc, pf } = out.res;
    expect(gc !== gf || (pc !== undefined && pc !== pf), 'decisiva nunca termina empatada').toBe(true);
  });
});

/** Joga o campeonato com placares sorteados. */
function rodarCamp(e: EstadoCamp, seed: string): number {
  const rng = rngFor(seed);
  let rodadas = 0;
  while (e.campeao === null) {
    expect(++rodadas).toBeLessThan(60);
    const r = e.rodadas[e.atual];
    for (const j of r.jogos) {
      const gc = Math.floor(rng.next() * 4);
      const gf = Math.floor(rng.next() * 4);
      if (r.decisiva && gc === gf) expect(registrarJogo(e, j.id, { gc, gf, pc: 5, pf: 4, gols: [] })).toBe(true);
      else expect(registrarJogo(e, j.id, { gc, gf, gols: [] })).toBe(true);
    }
    expect(rodadaFechada(e)).toBe(true);
    avancarCamp(e);
  }
  return rodadas;
}

describe('campeonato do leilão', () => {
  it('pontos corridos: todos se enfrentam uma vez e o campeão é o líder da tabela', () => {
    for (const n of [2, 3, 7, 8, 16]) {
      const e = iniciarCamp(n, 'pontos', 's');
      rodarCamp(e, `p${n}`);
      const duelos = new Set(e.rodadas.flatMap((r) => r.jogos.map((j) => [j.casa, j.fora].sort((a, b) => a - b).join('x'))));
      expect(duelos.size).toBe((n * (n - 1)) / 2);
      expect(e.rodadas.flatMap((r) => r.jogos)).toHaveLength((n * (n - 1)) / 2);
      for (const r of e.rodadas) expect(new Set(r.jogos.flatMap((j) => [j.casa, j.fora])).size, 'ninguém joga duas vezes na rodada').toBe(r.jogos.length * 2);
      const t = tabelaCamp(e);
      expect(e.campeao).toBe(t[0].time);
      expect(t.every((l) => l.j === n - 1)).toBe(true);
    }
  });

  it('mata-mata: sobra um campeão com qualquer número de times, inclusive com folgas', () => {
    for (let n = 2; n <= 16; n++) {
      const e = iniciarCamp(n, 'mata', `s${n}`);
      rodarCamp(e, `m${n}`);
      expect(e.campeao).not.toBeNull();
      expect(e.vice).not.toBeNull();
      expect(e.vice).not.toBe(e.campeao);
      expect(e.rodadas.flatMap((r) => r.jogos), 'cada jogo elimina um').toHaveLength(n - 1);
      const final = e.rodadas[e.rodadas.length - 1];
      expect(final.nome).toBe('Final');
      expect(vencedorJogo(final.jogos[0])).toBe(e.campeao);
    }
  });

  it('os dois: pontos corridos e depois os 4 melhores no mata-mata (ou os 2, se forem menos de 4 times)', () => {
    const casos: [number, FormatoCamp, number][] = [
      [8, 'ambos', 4],
      [3, 'ambos', 2],
    ];
    for (const [n, f, classificados] of casos) {
      const e = iniciarCamp(n, f, 'x');
      rodarCamp(e, `a${n}`);
      const mata = e.rodadas.filter((r) => r.decisiva);
      expect(new Set(mata.flatMap((r) => r.jogos.flatMap((j) => [j.casa, j.fora]))).size).toBe(classificados);
      const top = tabelaCamp(e).slice(0, classificados).map((l) => l.time);
      expect(top).toContain(e.campeao);
    }
  });

  it('formação no leilão: muda as vagas de cada setor e só vale se couber no que o técnico já tem', () => {
    expect(cotasFormacao('3-5-2')).toEqual({ GOL: 1, DEF: 5, MEI: 3, ATA: 2 });
    expect(cotasFormacao('4-4-2')).toEqual({ GOL: 1, DEF: 4, MEI: 2, ATA: 4 });
    const l = new LeilaoElencos(pool, 'mundo', tecnicos(2), 'formacao');
    const d = l.exportar();
    const ata = (i: number) => ({ carta: { ...d.estado.lote!.carta, id: `ata-${i}`, pos: 'ATA' as const }, preco: 0 });
    d.estado.tecnicos[0].elenco = [ata(1), ata(2), ata(3)];
    const l2 = LeilaoElencos.importar(d);
    expect(l2.mudarFormacao('t0', '3-5-2'), '3 atacantes não cabem em 2 vagas').toBe(false);
    expect(l2.mudarFormacao('t0', '4-4-2')).toBe(true);
    expect(l2.vagas(l2.tecnico('t0')!)).toEqual({ GOL: 1, DEF: 4, MEI: 2, ATA: 1 });
    expect(l2.mudarFormacao('t1', '5-3-2')).toBe(true);
    expect(l2.vagas(l2.tecnico('t1')!)).toEqual({ GOL: 1, DEF: 5, MEI: 3, ATA: 2 });
  });

  it('técnicos em formações diferentes: cada um fecha o time na sua formação', () => {
    const l = new LeilaoElencos(pool, 'mundo', tecnicos(8), 'formacoes');
    const escolhas = ['3-5-2', '4-4-2', '4-4-2L', '3-4-3', '5-3-2', '4-3-3', '4-2-3-1', '3-5-2'] as const;
    escolhas.forEach((f, i) => expect(l.mudarFormacao(`t${i}`, f)).toBe(true));
    rodarBots(l, 'r-formacoes');
    l.estado.tecnicos.forEach((t, i) => {
      expect(t.elenco).toHaveLength(VAGAS_LEILAO);
      for (const [s, q] of Object.entries(cotasFormacao(escolhas[i]))) expect(t.elenco.filter((c) => setorDe(c.carta.pos) === s), `${t.id} ${s}`).toHaveLength(q);
    });
  });
});
