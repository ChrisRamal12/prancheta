import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ClubeSeed, JogadorSeed, SelecaoSeed, EstadualSeed, ParticipantesSeed, MetaSeed, RivalidadeSeed } from '../src/schema';
import { construirMundo } from '../src/build';
import { createWorld, ratingAt } from '@prancheta/engine';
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
});
