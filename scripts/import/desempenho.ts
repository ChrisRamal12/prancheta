/**
 * Reavaliação do overall dos jogadores das Séries A e B pelo desempenho atual e pelo histórico recente.
 *
 * Fontes:
 *  - ESPN (API pública), temporada atual: jogos, entradas do banco, gols, assistências, defesas e gols sofridos
 *    de cada jogador, e a classificação. Cache por dia em scripts/.cache/espn/<data> (rodar no dia seguinte busca de novo);
 *  - ESPN, temporada anterior inteira (histórico): o mesmo, das Séries A e B de 2025 — scripts/.cache/espn/2025;
 *  - API-Football, temporada 2024 (histórico; opcional): nota média e minutos — scripts/.cache/desempenho-2024.json,
 *    gerado por scripts/import/desempenho-apifootball.ts;
 *  - pesquisa editorial na web (convocações, prêmios e destaques da temporada), em CONVOCADOS e DESTAQUES abaixo.
 *
 *   npx tsx scripts/import/desempenho.ts
 *     → packages/data/seeds/desempenho.json (ajuste por jogador, versionado: só o resultado, não os dados brutos)
 *     → packages/data/seeds/jogadores.json (aplica o ajuste)
 *     → docs/DESEMPENHO.md (relatório por clube: antes, depois e motivo)
 *
 * O ajuste é calculado sobre o overall anterior (guardado em `ovrAntesDesempenho`), então rodar de novo não acumula.
 * O enriquecimento (scripts/import/enriquecer.ts) reaplica desempenho.json depois da curadoria.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ClubeSeed, JogadorSeed } from '../../packages/data/src/schema';
import { CURADORIA } from './curadoria';

const RAIZ = join(import.meta.dirname, '..', '..');
const SEEDS = join(RAIZ, 'packages', 'data', 'seeds');
const HOJE = new Date().toISOString().slice(0, 10);
const TEMPORADA = 2026;
const CACHE_ATUAL = join(RAIZ, 'scripts', '.cache', 'espn', HOJE);
const CACHE_HIST = join(RAIZ, 'scripts', '.cache', 'espn', String(TEMPORADA - 1));

type Jog = JogadorSeed & { ovrAntesDesempenho?: number; potAntesDesempenho?: number };

/** Convocados da Seleção que jogam no Brasil (listas de 9/set e 29/out/2026). */
export const CONVOCADOS: [string, string][] = [
  ['Hugo Souza', 'corinthians'], ['Pedro Morisco', 'coritiba'], ['Otávio', 'cruzeiro'], ['Arthur Dias', 'athletico-paranaense'],
  ['Matheuzinho', 'corinthians'], ['Breno Bidon', 'corinthians'], ['Danilo Santos', 'botafogo'], ['Gabriel Bontempo', 'santos'],
  ['Pedro', 'flamengo'], ['Samuel Lino', 'flamengo'], ['Jonathan Jesus', 'cruzeiro'], ['André', 'corinthians'],
];

/**
 * Destaques da temporada 2026 com overall fixado pela pesquisa. Formato: [nome, clube, overall, motivo].
 * Revisão de 11/nov/2026: artilharia após a 34ª rodada (Wikipédia, Rodada a Rodada), prêmios de Jogador e Goleiro do
 * Mês (Betano), convocação de 29/out/2026 (Netflu, VAVEL) e destaques da Série B (Lance!, 11/11/2026).
 * Da revisão de out/2026: ranking de notas Sofascore após 28 rodadas (Bem Paraná) e melhores por posição (Flashscore).
 */
