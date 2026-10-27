import type { Overrides, Seeds } from '@prancheta/data';

let cache: Seeds | null = null;

/** Seeds versionados (JSON) carregados sob demanda dentro do worker. */
/** jogadores.json vem em colunas no pacote do navegador (vite.config.ts → seedsEnxutos); remonta os objetos. */
function desenrolarJogadores(d: unknown): Seeds['jogadores'] {
  if (Array.isArray(d)) return d as Seeds['jogadores'];
  const { c, l } = d as { c: string[]; l: unknown[][] };
  return l.map((linha) => {
    const o: Record<string, unknown> = {};
    for (let i = 0; i < linha.length; i++) if (linha[i] !== null) o[c[i]] = linha[i];
    if (o.apelido === undefined) o.apelido = o.nome;
    return o;
  }) as Seeds['jogadores'];
}

export async function carregarSeeds(): Promise<Seeds> {
  if (cache) return cache;
  const [clubes, jogadores, selecoes, estaduais, rivalidades, participantes, meta, ligas] = await Promise.all([
    import('@prancheta/data/seeds/clubes.json'),
    import('@prancheta/data/seeds/jogadores.json'),
    import('@prancheta/data/seeds/selecoes.json'),
    import('@prancheta/data/seeds/estaduais.json'),
    import('@prancheta/data/seeds/rivalidades.json'),
    import('@prancheta/data/seeds/participantes-2026.json'),
    import('@prancheta/data/seeds/meta.json'),
    import('@prancheta/data/seeds/ligas.json'),
  ]);
  cache = {
    clubes: clubes.default as Seeds['clubes'],
    jogadores: desenrolarJogadores(jogadores.default as unknown),
    selecoes: selecoes.default as Seeds['selecoes'],
    estaduais: estaduais.default as Seeds['estaduais'],
    rivalidades: rivalidades.default as Seeds['rivalidades'],
    participantes: participantes.default as unknown as Seeds['participantes'],
    meta: meta.default as Seeds['meta'],
    ligas: ligas.default as Seeds['ligas'],
  };
  return cache;
}

// correções do editor versionadas em packages/data/seeds/overrides.json (opcional): valem para todos os mundos
const arquivosOverrides = import.meta.glob<{ default: Overrides }>('../../../../packages/data/seeds/overrides.json');

export async function carregarOverridesRepo(): Promise<Overrides> {
  const carregar = Object.values(arquivosOverrides)[0];
  return carregar ? (await carregar()).default : {};
}

/** Junta overrides: os do repositório e, por cima, os locais do jogador (só no modo solo). */
export function juntarOverrides(repo: Overrides, local?: Overrides): Overrides {
  if (!local) return repo;
  return {
    ...repo,
    ...local,
    jogadores: { ...(repo.jogadores ?? {}), ...(local.jogadores ?? {}) },
    clubes: { ...(repo.clubes ?? {}), ...(local.clubes ?? {}) },
    novosJogadores: [...(repo.novosJogadores ?? []), ...(local.novosJogadores ?? [])],
  };
}
