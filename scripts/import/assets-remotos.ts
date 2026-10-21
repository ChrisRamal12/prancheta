/**
 * Manifesto de imagens REMOTAS (escudos e fotos reais servidos pelo Wikimedia, carregados pelo navegador).
 * Nenhuma imagem entra no repositório: o arquivo guarda só as URLs das miniaturas.
 *  - escudo: imagem/logo do infobox do artigo do clube (Commons ou arquivo local da Wikipedia em inglês);
 *  - foto: P18 da Wikidata (Commons).
 *
 *   npx tsx scripts/import/assets-remotos.ts   → packages/data/seeds/assets-remotos.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ClubeSeed, JogadorSeed } from '../../packages/data/src/schema';
import { getJSON } from './http';

const DIR = join(import.meta.dirname, '..', '..', 'packages', 'data', 'seeds');
/** URLs guardadas sem esquema/host repetidos: "t:" = thumb.wikimedia.org/wikipedia/, "u:" = upload.wikimedia.org/wikipedia/. */
function compactar(u: string): string | null {
  const semQuery = u.split('?')[0];
  if (semQuery.startsWith('https://thumb.wikimedia.org/wikipedia/')) return 't:' + semQuery.slice('https://thumb.wikimedia.org/wikipedia/'.length);
  if (semQuery.startsWith('https://upload.wikimedia.org/wikipedia/')) return 'u:' + semQuery.slice('https://upload.wikimedia.org/wikipedia/'.length);
  return null;
}

interface Pagina {
  title: string;
  missing?: boolean;
  known?: boolean;
  revisions?: { slots?: { main?: { content?: string } } }[];
  imageinfo?: { thumburl?: string; url?: string }[];
}
interface Resp {
  query?: { pages?: Pagina[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] };
}

async function lotes<T>(itens: string[], tam: number, f: (lote: string[]) => Promise<T>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < itens.length; i += tam) out.push(await f(itens.slice(i, i + tam)));
  return out;
}

function resolver(r: Resp, lote: string[]): Map<string, Pagina> {
  const alias = new Map<string, string>();
  for (const x of [...(r.query?.normalized ?? []), ...(r.query?.redirects ?? [])]) alias.set(x.from, x.to);
  const porTitulo = new Map((r.query?.pages ?? []).map((p) => [p.title, p]));
  const out = new Map<string, Pagina>();
  for (const t of lote) {
    let a = t;
    for (let k = 0; k < 3 && alias.has(a); k++) a = alias.get(a)!;
    const p = porTitulo.get(a);
    if (p && (!p.missing || p.known)) out.set(t, p);
  }
  return out;
}

/** Arquivo de escudo no infobox do clube. */
function arquivoEscudo(texto: string): string | null {
  const m = texto.match(/\|\s*(?:image|logo|current_logo|crest|escudo|imagem)\s*=\s*([^\n|]+)/i);
  if (!m) return null;
  let a = m[1].replace(/<!--.*?-->/g, '').replace(/\[\[(?:File|Image|Ficheiro|Arquivo):([^|\]]+).*$/i, '$1').trim();
  a = a.replace(/^(?:File|Image|Ficheiro|Arquivo):/i, '').trim();
  return /\.(svg|png|jpe?g|gif|webp)$/i.test(a) ? a : null;
}

/** URL de miniatura de cada arquivo (wiki 'en' resolve também arquivos do Commons). */
async function miniaturas(wiki: 'en.wikipedia' | 'commons.wikimedia', arquivos: string[], largura: number): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  await lotes([...new Set(arquivos)], 50, async (lote) => {
    const titulos = lote.map((a) => 'File:' + a);
    const url = `https://${wiki}.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url&iiurlwidth=${largura}&titles=${encodeURIComponent(titulos.join('|'))}`;
    const r = await getJSON<Resp>(url);
    const pags = resolver(r, titulos);
    lote.forEach((a, i) => {
      const ii = pags.get(titulos[i])?.imageinfo?.[0];
      const u = ii?.thumburl ?? ii?.url;
      const c = u ? compactar(u) : null;
      if (c) out.set(a, c);
    });
  });
  return out;
}

const clubes = JSON.parse(readFileSync(join(DIR, 'clubes.json'), 'utf8')) as (ClubeSeed & { logo?: string })[];
const jogadores = JSON.parse(readFileSync(join(DIR, 'jogadores.json'), 'utf8')) as JogadorSeed[];

// escudos: logo da Wikidata (Commons) e, na falta, o arquivo do infobox (en/pt)
const arqClube = new Map<string, { wiki: 'en.wikipedia' | 'commons.wikimedia'; arq: string }>();
for (const c of clubes) if (c.logo) arqClube.set(c.id, { wiki: 'commons.wikimedia', arq: c.logo });
const semLogo = clubes.filter((c) => !arqClube.has(c.id) && c.wiki?.startsWith('en:'));
await lotes(semLogo.map((c) => c.wiki!.slice(3)), 50, async (lote) => {
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=revisions&rvprop=content&rvslots=main&rvsection=0&titles=${encodeURIComponent(lote.join('|'))}`;
  const pags = resolver(await getJSON<Resp>(url), lote);
  for (const c of semLogo) {
    const p = pags.get(c.wiki!.slice(3));
    const a = p && arquivoEscudo(p.revisions?.[0]?.slots?.main?.content ?? '');
    if (a) arqClube.set(c.id, { wiki: 'en.wikipedia', arq: a });
  }
});
const urlsEnClube = await miniaturas('en.wikipedia', [...arqClube.values()].map((x) => x.arq), 120);
const manifesto = { formato: 'compacto-1', clubes: {} as Record<string, string>, jogadores: {} as Record<string, string> };
for (const [id, x] of arqClube) {
  const u = urlsEnClube.get(x.arq);
  if (u) manifesto.clubes[id] = u;
}
console.log(`escudos: ${Object.keys(manifesto.clubes).length}/${clubes.length}`);

// fotos (Commons)
const comFoto = jogadores.filter((j) => j.foto);
const urlsFoto = await miniaturas('commons.wikimedia', comFoto.map((j) => j.foto!), 120);
for (const j of comFoto) {
  const u = urlsFoto.get(j.foto!);
  if (u) manifesto.jogadores[j.id] = u;
}
console.log(`fotos: ${Object.keys(manifesto.jogadores).length}/${comFoto.length}`);
writeFileSync(join(DIR, 'assets-remotos.json'), JSON.stringify(manifesto));
console.log('→ packages/data/seeds/assets-remotos.json');