export const DESTAQUES: [string, string, number, string][] = [
  // Série A: artilharia e participação em gols (34 rodadas)
  ['Kevin Viveros', 'athletico-paranaense', 79, 'artilheiro do Brasileirão (21 gols em 34 rodadas)'],
  ['Pedro', 'flamengo', 83, 'vice-artilheiro (20 gols) do líder, Jogador do Mês (abril), convocado em setembro'],
  ['Gabriel Barbosa', 'santos', 78, '3º artilheiro (15 gols)'],
  ['Kaio Jorge', 'cruzeiro', 78, '4º artilheiro (14 gols) do 3º colocado'],
  ['Carlos Vinícius', 'gremio', 76, '11 gols, Jogador do Mês (fevereiro)'],
  ['Jonathan Calleri', 'sao-paulo', 77, 'artilheiro do São Paulo'],
  ['José Manuel López', 'palmeiras', 80, 'artilheiro do Palmeiras, Jogador do Mês (maio)'],
  ['John Kennedy', 'fluminense', 75, 'artilheiro do Fluminense na temporada'],
  ['Johan Carbonero', 'internacional', 74, 'artilheiro do Inter no Brasileirão'],
  ['Neymar', 'santos', 80, 'decisivo quando joga, mas com sequência de lesões; fora da convocação'],
  // Série A: prêmios, notas e listas de melhores
  ['Danilo Santos', 'botafogo', 80, 'convocado (set e out), Jogador do Mês (março), líder em nota Sofascore'],
  ['Samuel Lino', 'flamengo', 81, '12 gols, Jogador do Mês (agosto), convocado em setembro'],
  ['Matheus Pereira', 'cruzeiro', 81, 'Jogador do Mês (julho), líder de passes decisivos'],
  ['Andreas Pereira', 'palmeiras', 80, 'líder de assistências no 1º turno'],
  ['Tiago Volpi', 'red-bull-bragantino', 76, 'melhor goleiro brasileiro no ranking Sofascore (7,33)'],
  ['Carlos Miguel', 'palmeiras', 79, 'titular e destaque entre os goleiros (Flashscore)'],
  ['Luciano Juba', 'bahia', 78, '11 gols como lateral, 2º lateral em nota Sofascore'],
  ['David Duarte', 'bahia', 75, 'zagueiro na seleção Sofascore do campeonato (7,20)'],
  ['Igor Formiga', 'mirassol', 72, 'lateral na seleção Sofascore do campeonato (7,01)'],
  ['Lucas Esquivel', 'athletico-paranaense', 77, 'único estrangeiro no top 10 de notas Sofascore (7,23)'],
  ['Gastón Benavídez', 'athletico-paranaense', 74, 'lateral na seleção Sofascore dos estrangeiros (7,06)'],
  ['Lucas Romero', 'cruzeiro', 77, 'volante na seleção Sofascore dos estrangeiros (7,08)'],
  ['Josué Pesqueira', 'coritiba', 75, 'meia na seleção Sofascore (7,04), 8 assistências'],
  ['Lucho Acosta', 'fluminense', 77, 'meia na seleção Sofascore dos estrangeiros (7,05)'],
  ['Cristian Pavon', 'gremio', 74, 'na seleção Sofascore dos estrangeiros (7,10)'],
  ['Léo Pereira', 'flamengo', 80, 'melhor zagueiro do Brasileirão (Flashscore), na seleção de brasileiros por nota'],
  ['Fabrício Bruno', 'cruzeiro', 77, 'comanda a defesa do Cruzeiro (Flashscore)'],
  ['Alexander Barboza', 'palmeiras', 77, 'entre os melhores zagueiros do Brasileirão (Flashscore)'],
  // Série A: convocados
  ['Hugo Souza', 'corinthians', 79, 'convocado, goleiro frequente na Seleção'],
  ['Pedro Morisco', 'coritiba', 76, 'convocado em setembro e outubro'],
  ['Otávio', 'cruzeiro', 75, 'convocado pela 1ª vez (set/2026)'],
  ['Arthur Dias', 'athletico-paranaense', 77, 'convocado em setembro e outubro, titular do Athletico'],
  ['Matheuzinho', 'corinthians', 78, 'convocado (set/2026)'],
  ['Breno Bidon', 'corinthians', 77, 'convocado (set/2026)'],
  ['Gabriel Bontempo', 'santos', 76, 'convocado em setembro e outubro, titular do Santos'],
  ['Jonathan Jesus', 'cruzeiro', 75, 'convocado pela 1ª vez (out/2026)'],
  ['André', 'corinthians', 75, 'convocado pela 1ª vez (out/2026)'],
  // Série B (Lance!, 11/11/2026)
  ['Mikael', 'clube-de-regatas-brasil', 70, 'artilheiro da Série B (18 gols e 4 assist.)'],
  ['Rômulo', 'novorizontino', 70, '12 gols e 10 assist. na Série B'],
  ['Lucas Rodrigues', 'goias', 64, 'volante de 19 anos, 6 gols na temporada'],
];

/** Overall mínimo e máximo do elenco profissional de um clube da Série A. */
const FAIXA_SERIE_A: [number, number] = [68, 86];
/** abaixo disso, o overall é comprimido para dentro da faixa (68 até este valor) */
const COMPRIME_ATE = 72;

/**
 * Os 50 melhores do Brasileirão pelo índice Elo do Football Ranked (12/nov/2026, via Coluna do Fla).
 * O Elo pesa minutos em campo e os resultados do time, por isso vale como piso, não como nota fixa:
 * 1º → 85, 50º → 75 (proporcional à pontuação). Formato: [nome, clube, Elo].
 */
