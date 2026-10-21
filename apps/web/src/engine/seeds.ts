import type { Seeds } from '@prancheta/data';

let cache: Seeds | null = null;

/** Seeds versionados (JSON) carregados sob demanda dentro do worker. */
export async function carregarSeeds(): Promise<Seeds> {
  if (cache) return cache;
  const [clubes, jogadores, selecoes, estaduais, rivalidades, participantes, meta] = await Promise.all([
    import('@prancheta/data/seeds/clubes.json'),
    import('@prancheta/data/seeds/jogadores.json'),
    import('@prancheta/data/seeds/selecoes.json'),
    import('@prancheta/data/seeds/estaduais.json'),
    import('@prancheta/data/seeds/rivalidades.json'),
    import('@prancheta/data/seeds/participantes-2026.json'),
    import('@prancheta/data/seeds/meta.json'),
  ]);
  cache = {
    clubes: clubes.default as Seeds['clubes'],
    jogadores: jogadores.default as Seeds['jogadores'],
    selecoes: selecoes.default as Seeds['selecoes'],
    estaduais: estaduais.default as Seeds['estaduais'],
    rivalidades: rivalidades.default as Seeds['rivalidades'],
    participantes: participantes.default as unknown as Seeds['participantes'],
    meta: meta.default as Seeds['meta'],
  };
  return cache;
}
