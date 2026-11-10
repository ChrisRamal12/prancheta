/**
 * Mais fotos de jogadores pela API-Football: `/players?team=&season=` traz a foto E a data de nascimento,
 * então o casamento é mais seguro que só pelo nome (e acha quem trocou de clube, porque compara com todos).
 * Complementa o fotos-apifootball.ts (`/players/squads`), que não traz nascimento.
 *
 *   npx tsx scripts/import/fotos-temporada-apifootball.ts [máximo de requisições, padrão 90]
 *
 * Plano gratuito: 100 requisições por dia e só as temporadas de 2022 a 2024. Tudo fica em cache: basta rodar
 * de novo no dia seguinte para continuar. Prioridade: clubes da Série A, depois B, C e D, com mais fotos faltando.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ClubeSeed, JogadorSeed } from '../../packages/data/src/schema';
import { api, LimiteAtingido, requisicoesUsadas } from './apifootball';

const SEEDS = join(import.meta.dirname, '..', '..', 'packages', 'data', 'seeds');
const TEMPORADA = 2024;
const MAX_REQ = Number(process.argv[2] ?? 90);
const MAX_PAGINAS = 3;

interface TimeApi {
  team: { id: number; name: string; code: string | null };
}
interface JogadoresApi {
  paging: { current: number; total: number };
  response: { player: { id: number; name: string; firstname: string | null; lastname: string | null; birth: { date: string | null }; photo: string } }[];
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const tokens = (s: string) => new Set(norm(s).split(' ').filter((t) => t.length > 1));
function semelhanca(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / Math.min(A.size, B.size);
}
const semTime = (s: string) =>
  norm(s)
    .replace(/\b(fc|ec|sc|ac|clube|de|da|do|futebol|esporte|atletico|associacao|sociedade|cr|se|ca)\b/g, ' ')
    .trim();

const clubes = JSON.parse(readFileSync(join(SEEDS, 'clubes.json'), 'utf8')) as ClubeSeed[];
const jogadores = JSON.parse(readFileSync(join(SEEDS, 'jogadores.json'), 'utf8')) as JogadorSeed[];
const arqAssets = join(SEEDS, 'assets-remotos.json');
const assets = JSON.parse(readFileSync(arqAssets, 'utf8')) as { formato?: string; clubes: Record<string, string>; jogadores: Record<string, string> };

const temApi = (id: string) => (assets.jogadores[id] ?? '').startsWith('a:');
// quem ainda não tem foto da API, por data de nascimento (só nascimentos reais; estimados não servem para confirmar)
const porNasc = new Map<string, JogadorSeed[]>();
for (const j of jogadores) {
  if (j.base || j.nascEstimado || temApi(j.id)) continue;
  (porNasc.get(j.nasc) ?? porNasc.set(j.nasc, []).get(j.nasc)!).push(j);
}

const faltando = new Map<string, number>();
for (const j of jogadores) if (j.clube && !j.base && !temApi(j.id)) faltando.set(j.clube, (faltando.get(j.clube) ?? 0) + 1);
const ordemDiv: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };
const alvos = clubes.filter((c) => c.pais === 'BRA' && c.divisao && faltando.get(c.id)).sort((a, b) => ordemDiv[a.divisao!] - ordemDiv[b.divisao!] || faltando.get(b.id)! - faltando.get(a.id)!);

let novas = 0;
let times = 0;
const antes = alvos.reduce((s, c) => s + faltando.get(c.id)!, 0);
try {
  const lista = (await api<{ response: TimeApi[] }>('/teams?country=Brazil')).response ?? [];
  fora: for (const c of alvos) {
    let melhor: TimeApi | null = null;
    let ms = 0;
    for (const t of lista) {
      const s = Math.max(semelhanca(semTime(c.nome), semTime(t.team.name)), semelhanca(semTime(c.curto), semTime(t.team.name)), t.team.code && c.sigla === t.team.code ? 0.6 : 0);
      if (s > ms) {
        ms = s;
        melhor = t;
      }
    }
    if (!melhor || ms < 0.6) continue;
    times++;
    for (let pag = 1; pag <= MAX_PAGINAS; pag++) {
      if (requisicoesUsadas() >= MAX_REQ) break fora;
      let r: JogadoresApi;
      try {
        r = await api<JogadoresApi>(`/players?team=${melhor.team.id}&season=${TEMPORADA}&page=${pag}`);
      } catch (e) {
        if (e instanceof LimiteAtingido) throw e;
        console.log(`  pulei ${c.curto} p.${pag}: ${e instanceof Error ? e.message : e}`);
        break;
      }
      for (const { player: pa } of r.response ?? []) {
        if (!pa.photo || !pa.birth?.date || /\/0\.png$/.test(pa.photo)) continue;
        const nome = [pa.name, `${pa.firstname ?? ''} ${pa.lastname ?? ''}`];
        // mesma data de nascimento + nome parecido
        const cand = (porNasc.get(pa.birth.date) ?? [])
          .filter((j) => !temApi(j.id))
          .map((j) => ({ j, s: Math.max(...nome.flatMap((n) => [semelhanca(j.apelido, n), semelhanca(j.nome, n)])) }))
          .sort((a, b) => b.s - a.s)[0];
        if (!cand || cand.s < 0.5) continue;
        const anterior = (assets.jogadores[cand.j.id] ?? '').split('|').filter(Boolean)[0];
        assets.jogadores[cand.j.id] = 'a:' + pa.id + (anterior ? '|' + anterior : '');
        novas++;
      }
      if (pag >= (r.paging?.total ?? 1)) break;
    }
    // salva a cada clube: se o processo cair, o que veio fica
    writeFileSync(arqAssets, JSON.stringify(assets));
  }
} catch (e) {
  if (!(e instanceof LimiteAtingido)) throw e;
  console.log('Limite diário da API atingido: rode de novo amanhã para continuar (o cache guarda o que já veio).');
}
writeFileSync(arqAssets, JSON.stringify(assets));
console.log(`clubes consultados: ${times} · faltavam: ${antes} · fotos novas: ${novas} · requisições usadas: ${requisicoesUsadas()}`);
