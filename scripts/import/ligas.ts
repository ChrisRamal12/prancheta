/**
 * Ligas estrangeiras jogáveis: descobre quais clubes (já presentes em clubes.json) disputam cada liga
 * listada em LIGAS_MERCADO e grava packages/data/seeds/ligas.json.
 *
 *   npx tsx scripts/import/ligas.ts
 *
 * Usa as mesmas páginas da Wikipedia do importador (cache em scripts/.cache), sem reimportar elencos.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { candidatosDaPagina, resolverQids } from './participantes';
import { claimIds, entidades } from './wikidata';
import { LIGAS_MERCADO } from './tabelas';

const SEEDS = join(import.meta.dirname, '..', '..', 'packages', 'data', 'seeds');
const CLUBE_P31 = new Set(['Q476028', 'Q847017', 'Q13580678', 'Q20639856', 'Q1194951', 'Q103229495', 'Q4438121', 'Q12973014', 'Q15944511', 'Q17270000']);

const NOMES: Record<string, [string, string]> = {
  ENG1: ['Premier League', 'Premier League'],
  ENG2: ['EFL Championship', 'Championship'],
  ESP1: ['La Liga', 'La Liga'],
  ITA1: ['Serie A italiana', 'Serie A (ITA)'],
  GER1: ['Bundesliga', 'Bundesliga'],
  FRA1: ['Ligue 1', 'Ligue 1'],
  POR1: ['Liga Portugal', 'Liga Portugal'],
  NED1: ['Eredivisie', 'Eredivisie'],
  BEL1: ['Pro League (Bélgica)', 'Pro League'],
  TUR1: ['Süper Lig', 'Süper Lig'],
  SCO1: ['Premiership escocesa', 'Premiership'],
  KSA1: ['Saudi Pro League', 'Saudi Pro League'],
  USA1: ['Major League Soccer', 'MLS'],
  MEX1: ['Liga MX', 'Liga MX'],
  ARG1: ['Liga Profesional Argentina', 'Liga Argentina'],
  URU1: ['Campeonato Uruguaio', 'Uruguaio'],
  COL1: ['Liga BetPlay (Colômbia)', 'Colombiano'],
  CHI1: ['Campeonato Chileno', 'Chileno'],
  PAR1: ['Campeonato Paraguaio', 'Paraguaio'],
  ECU1: ['LigaPro (Equador)', 'Equatoriano'],
};

/** tamanho oficial das ligas (a seção "Teams" às vezes cita rebaixados e promovidos) */
const TAMANHO: Record<string, number> = { ENG1: 20, ENG2: 24, ESP1: 20, ITA1: 20, GER1: 18, FRA1: 18, POR1: 18, NED1: 18, BEL1: 16, TUR1: 18, KSA1: 18, MEX1: 18, ARG1: 30, URU1: 16, COL1: 20, CHI1: 16, PAR1: 12, ECU1: 16 };

interface ClubeLido {
  id: string;
  qid?: string;
  pais: string;
  tipo: string;
  rep: number;
}

const clubes = JSON.parse(readFileSync(join(SEEDS, 'clubes.json'), 'utf8')) as ClubeLido[];
const porQid = new Map(clubes.filter((c) => c.qid).map((c) => [c.qid!, c]));
const usados = new Set<string>();
const ligas: { id: string; pais: string; nome: string; curto: string; nivel: number; times: string[]; fonte: string }[] = [];

for (const l of LIGAS_MERCADO) {
  const nivel = l.segunda ? 2 : 1;
  const id = `${l.pais}${nivel}`;
  let melhor: string[] = [];
  let fonte = '';
  for (const pag of l.paginas) {
    const cands = await candidatosDaPagina('en', pag, /^(Teams|Clubs|Club information|Stadiums and locations|Stadia and locations|Teams and locations|Personnel and kits|Participating teams|Stadiums and personnel)/i);
    const res = await resolverQids(cands);
    const ents = await entidades(res.map((r) => r.qid));
    const ids: string[] = [];
    for (const r of res) {
      const c = porQid.get(r.qid);
      if (!c || c.pais !== l.pais || ids.includes(c.id) || usados.has(c.id)) continue;
      if (!claimIds(ents.get(r.qid), 'P31').some((x) => CLUBE_P31.has(x))) continue;
      ids.push(c.id);
    }
    if (ids.length > melhor.length) {
      melhor = ids;
      fonte = `en.wikipedia: ${pag}`;
    }
    if (melhor.length >= 12) break;
  }
  // ligas grandes demais pela página (ex.: MLS com 30) ficam como estão; muito pequenas são descartadas
  if (melhor.length < 8) {
    console.log(`  ${id}: só ${melhor.length} clubes encontrados — liga ignorada`);
    continue;
  }
  const tam = TAMANHO[id];
  if (tam && melhor.length > tam) {
    const rep = (x: string) => clubes.find((c) => c.id === x)?.rep ?? 0;
    melhor = [...melhor].sort((a, b) => rep(b) - rep(a)).slice(0, tam);
  }
  for (const c of melhor) usados.add(c);
  const [nome, curto] = NOMES[id] ?? [id, id];
  ligas.push({ id, pais: l.pais, nome, curto, nivel, times: melhor, fonte });
  console.log(`  ${id} ${nome}: ${melhor.length} clubes`);
}

writeFileSync(join(SEEDS, 'ligas.json'), JSON.stringify(ligas, null, 1));
console.log(`ligas.json: ${ligas.length} ligas, ${ligas.reduce((s, l) => s + l.times.length, 0)} clubes`);
