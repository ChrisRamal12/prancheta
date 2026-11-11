/**
 * Fotos de jogadores pela API-Football (api-sports.io): cada elenco (`/players/squads?team=`) vem com a foto
 * de cada jogador (media.api-sports.io). Só os IDs entram no repositório; as imagens são carregadas pelo navegador.
 *
 * Chave e cache: veja scripts/import/apifootball.ts.
 *
 *   npx tsx scripts/import/fotos-apifootball.ts            → atualiza packages/data/seeds/assets-remotos.json
 *   npx tsx scripts/import/fotos-apifootball.ts --br       → só clubes brasileiros
 *
 * O plano gratuito tem limite diário de requisições: todas as respostas ficam em cache
 * (scripts/.cache/apifootball) e, se o limite acabar, basta rodar de novo no dia seguinte — continua de onde parou.
 * Prioridade: Série A, Série B, clubes das copas continentais, Séries C/D e, por último, clubes estrangeiros.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ClubeSeed, JogadorSeed } from '../../packages/data/src/schema';
import { api, LimiteAtingido, requisicoesUsadas } from './apifootball';

const SEEDS = join(import.meta.dirname, '..', '..', 'packages', 'data', 'seeds');

interface TimeApi {
  team: { id: number; name: string; code: string | null; country: string };
}
interface SquadApi {
  response: { team: { id: number }; players: { id: number; name: string; number: number | null; position: string; photo: string; age: number }[] }[];
}

/** Nome do país na API a partir do código do nosso seed. */
const PAIS_API: Record<string, string> = {
  BRA: 'Brazil', ARG: 'Argentina', URU: 'Uruguay', PAR: 'Paraguay', CHI: 'Chile', COL: 'Colombia', ECU: 'Ecuador', PER: 'Peru', BOL: 'Bolivia', VEN: 'Venezuela',
  ENG: 'England', ESP: 'Spain', ITA: 'Italy', GER: 'Germany', FRA: 'France', POR: 'Portugal', NED: 'Netherlands', BEL: 'Belgium', TUR: 'Turkey', SCO: 'Scotland',
  KSA: 'Saudi-Arabia', USA: 'USA', MEX: 'Mexico', GRE: 'Greece', RUS: 'Russia', UKR: 'Ukraine', AUT: 'Austria', SUI: 'Switzerland', DEN: 'Denmark', SWE: 'Sweden',
  NOR: 'Norway', CZE: 'Czech-Republic', CRO: 'Croatia', SRB: 'Serbia', POL: 'Poland', JPN: 'Japan', KOR: 'South-Korea', CHN: 'China', QAT: 'Qatar', UAE: 'United-Arab-Emirates',
};

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ec|ac|afc|club|clube|de|da|do|futebol|football|futbol|esporte|sport|sporting|atletico|associacao|sociedade|cd|ca|se|cr)\b/g, ' ')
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

const POS_API: Record<string, JogadorSeed['pos'][]> = {
  Goalkeeper: ['GOL'],
  Defender: ['ZAG', 'LD', 'LE'],
  Midfielder: ['VOL', 'MC', 'MEI'],
  Attacker: ['ATA', 'PD', 'PE'],
};

const clubes = JSON.parse(readFileSync(join(SEEDS, 'clubes.json'), 'utf8')) as ClubeSeed[];
const jogadores = JSON.parse(readFileSync(join(SEEDS, 'jogadores.json'), 'utf8')) as JogadorSeed[];
const arqAssets = join(SEEDS, 'assets-remotos.json');
const assets = JSON.parse(readFileSync(arqAssets, 'utf8')) as { formato?: string; clubes: Record<string, string>; jogadores: Record<string, string> };

const prioridade = (c: ClubeSeed) => (c.divisao === 'A' ? 0 : c.divisao === 'B' ? 1 : c.tipo === 'continental' ? 2 : c.divisao ? 3 : c.pais === 'BRA' ? 4 : 5);
// --br: só clubes brasileiros (a cota diária vai toda para o Brasil)
const SO_BR = process.argv.includes('--br');
const alvos = [...clubes].filter((c) => PAIS_API[c.pais] && (!SO_BR || c.pais === 'BRA')).sort((a, b) => prioridade(a) - prioridade(b) || b.rep - a.rep);
const porClube = new Map<string, JogadorSeed[]>();
for (const j of jogadores) if (j.clube && !j.base) (porClube.get(j.clube) ?? porClube.set(j.clube, []).get(j.clube)!).push(j);

let fotos = 0;
let times = 0;
try {
  const timesPorPais = new Map<string, TimeApi[]>();
  for (const c of alvos) {
    const pais = PAIS_API[c.pais];
    if (!timesPorPais.has(pais)) timesPorPais.set(pais, ((await api<{ response: TimeApi[] }>(`/teams?country=${pais}`)).response ?? []));
    // time correspondente: maior semelhança de nome (nome completo, curto ou sigla)
    let melhor: TimeApi | null = null;
    let ms = 0;
    for (const t of timesPorPais.get(pais)!) {
      const s = Math.max(semelhanca(c.nome, t.team.name), semelhanca(c.curto, t.team.name), t.team.code && c.sigla === t.team.code ? 0.6 : 0);
      if (s > ms) {
        ms = s;
        melhor = t;
      }
    }
    if (!melhor || ms < 0.6) continue;
    let sq: SquadApi;
    try {
      sq = await api<SquadApi>(`/players/squads?team=${melhor.team.id}`);
    } catch (e) {
      // erro pontual da API num time (ex.: "This is on our side"): pula o time; só o limite diário interrompe
      if (e instanceof LimiteAtingido) throw e;
      console.log(`  pulei ${c.curto}: ${e instanceof Error ? e.message : e}`);
      continue;
    }
    const elencoApi = sq.response?.[0]?.players ?? [];
    times++;
    const nossos = porClube.get(c.id) ?? [];
    for (const pa of elencoApi) {
      if (!pa.photo || /\/0\.png$/.test(pa.photo)) continue;
      const cands = nossos
        .map((j) => ({ j, s: Math.max(semelhanca(j.apelido, pa.name), semelhanca(j.nome, pa.name)) + (pa.number && j.numero === pa.number ? 0.3 : 0) + (POS_API[pa.position]?.includes(j.pos) ? 0.1 : 0) }))
        .sort((a, b) => b.s - a.s);
      const top = cands[0];
      if (!top || top.s < 0.75) continue;
      // foto padronizada da API tem prioridade sobre a do Wikimedia (muitas são fotos de jogo)
      // a do Wikimedia fica como alternativa (usada se a da API não carregar na rede do jogador)
      const anterior = (assets.jogadores[top.j.id] ?? '').split('|').filter((x) => x && !x.startsWith('a:'))[0];
      assets.jogadores[top.j.id] = 'a:' + pa.id + (anterior ? '|' + anterior : '');
      fotos++;
    }
  }
} catch (e) {
  if (!(e instanceof LimiteAtingido)) throw e;
  console.log('Limite diário da API atingido — rode de novo amanhã para continuar (o cache guarda o que já veio).');
}
writeFileSync(arqAssets, JSON.stringify(assets));
console.log(`times casados: ${times} · fotos da API-Football: ${fotos} · requisições usadas agora: ${requisicoesUsadas()}`);
