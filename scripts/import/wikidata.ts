import { getJSON } from './http';
import type { Lang } from './wiki';

export interface Claim {
  mainsnak: { datavalue?: { value: unknown; type: string } };
  qualifiers?: Record<string, { datavalue?: { value: unknown } }[]>;
  rank?: string;
}

export interface Entity {
  id: string;
  labels?: Record<string, { value: string }>;
  claims?: Record<string, Claim[]>;
  sitelinks?: Record<string, { title: string }>;
}

/** Títulos → QIDs via pageprops (lotes de 50). Retorna mapa título original → QID (e título resolvido). */
export async function qidsDeTitulos(lang: Lang, titulos: string[]): Promise<Map<string, { qid: string; titulo: string }>> {
  const out = new Map<string, { qid: string; titulo: string }>();
  const uniq = [...new Set(titulos)];
  for (let i = 0; i < uniq.length; i += 50) {
    const lote = uniq.slice(i, i + 50);
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(lote.join('|'))}`;
    const r = await getJSON<{
      query?: {
        normalized?: { from: string; to: string }[];
        redirects?: { from: string; to: string }[];
        pages?: { title: string; missing?: boolean; pageprops?: { wikibase_item?: string } }[];
      };
    }>(url);
    const q = r.query;
    if (!q) continue;
    const norm = new Map<string, string>();
    for (const n of q.normalized ?? []) norm.set(n.from, n.to);
    const red = new Map<string, string>();
    for (const n of q.redirects ?? []) red.set(n.from, n.to);
    const porTitulo = new Map<string, string>();
    for (const p of q.pages ?? []) if (p.pageprops?.wikibase_item) porTitulo.set(p.title, p.pageprops.wikibase_item);
    for (const t of lote) {
      let x = norm.get(t) ?? t;
      x = red.get(x) ?? x;
      const qid = porTitulo.get(x);
      if (qid) out.set(t, { qid, titulo: x });
    }
  }
  return out;
}

const cacheEnt = new Map<string, Entity>();

/** Entidades (claims, sitelinks, rótulos pt/en/es) em lotes de 50. */
export async function entidades(ids: string[]): Promise<Map<string, Entity>> {
  const out = new Map<string, Entity>();
  const faltam = [...new Set(ids)].filter((id) => {
    const c = cacheEnt.get(id);
    if (c) out.set(id, c);
    return !c;
  });
  for (let i = 0; i < faltam.length; i += 50) {
    const lote = faltam.slice(i, i + 50);
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${lote.join('|')}&props=claims|sitelinks|labels&languages=pt|en|es&format=json`;
    const r = await getJSON<{ entities?: Record<string, Entity> }>(url);
    for (const [id, e] of Object.entries(r.entities ?? {})) {
      // reduz memória: mantém só claims úteis
      const claims: Record<string, Claim[]> = {};
      for (const k of ['P31', 'P17', 'P569', 'P413', 'P552', 'P2048', 'P27', 'P1532', 'P54', 'P115', 'P1083', 'P6364', 'P465', 'P571', 'P159', 'P131', 'P1813', 'P154', 'P18', 'P279', 'P1449', 'P1477', 'P735', 'P734']) {
        if (e.claims?.[k]) claims[k] = e.claims[k];
      }
      const ent: Entity = { id, labels: e.labels, claims, sitelinks: e.sitelinks };
      cacheEnt.set(id, ent);
      out.set(id, ent);
    }
  }
  return out;
}

export function label(e: Entity | undefined, ...langs: string[]): string | undefined {
  if (!e?.labels) return undefined;
  for (const l of langs.length ? langs : ['pt', 'en', 'es']) if (e.labels[l]) return e.labels[l].value;
  return undefined;
}

export function claimIds(e: Entity | undefined, prop: string): string[] {
  return (e?.claims?.[prop] ?? [])
    .filter((c) => c.rank !== 'deprecated')
    .map((c) => (c.mainsnak.datavalue?.value as { id?: string } | undefined)?.id)
    .filter((x): x is string => !!x);
}

export function claimTime(e: Entity | undefined, prop: string): string | undefined {
  const c = e?.claims?.[prop]?.find((x) => x.rank === 'preferred') ?? e?.claims?.[prop]?.[0];
  const v = c?.mainsnak.datavalue?.value as { time?: string } | undefined;
  return v?.time;
}

export function claimQuantity(e: Entity | undefined, prop: string): number | undefined {
  const c = e?.claims?.[prop]?.find((x) => x.rank === 'preferred') ?? e?.claims?.[prop]?.[0];
  const v = c?.mainsnak.datavalue?.value as { amount?: string; unit?: string } | undefined;
  if (!v?.amount) return undefined;
  return parseFloat(v.amount);
}

export function claimString(e: Entity | undefined, prop: string, lang?: string): string | undefined {
  for (const c of e?.claims?.[prop] ?? []) {
    const v = c.mainsnak.datavalue?.value;
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object' && 'text' in (v as object)) {
      const mv = v as { text: string; language: string };
      if (!lang || mv.language === lang) return mv.text;
    }
  }
  return undefined;
}

export function nSitelinks(e: Entity | undefined): number {
  return Object.keys(e?.sitelinks ?? {}).filter((k) => k.endsWith('wiki') && !k.startsWith('commons')).length;
}

export function titulo(e: Entity | undefined, lang: Lang): string | undefined {
  return e?.sitelinks?.[`${lang}wiki`]?.title;
}