const RANKING_ELO: [string, string, number][] = [
  ['Lucas Paquetá', 'flamengo', 1621], ['Léo Pereira', 'flamengo', 1565], ['Samuel Lino', 'flamengo', 1565], ['Jhon Arias', 'palmeiras', 1560],
  ['Pedro', 'flamengo', 1537], ['Arrascaeta', 'flamengo', 1531], ['Gonzalo Plata', 'flamengo', 1526], ['Léo Ortiz', 'flamengo', 1521],
  ['Rodinei', 'santos', 1518], ['Gustavo Gómez', 'palmeiras', 1513], ['Matheus Pereira', 'cruzeiro', 1511], ['José López', 'palmeiras', 1510],
  ['Danilo', 'flamengo', 1508], ['Agustín Rossi', 'flamengo', 1507], ['Maurício', 'palmeiras', 1501], ['Jorge Carrascal', 'flamengo', 1495],
  ['Gabriel Barbosa', 'santos', 1494], ['Emerson Royal', 'flamengo', 1488], ['Guillermo Varela', 'flamengo', 1485], ['Ayrton Lucas', 'flamengo', 1480],
  ['Agustín Giay', 'palmeiras', 1477], ['Jorginho', 'flamengo', 1472], ['Kaio Jorge', 'cruzeiro', 1466], ['Fred', 'atletico-mineiro', 1465],
  ['Joaquín Piquerez', 'palmeiras', 1464], ['Bruno Duarte', 'vasco-da-gama', 1459], ['Andreas Pereira', 'palmeiras', 1455], ['Luciano Juba', 'bahia', 1454],
  ['Marlon Freitas', 'palmeiras', 1450], ['Murilo', 'palmeiras', 1450], ['Matheuzinho', 'corinthians', 1450], ['Gabriel Pereira', 'vasco-da-gama', 1449],
  ['Luiz Araújo', 'flamengo', 1446], ['Gerson', 'cruzeiro', 1446], ['Danilo Santos', 'botafogo', 1442], ['Arnaldo Sanabria', 'internacional', 1441],
  ['Ronaldo', 'bahia', 1441], ['Renan Lodi', 'atletico-mineiro', 1441], ['Savarino', 'fluminense', 1441], ['Léo Duarte', 'atletico-mineiro', 1435],
  ['Thiago Silva', 'fluminense', 1434], ['Vitor Roque', 'palmeiras', 1434], ['Robert Renan', 'vasco-da-gama', 1434], ['Bruno Fuchs', 'palmeiras', 1433],
  ['Ramón Sosa', 'palmeiras', 1433], ['Artur', 'sao-paulo', 1431], ['Fabrício Bruno', 'cruzeiro', 1429], ['Canobbio', 'fluminense', 1429],
  ['Renê', 'fluminense', 1428], ['Tetê', 'gremio', 1424],
];

// ───────────────────────── ESPN ─────────────────────────

interface Liga {
  espn: string;
  div: 'A' | 'B';
  /** overall mínimo de quem é titular em metade dos jogos (titular absoluto: +3) */
  piso: number;
}
const LIGAS: Liga[] = [
  { espn: 'bra.1', div: 'A', piso: 63 },
  { espn: 'bra.2', div: 'B', piso: 58 },
];
/** Times da ESPN cujo nome não bate sozinho com os seeds. */
const NOMES_ESPN: Record<string, string> = {
  'Athletico-PR': 'athletico-paranaense', 'Athletico Paranaense': 'athletico-paranaense', 'Atlético-MG': 'atletico-mineiro', 'Red Bull Bragantino': 'red-bull-bragantino',
  Remo: 'clube-do-remo', 'Botafogo-SP': 'botafogo-sp', CRB: 'clube-de-regatas-brasil', 'Operário PR': 'operario-ferroviario', Sport: 'sport',
};

interface AtletaEspn {
  displayName: string;
  fullName?: string;
  dateOfBirth?: string;
  position?: { abbreviation?: string };
  injuries?: unknown[];
  statistics?: { splits?: { categories?: { stats: { name: string; value: number }[] }[] } };
}
interface EntradaTabela {
  team: { id: string; displayName: string };
  stats: { name: string; value: number }[];
}

