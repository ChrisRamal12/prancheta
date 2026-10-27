import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Seeds, Overrides } from '../packages/data/src/build';

const DIR = join(import.meta.dirname, '..', 'packages', 'data', 'seeds');

export function temSeeds(): boolean {
  return existsSync(join(DIR, 'clubes.json')) && existsSync(join(DIR, 'jogadores.json'));
}

export function lerSeeds(): Seeds {
  const ler = (f: string) => JSON.parse(readFileSync(join(DIR, f), 'utf8'));
  return {
    clubes: ler('clubes.json'),
    jogadores: ler('jogadores.json'),
    selecoes: ler('selecoes.json'),
    estaduais: ler('estaduais.json'),
    rivalidades: ler('rivalidades.json'),
    ligas: existsSync(join(DIR, 'ligas.json')) ? ler('ligas.json') : [],
    participantes: ler('participantes-2026.json'),
    meta: ler('meta.json'),
  };
}

export function lerOverrides(): Overrides | undefined {
  const f = join(DIR, 'overrides.json');
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Overrides) : undefined;
}
