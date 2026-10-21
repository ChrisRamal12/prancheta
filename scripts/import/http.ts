import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CACHE = join(import.meta.dirname, '..', '.cache', 'http');
mkdirSync(CACHE, { recursive: true });

export const USER_AGENT = 'PranchetaImporter/0.2 (jogo privado entre amigos; contato: ramalmaestrechristopher@gmail.com)';

let ultimo = 0;
let rede = 0;

async function esperar(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

/** GET JSON com cache em disco (scripts/.cache/http) e pausa educada entre requisições. */
export async function getJSON<T = unknown>(url: string, opts: { cache?: boolean } = {}): Promise<T> {
  const key = createHash('sha1').update(url).digest('hex');
  const file = join(CACHE, key + '.json');
  if (opts.cache !== false && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as T;
  for (let tent = 0; tent < 8; tent++) {
    const espera = 120 - (Date.now() - ultimo);
    if (espera > 0) await esperar(espera);
    ultimo = Date.now();
    try {
      const longa = url.length > 1200 && url.includes('?');
      const [base, qs] = url.split('?');
      const res = longa
        ? await fetch(base, { method: 'POST', headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: qs })
        : await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT, Accept: 'application/json' } });
      if (res.status === 429 || res.status >= 500) {
        await esperar(3000 * (tent + 1));
        continue;
      }
      const txt = await res.text();
      let json: T;
      try {
        json = JSON.parse(txt) as T;
      } catch {
        await esperar(3000 * (tent + 1));
        continue;
      }
      writeFileSync(file, txt);
      rede++;
      return json;
    } catch (e) {
      if (tent === 7) throw e;
      await esperar(2500 * (tent + 1));
    }
  }
  throw new Error('falha: ' + url);
}

export function requisicoesDeRede(): number {
  return rede;
}
