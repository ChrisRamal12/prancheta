import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ClubeSeed, JogadorSeed, SelecaoSeed, EstadualSeed, LigaSeed, ParticipantesSeed, MetaSeed, RivalidadeSeed } from '../src/schema';
import { construirMundo } from '../src/build';
import { createWorld, datasFifa, ratingAt } from '@prancheta/engine';
import { lerSeeds } from '../../../scripts/seeds';

const seeds = lerSeeds();

describe('seeds reais', () => {
  it('passam na validação zod e registram fonte/licença/data', () => {
    z.array(ClubeSeed).parse(seeds.clubes);
    z.array(JogadorSeed).parse(seeds.jogadores);
    z.array(SelecaoSeed).parse(seeds.selecoes);
    z.array(EstadualSeed).parse(seeds.estaduais);
    ParticipantesSeed.parse(seeds.participantes);
    z.array(RivalidadeSeed).parse(seeds.rivalidades);
    const meta = MetaSeed.parse(seeds.meta);
    expect(JSON.stringify(meta)).toMatch(/Wikipedia|Wikidata/);
  });

  it('referências entre arquivos são consistentes', () => {
    const ids = new Set(seeds.clubes.map((c) => c.id));
    expect(ids.size).toBe(seeds.clubes.length);
    const jogIds = new Set(seeds.jogadores.map((j) => j.id));
    expect(jogIds.size).toBe(seeds.jogadores.length);
    for (const j of seeds.jogadores) if (j.clube) expect(ids.has(j.clube), `${j.id} → ${j.clube}`).toBe(true);
    for (const r of seeds.rivalidades) expect(ids.has(r.a) && ids.has(r.b), r.nome).toBe(true);
    expect(seeds.participantes.serieA.length).toBe(20);
    for (const c of seeds.participantes.serieA) expect(ids.has(c)).toBe(true);
  });

  it('constrói o mundo de 2026 com elencos completos e calibração coerente', () => {
    const w = createWorld(construirMundo(seeds, { seed: 2026 }));
    const top11 = (id: string) => {
      const el = w.clubs[id].elenco.map((x) => w.players[x]).map((p) => ratingAt(p.a, p.pos)).sort((a, b) => b - a);
      return el.slice(0, 11).reduce((a, b) => a + b, 0) / 11;
    };
    for (const id of w.participantes.serieA) expect(w.clubs[id].elenco.length, id).toBeGreaterThanOrEqual(22);
    expect(top11('flamengo')).toBeGreaterThan(top11('mirassol'));
    expect(Object.values(w.players).filter((p) => !p.gerado).length).toBeGreaterThan(10_000);
  });

  it('ligas estrangeiras jogáveis: um clube por liga, elencos completos e calendário fora das datas FIFA', () => {
    const ligas = z.array(LigaSeed).parse(seeds.ligas ?? []);
    expect(ligas.length).toBeGreaterThanOrEqual(15);
    const vistos = new Set<string>();
    const ids = new Set(seeds.clubes.map((c) => c.id));
    for (const l of ligas)
      for (const t of l.times) {
        expect(ids.has(t), `${l.id}: ${t}`).toBe(true);
        expect(vistos.has(t), `clube em duas ligas: ${t}`).toBe(false);
        vistos.add(t);
      }
    const w = createWorld(construirMundo(seeds, { seed: 2026 }));
    const comps = Object.values(w.comps).filter((c) => c.tipo.startsWith('LIGA_'));
    expect(comps.length).toBe(ligas.length);
    const fifa = datasFifa(2026);
    for (const c of comps) {
      for (const t of c.fases[0].participantes) expect(w.clubs[t].elenco.length, `${c.tipo} ${t}`).toBeGreaterThanOrEqual(18);
      for (const id of c.fases[0].jogos) {
        const d = w.fixtures[id].dia;
        expect(fifa.some((j) => d >= j.inicio && d <= j.fim), `${c.tipo} jogo em data FIFA`).toBe(false);
      }
    }
    const premier = comps.find((c) => c.tipo === 'LIGA_ENG1')!;
    expect(premier.fases[0].jogos.length).toBe(380);
  });
});
