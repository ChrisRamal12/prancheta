/**
 * Desempenho por temporada pela API-Football: nota média, minutos, gols e assistências de cada jogador
 * das ligas brasileiras. Usado como histórico no ajuste de overall (scripts/import/desempenho.ts).
 *
 *   npx tsx scripts/import/desempenho-apifootball.ts [temporada=2024]
 *     → scripts/.cache/desempenho-<temporada>.json (local, não versionado: dados da API)
 *
 * O plano gratuito só libera 2022–2024, 100 requisições por dia e no máximo a página 3 de cada consulta,
 * por isso a busca é feita time a time (cada página traz 20 jogadores). O cache permite continuar no dia
 * seguinte. Chave e cache: scripts/import/apifootball.ts.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { api, LimiteAtingido, requisicoesUsadas } from './apifootball';

const temporada = Number(process.argv[2] ?? 2024);
/** Série A e Série B (IDs de liga da API). */
const LIGAS: Record<number, string> = { 71: 'A', 72: 'B' };

interface EstatApi {
  team: { id: number; name: string };
  league: { id: number };
  games: { appearences: number | null; lineups: number | null; minutes: number | null; position: string | null; rating: string | null };
  goals: { total: number | null; assists: number | null; conceded: number | null; saves: number | null };
}
interface TimesApi {
  response: { team: { id: number; name: string } }[];
}
interface PaginaApi {
  paging: { current: number; total: number };
  response: { player: { id: number; name: string; birth: { date: string | null } }; statistics: EstatApi[] }[];
}

export interface Desempenho {
  nome: string;
  nasc: string | null;
  liga: string;
  time: string;
  jogos: number;
  titular: number;
  minutos: number;
  /** nota média da API (escala 0–10), ponderada pelos minutos */
  nota: number | null;
  gols: number;
  assist: number;
  posicao: string | null;
}

const saida: Record<number, Desempenho> = {};
let completo = true;
try {
  for (const [liga, nome] of Object.entries(LIGAS)) {
    const times = (await api<TimesApi>(`/teams?league=${liga}&season=${temporada}`)).response ?? [];
    // buscando time a time, quem trocou de clube aparece nas duas respostas (com as mesmas linhas): processa uma vez só
    const vistos = new Set<number>();
    for (const [k, { team }] of times.entries()) {
      for (let pagina = 1, total = 1; pagina <= Math.min(total, 3); pagina++) {
        const r = await api<PaginaApi>(`/players?team=${team.id}&season=${temporada}&page=${pagina}`);
        total = r.paging?.total ?? 1;
        for (const { player, statistics } of r.response ?? []) {
          if (vistos.has(player.id)) continue;
          vistos.add(player.id);
          // uma linha por clube na liga: soma, com a nota ponderada pelos minutos
          const linhas = statistics.filter((x) => x.league.id === Number(liga) && (x.games.minutes ?? 0) > 0);
          if (!linhas.length) continue;
          // jogou nas duas séries: fica a da Série A
          if (saida[player.id]?.liga === 'A') continue;
          const minutos = linhas.reduce((t, x) => t + (x.games.minutes ?? 0), 0);
          const comNota = linhas.filter((x) => x.games.rating);
          const minNota = comNota.reduce((t, x) => t + (x.games.minutes ?? 0), 0);
          saida[player.id] = {
            nome: player.name,
            nasc: player.birth.date,
            liga: nome,
            time: linhas.map((x) => x.team.name).join(' / '),
            jogos: linhas.reduce((t, x) => t + (x.games.appearences ?? 0), 0),
            titular: linhas.reduce((t, x) => t + (x.games.lineups ?? 0), 0),
            minutos,
            nota: minNota ? comNota.reduce((t, x) => t + Number(x.games.rating) * (x.games.minutes ?? 0), 0) / minNota : null,
            gols: linhas.reduce((t, x) => t + (x.goals.total ?? 0), 0),
            assist: linhas.reduce((t, x) => t + (x.goals.assists ?? 0), 0),
            posicao: linhas[0].games.position,
          };
        }
        process.stdout.write(`Série ${nome} ${temporada}: time ${k + 1}/${times.length}, página ${pagina}/${Math.min(total, 3)}   `);
      }
    }
    console.log();
  }
} catch (e) {
  if (!(e instanceof LimiteAtingido)) throw e;
  completo = false;
  console.log('\nLimite diário da API atingido — rode de novo amanhã para completar (o cache guarda o que já veio).');
}
const arq = join(import.meta.dirname, '..', '.cache', `desempenho-${temporada}.json`);
writeFileSync(arq, JSON.stringify(saida));
console.log(`${Object.keys(saida).length} jogadores com minutos em ${temporada}${completo ? '' : ' (parcial)'} · requisições usadas agora: ${requisicoesUsadas()} → ${arq}`);
