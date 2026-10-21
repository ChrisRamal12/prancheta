import { get, set } from 'idb-keyval';
import type { Overrides } from '@prancheta/data';

const CHAVE = 'overrides';

export async function carregarOverridesLocais(): Promise<Overrides> {
  return (await get<Overrides>(CHAVE)) ?? {};
}

export async function salvarOverrideLocal(tipo: 'jogadores' | 'clubes', id: string, campos: Record<string, unknown>): Promise<void> {
  const o = await carregarOverridesLocais();
  const mapa = ((o[tipo] ??= {}) as Record<string, Record<string, unknown>>);
  mapa[id] = { ...(mapa[id] ?? {}), ...Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined)) };
  await set(CHAVE, o);
}

export function baixarOverrides(o: Overrides): void {
  const blob = new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'overrides.json';
  a.click();
  URL.revokeObjectURL(url);
}
