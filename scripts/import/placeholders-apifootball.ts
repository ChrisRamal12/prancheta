/**
 * Tira do manifesto as imagens da API-Football que são o aviso genérico "image not available": a CDN devolve
 * esse PNG com status 200 quando não tem o escudo/foto, então o navegador não cai na próxima fonte sozinho.
 *
 *   npx tsx scripts/import/placeholders-apifootball.ts      → atualiza packages/data/seeds/assets-remotos.json
 *
 * Baixa cada imagem `e:`/`a:` uma vez (não gasta cota da API; o hash fica em scripts/.cache/apifootball-imagens.json).
 * Imagem genérica = o mesmo arquivo repetido em vários ids diferentes.
 * Base das imagens: IMG_BASE (padrão: o proxy do site, que funciona mesmo onde o DNS não resolve media.api-sports.io).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..');
const ARQ = join(RAIZ, 'packages', 'data', 'seeds', 'assets-remotos.json');
const CACHE = join(RAIZ, 'scripts', '.cache', 'apifootball-imagens.json');
const BASE = process.env.IMG_BASE ?? 'https://pranchetafc.vercel.app/img/af';

const assets = JSON.parse(readFileSync(ARQ, 'utf8')) as { clubes: Record<string, string>; jogadores: Record<string, string> };
const hashes: Record<string, string> = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};

const url = (v: string) => `${BASE}/${v.startsWith('e:') ? 'teams' : 'players'}/${v.slice(2)}.png`;
const daApi = new Set<string>();
for (const o of [assets.clubes, assets.jogadores]) for (const v of Object.values(o)) for (const x of v.split('|')) if (x.startsWith('e:') || x.startsWith('a:')) daApi.add(x);

const faltam = [...daApi].filter((x) => !hashes[x]);
console.log(`imagens da API: ${daApi.size} · a baixar: ${faltam.length}`);
let feitos = 0;
async function baixar(x: string): Promise<void> {
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch(url(x));
      if (r.status === 404) {
        hashes[x] = '404';
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      hashes[x] = createHash('md5').update(Buffer.from(await r.arrayBuffer())).digest('hex');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1500 * (t + 1)));
    }
  }
}
const fila = [...faltam];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (fila.length) {
      await baixar(fila.shift()!);
      if (++feitos % 250 === 0) {
        console.log(`  ${feitos}/${faltam.length}`);
        writeFileSync(CACHE, JSON.stringify(hashes));
      }
    }
  }),
);
writeFileSync(CACHE, JSON.stringify(hashes));

// o mesmo arquivo em 3+ ids diferentes do mesmo tipo = aviso genérico
const contagem = new Map<string, number>();
for (const x of daApi) if (hashes[x]) contagem.set(x[0] + hashes[x], (contagem.get(x[0] + hashes[x]) ?? 0) + 1);
const ruim = (x: string) => hashes[x] === '404' || (contagem.get(x[0] + hashes[x]) ?? 0) >= 3;
let removidos = 0;
for (const o of [assets.clubes, assets.jogadores])
  for (const [k, v] of Object.entries(o)) {
    const partes = v.split('|');
    const boas = partes.filter((x) => !((x.startsWith('e:') || x.startsWith('a:')) && ruim(x)));
    if (boas.length === partes.length) continue;
    removidos += partes.length - boas.length;
    if (boas.length) o[k] = boas.join('|');
    else delete o[k];
  }
writeFileSync(ARQ, JSON.stringify(assets));
const genericos = [...contagem].filter(([, n]) => n >= 3).map(([h, n]) => `${h} ×${n}`);
console.log(`genéricas: ${genericos.join(', ') || 'nenhuma'} · removidas do manifesto: ${removidos}`);
