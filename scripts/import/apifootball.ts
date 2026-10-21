/**
 * Cliente da API-Football (api-sports.io) compartilhado pelos scripts de importação.
 *
 * Chave: crie `scripts/.env` (ignorado pelo git) com a linha
 *   APIFOOTBALL_KEY=sua-chave
 *
 * Todas as respostas ficam em cache (scripts/.cache/apifootball): repetir um script não gasta cota, e se o
 * limite diário do plano gratuito acabar, basta rodar de novo no dia seguinte — continua de onde parou.
 * O plano gratuito só libera as temporadas de 2022 a 2024.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..');
const CACHE = join(RAIZ, 'scripts', '.cache', 'apifootball');
mkdirSync(CACHE, { recursive: true });

function chave(): string {
  if (process.env.APIFOOTBALL_KEY) return process.env.APIFOOTBALL_KEY;
  const f = join(RAIZ, 'scripts', '.env');
  if (existsSync(f)) {
    const m = readFileSync(f, 'utf8').match(/^\s*APIFOOTBALL_KEY\s*=\s*(.+?)\s*$/m);
    if (m) return m[1].replace(/^["']|["']$/g, '');
  }
  throw new Error('Defina APIFOOTBALL_KEY em scripts/.env (veja o cabeçalho de scripts/import/apifootball.ts).');
}

export class LimiteAtingido extends Error {}
let restantes = Infinity;
let usadas = 0;

/** Requisições feitas à API nesta execução (as que vieram do cache não contam). */
export const requisicoesUsadas = () => usadas;

/** GET com cache em disco; não gasta cota com o que já foi baixado. */
export async function api<T>(caminho: string): Promise<T> {
  const arq = join(CACHE, caminho.replace(/[^a-z0-9]+/gi, '_') + '.json');
  if (existsSync(arq)) return JSON.parse(readFileSync(arq, 'utf8')) as T;
  if (restantes <= 0) throw new LimiteAtingido();
  let j: { errors?: Record<string, string> | unknown[]; response?: unknown } = {};
  let erros = '';
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    await new Promise((r) => setTimeout(r, 6500)); // plano gratuito: ~10 requisições/minuto
    const res = await fetch('https://v3.football.api-sports.io' + caminho, { headers: { 'x-apisports-key': chave() } });
    const rest = Number(res.headers.get('x-ratelimit-requests-remaining'));
    if (Number.isFinite(rest)) restantes = rest;
    j = (await res.json()) as typeof j;
    erros = j.errors && !Array.isArray(j.errors) ? Object.values(j.errors).join(' ') : '';
    // limite por minuto: espera e tenta de novo; limite diário: para (continua amanhã pelo cache)
    if (/per-minute|per minute/i.test(erros)) {
      await new Promise((r) => setTimeout(r, 61_000));
      continue;
    }
    break;
  }
  // só o limite diário interrompe; outras restrições do plano (ex.: página máxima) são erros comuns
  if (/request limit|requests? (for|per) (the|a) day|quota|suspended/i.test(erros)) throw new LimiteAtingido(erros);
  if (erros) throw new Error(`API-Football: ${erros}`);
  usadas++;
  writeFileSync(arq, JSON.stringify(j));
  return j as T;
}