async function espn<T>(caminho: string, dir: string, arquivo: string): Promise<T> {
  mkdirSync(dir, { recursive: true });
  const arq = join(dir, arquivo);
  if (existsSync(arq)) return JSON.parse(readFileSync(arq, 'utf8')) as T;
  await new Promise((r) => setTimeout(r, 700));
  const r = await fetch('https://site.api.espn.com' + caminho);
  if (!r.ok) throw new Error(`ESPN ${r.status} em ${caminho}`);
  const j = (await r.json()) as T;
  writeFileSync(arq, JSON.stringify(j));
  return j;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const tokens = (s: string) => [...new Set(norm(s).split(' ').filter((t) => t.length > 1))];
/** Distância de edição até 1 (grafias como Mateuzinho × Matheuzinho, Alerrando × Alerrandro). */
function quaseIgual(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let dif = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++dif > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return dif + (a.length - i) + (b.length - j) <= 1;
}
function semelhanca(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.length || !B.length) return 0;
  let n = 0;
  for (const t of A) if (B.some((u) => quaseIgual(t, u))) n++;
  return n / Math.min(A.length, B.length);
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const r1 = (x: number) => Math.round(x * 10) / 10;

interface Linha {
  jogos: number;
  titular: number;
  gols: number;
  assist: number;
  defesas: number;
  sofridos: number;
  lesionado: boolean;
}
const linhaDe = (a: AtletaEspn): Linha => {
  const st = Object.fromEntries((a.statistics?.splits?.categories ?? []).flatMap((c) => c.stats.map((s) => [s.name, s.value])));
  const jogos = st.appearances ?? 0;
  return {
    jogos,
    titular: Math.max(0, jogos - (st.subIns ?? 0)),
    gols: st.totalGoals ?? 0,
    assist: st.goalAssists ?? 0,
    defesas: st.saves ?? 0,
    sofridos: st.goalsConceded ?? 0,
    lesionado: (a.injuries?.length ?? 0) > 0,
  };
};
const parecido = (j: Jog, a: AtletaEspn) =>
  Math.max(semelhanca(j.apelido, a.displayName), semelhanca(j.nome, a.fullName ?? a.displayName), semelhanca(j.nome, a.displayName), semelhanca(j.apelido, a.fullName ?? ''));

export interface AjusteDesempenho {
  /** variação aplicada sobre o overall anterior */
  d: number;
  /** motivo curto (relatório) */
  m: string;
}

/** Produção ofensiva por jogo (titular vale 1, entrada do banco 0,4) contra a referência da posição. */
function bonusProducao(pos: JogadorSeed['pos'], x: Linha, peso: number): number {
  if (!['ATA', 'PD', 'PE', 'MEI'].includes(pos) || x.jogos < 8) return 0;
  const taxa = (x.gols + 0.6 * x.assist) / Math.max(1, x.titular + 0.4 * (x.jogos - x.titular));
  const ref = pos === 'ATA' ? 0.35 : 0.25;
  return clamp((taxa - ref) * peso, -1.5, 3);
}

// ───────────────────────── cálculo ─────────────────────────

async function main() {
  const clubes = JSON.parse(readFileSync(join(SEEDS, 'clubes.json'), 'utf8')) as ClubeSeed[];
  const jogadores = JSON.parse(readFileSync(join(SEEDS, 'jogadores.json'), 'utf8')) as Jog[];
  const assets = JSON.parse(readFileSync(join(SEEDS, 'assets-remotos.json'), 'utf8')) as { jogadores: Record<string, string> };
  const arq2024 = join(RAIZ, 'scripts', '.cache', 'desempenho-2024.json');
  const d2024 = existsSync(arq2024) ? (JSON.parse(readFileSync(arq2024, 'utf8')) as Record<string, { nota: number | null; minutos: number; liga: string }>) : {};
  const apiId = (id: string) => /(?:^|\|)a:(\d+)/.exec(assets.jogadores[id] ?? '')?.[1];
  const base = (j: Jog) => j.ovrAntesDesempenho ?? j.ovr;

  const clubeEspn = (nome: string, div: string): string | null => {
    if (NOMES_ESPN[nome]) return NOMES_ESPN[nome];
    const c = clubes.find((c) => c.divisao === div && (norm(c.nome) === norm(nome) || norm(c.curto) === norm(nome)));
    return c?.id ?? null;
  };

  // ── temporada atual: classificação e elencos com estatísticas ──
  const posTabela = new Map<string, { pos: number; jogos: number; div: string }>();
  const dados = new Map<string, Linha>();
  const semPar: string[] = [];
  for (const L of LIGAS) {
    const tabela = await espn<{ children: { standings: { entries: EntradaTabela[] } }[] }>(`/apis/v2/sports/soccer/${L.espn}/standings`, CACHE_ATUAL, `${L.espn}-tabela.json`);
    for (const [i, e] of tabela.children[0].standings.entries.entries()) {
      const clube = clubeEspn(e.team.displayName, L.div);
      if (!clube) throw new Error(`time da ESPN sem correspondência: ${e.team.displayName} (${L.espn})`);
      posTabela.set(clube, { pos: i + 1, jogos: e.stats.find((s) => s.name === 'gamesPlayed')?.value ?? 0, div: L.div });
      const ros = await espn<{ athletes: AtletaEspn[] }>(`/apis/site/v2/sports/soccer/${L.espn}/teams/${e.team.id}/roster`, CACHE_ATUAL, `${L.espn}-elenco-${e.team.id}.json`);
      const nossos = jogadores.filter((j) => j.clube === clube && !j.base);
      // casa pelo nome (apelido ou completo), confirmando pela data de nascimento; atribui pelos melhores pares do clube
      const pares: { a: AtletaEspn; j: Jog; s: number }[] = [];
      for (const a of ros.athletes) {
        const nasc = a.dateOfBirth?.slice(0, 10);
        for (const j of nossos) {
          const s = parecido(j, a) + (nasc && j.nasc === nasc ? 0.6 : 0);
          if (s >= 0.75) pares.push({ a, j, s });
        }
      }
      pares.sort((x, y) => y.s - x.s);
      const usados = new Set<AtletaEspn>();
      for (const { a, j } of pares) {
        if (usados.has(a) || dados.has(j.id)) continue;
        usados.add(a);
        dados.set(j.id, linhaDe(a));
      }
      for (const a of ros.athletes) {
        const jogos = linhaDe(a).jogos;
        if (!usados.has(a) && jogos >= 8) semPar.push(`${a.displayName} (${clube}, ${jogos} jogos)`);
      }
    }
  }

  // ── histórico: a temporada anterior inteira, das duas séries (casada por nascimento + nome, em qualquer clube) ──
  const hist: { a: AtletaEspn; x: Linha; div: string; rodadas: number }[] = [];
  for (const L of LIGAS) {
    const tabela = await espn<{ children: { standings: { entries: EntradaTabela[] } }[] }>(`/apis/v2/sports/soccer/${L.espn}/standings?season=${TEMPORADA - 1}`, CACHE_HIST, `${L.espn}-tabela.json`);
    for (const e of tabela.children[0].standings.entries) {
      const rodadas = e.stats.find((s) => s.name === 'gamesPlayed')?.value || 38;
      const ros = await espn<{ athletes: AtletaEspn[] }>(`/apis/site/v2/sports/soccer/${L.espn}/teams/${e.team.id}/roster?season=${TEMPORADA - 1}`, CACHE_HIST, `${L.espn}-elenco-${e.team.id}.json`);
      for (const a of ros.athletes) {
        const x = linhaDe(a);
        if (x.jogos >= 5 && a.dateOfBirth) hist.push({ a, x, div: L.div, rodadas });
      }
    }
  }
  const histPorNasc = new Map<string, typeof hist>();
  for (const h of hist) {
    const k = h.a.dateOfBirth!.slice(0, 10);
    (histPorNasc.get(k) ?? histPorNasc.set(k, []).get(k)!).push(h);
  }
  const historico = (j: Jog) => {
    const cands = (j.nasc ? histPorNasc.get(j.nasc) : undefined) ?? [];
    // a mesma pessoa pode ter jogado por dois clubes: soma as linhas que casam
    const ok = cands.filter((h) => parecido(j, h.a) >= 0.5);
    if (!ok.length) return null;
    const div = ok.some((h) => h.div === 'A') ? 'A' : 'B';
    const linhas = ok.filter((h) => h.div === div);
    const soma = (f: (x: Linha) => number) => linhas.reduce((t, h) => t + f(h.x), 0);
    return {
      div,
      rodadas: linhas[0].rodadas,
      x: { jogos: soma((x) => x.jogos), titular: soma((x) => x.titular), gols: soma((x) => x.gols), assist: soma((x) => x.assist), defesas: soma((x) => x.defesas), sofridos: soma((x) => x.sofridos), lesionado: false },
    };
  };

  const ajustes: Record<string, AjusteDesempenho> = {};
  const destaque = new Map(DESTAQUES.map(([n, c, o, m]) => [norm(n) + '@' + c, { o, m }]));
  const convocado = new Set(CONVOCADOS.map(([n, c]) => norm(n) + '@' + c));
  // entradas da curadoria valem pelo clube indicado ou, sem clube, pelo nome
  const curados = new Set(CURADORIA.map(([n, , , c]) => norm(n) + '@' + (c ?? '*')));
  const chave = (j: Jog) => [norm(j.apelido) + '@' + j.clube, norm(j.nome) + '@' + j.clube];
  const pisoDe = (div: string) => LIGAS.find((l) => l.div === div)!.piso;
  let comHistorico = 0;

  // ranking Elo: casa cada nome com o jogador do clube (apelido ou nome completo)
  const eloMax = RANKING_ELO[0][2];
  const eloMin = RANKING_ELO[RANKING_ELO.length - 1][2];
  const noRanking = new Map<string, { pos: number; piso: number }>();
  const rankingSemPar: string[] = [];
  RANKING_ELO.forEach(([nome, clube, elo], i) => {
    const cands = jogadores
      .filter((j) => j.clube === clube && !j.base && !noRanking.has(j.id))
      .map((j) => ({ j, s: norm(j.apelido) === norm(nome) ? 2 : Math.max(semelhanca(j.apelido, nome), semelhanca(j.nome, nome)) }))
      .sort((a, b) => b.s - a.s);
    if (!cands[0] || cands[0].s < 0.5) return void rankingSemPar.push(`${nome} (${clube})`);
    noRanking.set(cands[0].j.id, { pos: i + 1, piso: r1(75 + ((elo - eloMin) / (eloMax - eloMin)) * 10) });
  });
  const rankingDe = (j: Jog) => noRanking.get(j.id);

  const alvo = clubes.filter((c) => posTabela.has(c.id));
  for (const c of alvo) {
    const { pos, jogos: rodadasClube, div } = posTabela.get(c.id)!;
    const rodadas = rodadasClube || 30;
    const el = jogadores.filter((j) => j.clube === c.id && !j.base);
    // linha de titular do clube: o 11º melhor overall (antes do ajuste)
    const ordem = el.map(base).sort((a, b) => b - a);
    const linha = ordem[10] ?? ordem[ordem.length - 1] ?? 60;
    const topo = ordem[0] ?? linha + 8;
    const fatorTime = pos <= 4 ? 0.5 : pos >= 17 ? -0.5 : 0;
    for (const j of el) {
      const o = base(j);
      const motivos: string[] = [];
      let d = 0;
      let piso = 0;
      const x = dados.get(j.id);
      if (x) {
        const tit = x.titular / rodadas;
        const usado = x.jogos / rodadas;
        // papel no time: titular frequente não pode estar muito abaixo da linha de titulares do clube
        // nem abaixo do piso de um titular da série (os elencos dos clubes menores vieram subestimados)
        if (tit >= 0.5) {
          piso = pisoDe(div) + 6 * (tit - 0.5);
          const meta = Math.max(piso, Math.min(topo, linha + 1 + 6 * (tit - 0.5)));
          if (meta > o) {
            d += 0.7 * (meta - o);
            motivos.push(`titular em ${x.titular}/${rodadas}`);
          }
        } else if (usado >= 0.3) {
          // jogador do rodízio (entra em 30% ou mais dos jogos): piso de elenco da série, abaixo do de titular
          piso = pisoDe(div) - 5 + 5 * (usado - 0.3);
          if (piso > o) motivos.push(`usado em ${x.jogos}/${rodadas} jogos`);
        } else if (usado < 0.25 && !x.lesionado && rodadas >= 15 && o > linha) {
          // pouco usado e acima da linha de titulares: desce um pouco (pode ser lesão ou chegada recente, por isso é leve)
          d -= Math.min(3, 0.4 * (o - linha) + 1);
          motivos.push(`pouco usado (${x.jogos} jogos)`);
        }
        const b = bonusProducao(j.pos, x, 8);
        if (Math.abs(b) >= 0.5) {
          d += b;
          motivos.push(`${x.gols} gols e ${x.assist} assist.`);
        }
        if (['ZAG', 'LD', 'LE', 'VOL', 'MC'].includes(j.pos) && x.gols + x.assist >= 6) {
          d += Math.min(2, (x.gols + x.assist - 4) * 0.3);
          motivos.push(`${x.gols} gols e ${x.assist} assist.`);
        }
        // goleiro: aproveitamento de defesas
        // (a ESPN não tem defesas da Série B: sem defesas registradas, não avalia)
        if (j.pos === 'GOL' && x.jogos >= 10 && x.defesas > 0) {
          const ap = x.defesas / (x.defesas + x.sofridos);
          const g = clamp((ap - 0.7) * 15, -1.5, 1.5);
          if (Math.abs(g) >= 0.5) {
            d += g;
            motivos.push(`${Math.round(ap * 100)}% de defesas`);
          }
        }
      }
      // histórico 1: a temporada anterior inteira (peso menor que a atual)
      const h = historico(j);
      if (h) {
        comHistorico++;
        const titH = h.x.titular / h.rodadas;
        if (titH >= 0.5) {
          // titular no ano passado: piso suave (vale mais quem foi titular na Série A)
          const pisoH = pisoDe(h.div) - 3 + 4 * (titH - 0.5);
          if (pisoH > o + d) {
            d += 0.5 * (pisoH - o - d);
            motivos.push(`titular em ${TEMPORADA - 1} (Série ${h.div}, ${h.x.titular}/${h.rodadas})`);
          }
        }
        const b = bonusProducao(j.pos, h.x, 4) * (h.div === 'A' ? 1 : 0.6);
        if (Math.abs(b) >= 0.5) {
          d += b;
          motivos.push(`${h.x.gols} gols e ${h.x.assist} assist. em ${TEMPORADA - 1} (Série ${h.div})`);
        }
      }
      // histórico 2: nota média em 2024 (API-Football), peso menor
      const n24 = apiId(j.id) ? d2024[apiId(j.id)!] : undefined;
      if (n24?.nota && n24.minutos >= 900) {
        const b = clamp((n24.nota - (n24.liga === 'A' ? 6.85 : 6.95)) * 4, -1.5, 1.5);
        if (Math.abs(b) >= 0.5) {
          d += b;
          motivos.push(`nota ${n24.nota.toFixed(2)} em 2024 (Série ${n24.liga})`);
        }
      }
      if (d && fatorTime) d += fatorTime;
      // quem já foi calibrado à mão (curadoria) ou já está no alto da escala varia pouco: os bônus se somariam por cima
      const [c1, c2] = chave(j);
      const curado = curados.has(c1) || curados.has(c2) || curados.has(norm(j.apelido) + '@*') || curados.has(norm(j.nome) + '@*');
      if (curado) d = clamp(d, -1, 1);
      else if (o >= 76) d = Math.min(d, 2.5);
      d = clamp(d, -4, 10);
      // o piso de titular vale mesmo além do limite de variação
      let novo = Math.max(o + d, piso);
      const dest = destaque.get(c1) ?? destaque.get(c2);
      if (dest) {
        novo = dest.o;
        motivos.unshift(dest.m);
      } else if (convocado.has(c1) || convocado.has(c2)) {
        novo = Math.max(novo, j.pos === 'GOL' ? 75 : 76);
        motivos.unshift('convocado (2026)');
      }
      // ranking dos 50 melhores do Brasileirão (Elo): piso pela posição na lista
      const rk = rankingDe(j);
      if (rk && rk.piso > novo) {
        novo = rk.piso;
        motivos.unshift(`${rk.pos}º no ranking dos 50 melhores do Brasileirão (Football Ranked, 12/11)`);
      }
      // Série A: o elenco profissional fica entre 68 e 86
      if (div === 'A') {
        // a parte de baixo é comprimida, não cortada: de 45–72 para 68–72, mantendo a ordem entre os reservas
        if (novo < COMPRIME_ATE) {
          motivos.push(`mínimo da Série A (${FAIXA_SERIE_A[0]})`);
          novo = FAIXA_SERIE_A[0] + clamp((novo - 45) / (COMPRIME_ATE - 45), 0, 1) * (COMPRIME_ATE - FAIXA_SERIE_A[0]);
        }
        if (novo > FAIXA_SERIE_A[1]) motivos.push(`máximo da Série A (${FAIXA_SERIE_A[1]})`);
        novo = clamp(novo, FAIXA_SERIE_A[0], FAIXA_SERIE_A[1]);
      }
      novo = clamp(r1(novo), 40, 92);
      // fora da faixa da Série A, registra mesmo se a diferença for pequena (senão ficaria 67,8)
      const foraDaFaixa = div === 'A' && (o < FAIXA_SERIE_A[0] || o > FAIXA_SERIE_A[1]);
      if (Math.abs(novo - o) >= 0.5 || (foraDaFaixa && novo !== o)) ajustes[j.id] = { d: r1(novo - o), m: motivos.join('; ') };
    }
  }

  // aplica e guarda
  const destaquesUsados = new Set<string>();
  for (const j of jogadores) {
    if (!posTabela.has(j.clube ?? '') || j.base) continue;
    for (const k of chave(j)) if (destaque.has(k)) destaquesUsados.add(k);
  }
  const faltando = DESTAQUES.filter(([n, c]) => !destaquesUsados.has(norm(n) + '@' + c)).map(([n, c]) => `${n} (${c})`);
  aplicarDesempenho(jogadores, ajustes);
  writeFileSync(join(SEEDS, 'desempenho.json'), JSON.stringify({ fonte: 'scripts/import/desempenho.ts', data: HOJE, ajustes }));
  writeFileSync(join(SEEDS, 'jogadores.json'), JSON.stringify(jogadores));

  // relatório
  const rod = (div: string) => Math.max(...[...posTabela.values()].filter((p) => p.div === div).map((p) => p.jogos));
  const linhas: string[] = [
    `# Reavaliação de overall — Séries A e B ${TEMPORADA}`,
    '',
    `Gerado por \`scripts/import/desempenho.ts\` em ${HOJE}. Base: estatísticas da ESPN da temporada atual (Série A: ${rod('A')} rodadas; Série B: ${rod('B')}), a temporada ${TEMPORADA - 1} inteira das duas séries como histórico, notas de 2024 da API-Football e pesquisa editorial (convocações, prêmios e destaques — fontes no próprio script).`,
    '',
    `Jogadores casados com a ESPN: ${dados.size} na temporada atual e ${comHistorico} com histórico de ${TEMPORADA - 1}. Ajustados: ${Object.keys(ajustes).length}.`,
    '',
  ];
  for (const div of ['A', 'B']) {
    linhas.push(`# Série ${div}`, '');
    for (const c of alvo.filter((c) => posTabela.get(c.id)!.div === div).sort((a, b) => posTabela.get(a.id)!.pos - posTabela.get(b.id)!.pos)) {
      const el = jogadores.filter((j) => j.clube === c.id && !j.base && ajustes[j.id]).sort((a, b) => ajustes[b.id].d - ajustes[a.id].d);
      if (!el.length) continue;
      linhas.push(`## ${posTabela.get(c.id)!.pos}º ${c.nome}`, '', '| Jogador | Pos | Antes | Depois | Motivo |', '|---|---|---|---|---|');
      for (const j of el) linhas.push(`| ${j.apelido} | ${j.pos} | ${Math.round(base(j))} | ${Math.round(j.ovr)} | ${ajustes[j.id].m || '—'} |`);
      linhas.push('');
    }
  }
  writeFileSync(join(RAIZ, 'docs', 'DESEMPENHO.md'), linhas.join('\n'));

  const vals = Object.values(ajustes);
  const sobe = vals.filter((a) => a.d > 0).length;
  console.log(`casados ESPN: ${dados.size} · com histórico ${TEMPORADA - 1}: ${comHistorico} · ajustados: ${vals.length} (${sobe} sobem, ${vals.length - sobe} descem) · 2024: ${Object.keys(d2024).length} jogadores`);
  if (faltando.length) console.log('destaques não encontrados:', faltando.join(', '));
  if (rankingSemPar.length) console.log('ranking: sem par nos seeds:', rankingSemPar.join(', '));
  if (semPar.length) console.log(`atletas da ESPN com 8+ jogos sem par nos seeds (${semPar.length}):`, semPar.slice(0, 60).join(', '));
}

/** Aplica os ajustes sobre o overall anterior (idempotente: guarda o valor de antes em `ovrAntesDesempenho`). */
export function aplicarDesempenho(jogadores: Jog[], ajustes: Record<string, AjusteDesempenho>): number {
  let n = 0;
  for (const j of jogadores) {
    const a = ajustes[j.id];
    if (j.ovrAntesDesempenho !== undefined) {
      j.ovr = j.ovrAntesDesempenho;
      j.pot = j.potAntesDesempenho ?? j.pot;
    }
    if (!a) {
      delete j.ovrAntesDesempenho;
      delete j.potAntesDesempenho;
      continue;
    }
    j.ovrAntesDesempenho = j.ovr;
    j.potAntesDesempenho = j.pot;
    const gap = Math.max(0, j.pot - j.ovr);
    j.ovr = clamp(r1(j.ovr + a.d), 1, 99);
    // o potencial acompanha (quem sobe por desempenho não perde margem de evolução)
    j.pot = clamp(r1(Math.max(j.ovr, j.ovr + gap)), 1, 99);
    n++;
  }
  return n;
}

if (process.argv[1] && /desempenho\.ts$/.test(process.argv[1])) await main();
