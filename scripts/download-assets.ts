/**
 * Script LOCAL e OPCIONAL: baixa escudos e fotos reais (Wikimedia Commons) para
 * apps/web/public/assets-local/ — pasta ignorada pelo git. As imagens reais NÃO entram no repositório.
 *
 *   npm run assets:local              (escudos + fotos de jogadores com foto no Commons)
 *   npm run assets:local -- escudos   (só escudos)
 *
 * Respeite as licenças de cada arquivo (muitos escudos são marcas registradas; uso privado).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const RAIZ = join(import.meta.dirname, '..');
const DEST = join(RAIZ, 'apps', 'web', 'public', 'assets-local');
const SEEDS = join(RAIZ, 'packages', 'data', 'seeds');
const UA = 'PranchetaAssets/0.1 (uso privado; ramalmaestrechristopher@gmail.com)';
const so = process.argv[2];

function urlCommons(arquivo: string, largura: number): string {
  const nome = arquivo.replace(/ /g, '_');
  const md5 = createHash('md5').update(nome).digest('hex');
  const ext = nome.toLowerCase().endsWith('.svg') ? '.png' : '';
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${md5[0]}/${md5.slice(0, 2)}/${encodeURIComponent(nome)}/${largura}px-${encodeURIComponent(nome)}${ext}`;
}

async function baixar(url: string, destino: string): Promise<boolean> {
  if (existsSync(destino)) return true;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!r.ok) return false;
    writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
    await new Promise((res) => setTimeout(res, 150));
    return true;
  } catch {
    return false;
  }
}

const manifest: { clubes: Record<string, string>; jogadores: Record<string, string> } = { clubes: {}, jogadores: {} };
mkdirSync(join(DEST, 'clubes'), { recursive: true });
mkdirSync(join(DEST, 'jogadores'), { recursive: true });

const clubes = JSON.parse(readFileSync(join(SEEDS, 'clubes.json'), 'utf8')) as { id: string; logo?: string }[];
let ok = 0;
for (const c of clubes) {
  if (!c.logo) continue;
  const arq = join(DEST, 'clubes', `${c.id}.png`);
  if (await baixar(urlCommons(c.logo, 128), arq)) {
    manifest.clubes[c.id] = `clubes/${c.id}.png`;
    ok++;
  }
}
console.log(`escudos: ${ok}`);
if (so !== 'escudos') {
  const jogadores = JSON.parse(readFileSync(join(SEEDS, 'jogadores.json'), 'utf8')) as { id: string; foto?: string }[];
  let n = 0;
  for (const j of jogadores) {
    if (!j.foto) continue;
    const arq = join(DEST, 'jogadores', `${j.id}.jpg`);
    if (await baixar(urlCommons(j.foto, 120), arq)) {
      manifest.jogadores[j.id] = `jogadores/${j.id}.jpg`;
      n++;
    }
  }
  console.log(`fotos: ${n}`);
}
writeFileSync(join(DEST, 'manifest.json'), JSON.stringify(manifest));
console.log('manifesto em apps/web/public/assets-local/manifest.json');
