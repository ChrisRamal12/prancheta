/**
 * Reavaliação do overall dos jogadores da Série A pelo desempenho recente.
 *
 * Fontes:
 *  - ESPN (API pública, temporada atual): jogos, entradas do banco, gols, assistências, defesas e gols sofridos
 *    de cada jogador, e a classificação — cache em scripts/.cache/espn;
 *  - API-Football, temporada 2024 (histórico; opcional): nota média e minutos — scripts/.cache/desempenho-2024.json,
 *    gerado por scripts/import/desempenho-apifootball.ts;
 *  - pesquisa editorial na web (convocações e destaques da temporada), em CONVOCADOS e DESTAQUES abaixo.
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
const CACHE = join(RAIZ, 'scripts', '.cache', 'espn');

type Jog = JogadorSeed & { ovrAntesDesempenho?: number; potAntesDesempenho?: number };

/** Convocados da Seleção que jogam na Série A (lista de 9/set/2026, Data FIFA de setembro/outubro). */
export const CONVOCADOS: [string, string][] = [
  ['Hugo Souza', 'corinthians'], ['Pedro Morisco', 'coritiba'], ['Otávio', 'cruzeiro'], ['Arthur Dias', 'athletico-paranaense'],
  ['Matheuzinho', 'corinthians'], ['Breno Bidon', 'corinthians'], ['Danilo Santos', 'botafogo'], ['Gabriel Bontempo', 'santos'],
  ['Pedro', 'flamengo'], ['Samuel Lino', 'flamengo'],
];

/**
 * Destaques da temporada 2026 com overall fixado pela pesquisa (out/2026). Formato: [nome, clube, overall, motivo].
 * Fontes principais: artilharia/assistências (football-data.org via valorfinal.com.br, 21/10/2026), ranking de notas
 * Sofascore após 28 rodadas (Bem Paraná), convocação de 9/set/2026 (Diário do Nordeste), listas de melhores por
 * posição (Flashscore) e reportagens por clube (Gazeta Esportiva, Itatiaia, Trivela, Netflu, NetVasco).
 */
export const DESTAQUES: [string, string, number, string][] = [
  // artilharia e participação em gols
  ['Kevin Viveros', 'athletico-paranaense', 79, 'artilheiro do Brasileirão (21 gols em 29 jogos)'],
  ['Pedro', 'flamengo', 82, 'vice-artilheiro (16 gols, 7 assist.) e convocado'],
  ['Gabriel Barbosa', 'santos', 78, '3º artilheiro (15 gols em 24 jogos)'],
  ['Carlos Vinícius', 'gremio', 76, '11 gols no Brasileirão'],
  ['Jonathan Calleri', 'sao-paulo', 77, '10 gols, artilheiro do São Paulo'],
  ['José Manuel López', 'palmeiras', 80, 'artilheiro do Palmeiras na temporada (14 gols, 10 assist.)'],
  ['John Kennedy', 'fluminense', 75, 'artilheiro do Fluminense na temporada'],
  ['Johan Carbonero', 'internacional', 74, 'artilheiro do Inter no Brasileirão (7 gols, 4 assist.)'],
  ['Neymar', 'santos', 80, '8 gols e 3 assist. em 14 jogos, mas sequência de lesões'],
  // notas Sofascore e listas de melhores
  ['Danilo Santos', 'botafogo', 80, 'convocado, líder em notas Sofascore (7,33), 10 gols como meia'],
  ['Samuel Lino', 'flamengo', 81, 'convocado, nota Sofascore 7,33, 9 gols e 8 assist.'],
  ['Matheus Pereira', 'cruzeiro', 81, 'nota Sofascore 7,30, líder de passes decisivos'],
  ['Andreas Pereira', 'palmeiras', 80, 'líder de assistências no 1º turno'],
  ['Tiago Volpi', 'red-bull-bragantino', 76, 'melhor goleiro brasileiro no ranking Sofascore (7,33)'],
  ['Carlos Miguel', 'palmeiras', 79, 'titular e destaque entre os goleiros (Flashscore)'],
  ['Luciano Juba', 'bahia', 78, '10 gols como lateral, 2º lateral em nota Sofascore (7,15)'],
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
  // convocados
  ['Hugo Souza', 'corinthians', 79, 'convocado, goleiro frequente na Seleção'],
  ['Pedro Morisco', 'coritiba', 75, 'convocado pela 1ª vez (set/2026)'],
  ['Otávio', 'cruzeiro', 75, 'convocado pela 1ª vez (set/2026)'],
  ['Arthur Dias', 'athletico-paranaense', 76, 'convocado (set/2026), titular do 3º colocado'],
  ['Matheuzinho', 'corinthians', 78, 'convocado (set/2026)'],
  ['Breno Bidon', 'corinthians', 77, 'convocado (set/2026)'],
  ['Gabriel Bontempo', 'santos', 75, 'convocado pela 1ª vez (set/2026), titular do Santos'],
];

// ───────────────────────── ESPN ─────────────────────────

/** Time da ESPN → id do clube nos seeds. */
const TIMES_ESPN: Record<string, string> = {
  'Athletico-PR': 'athletico-paranaense', 'Atlético-MG': 'atletico-mineiro', Bahia: 'bahia', Botafogo: 'botafogo', Chapecoense: 'chapecoense',
  Corinthians: 'corinthians', Coritiba: 'coritiba', Cruzeiro: 'cruzeiro', Flamengo: 'flamengo', Fluminense: 'fluminense', Grêmio: 'gremio',
  Internacional: 'internacional', Mirassol: 'mirassol', Palmeiras: 'palmeiras', 'Red Bull Bragantino': 'red-bull-bragantino', Remo: 'clube-do-remo',
  Santos: 'santos', 'São Paulo': 'sao-paulo', 'Vasco da Gama': 'vasco-da-gama', Vitória: 'vitoria',
};

interface AtletaEspn {
  displayName: string;
  fullName?: string;
  dateOfBirth?: string;
  position?: { abbreviation?: string };
  injuries?: unknown[];
  statistics?: { splits?: { categories?: { stats: { name: string; value: number }[] }[] } };
}

async function espn<T>(caminho: string, arquivo: string): Promise<T> {
  mkdirSync(CACHE, { recursive: true });
  const arq = join(CACHE, arquivo);
  if (existsSync(arq)) return JSON.parse(readFileSync(arq, 'utf8')) as T;
  await new Promise((r) => setTimeout(r, 800));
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
/** Overall mínimo de quem é titular em metade dos jogos de um clube da Série A (titular absoluto: +3). */
const PISO_TITULAR = 63;
const r1 = (x: number) => Math.round(x * 10) / 10;

interface Linha2026 {
  jogos: number;
  titular: number;
  gols: number;
  assist: number;
  defesas: number;
  sofridos: number;
  lesionado: boolean;
}

export interface AjusteDesempenho {
  /** variação aplicada sobre o overall anterior */
  d: number;
  /** motivo curto (relatório) */
  m: string;
}

// ───────────────────────── cálculo ─────────────────────────

async function main() {
  const clubes = JSON.parse(readFileSync(join(SEEDS, 'clubes.json'), 'utf8')) as ClubeSeed[];
  const jogadores = JSON.parse(readFileSync(join(SEEDS, 'jogadores.json'), 'utf8')) as Jog[];
  const assets = JSON.parse(readFileSync(join(SEEDS, 'assets-remotos.json'), 'utf8')) as { jogadores: Record<string, string> };
  const arq2024 = join(RAIZ, 'scripts', '.cache', 'desempenho-2024.json');
  const d2024 = existsSync(arq2024) ? (JSON.parse(readFileSync(arq2024, 'utf8')) as Record<string, { nota: number | null; minutos: number; liga: string }>) : {};
  const apiId = (id: string) => /(?:^|\|)a:(\d+)/.exec(assets.jogadores[id] ?? '')?.[1];

  const serieA = clubes.filter((c) => c.divisao === 'A');
  const base = (j: Jog) => j.ovrAntesDesempenho ?? j.ovr;

  // classificação: rodadas jogadas e posição de cada clube
  const tabela = await espn<{ children: { standings: { entries: { team: { displayName: string }; stats: { name: string; value: number }[] }[] } }[] }>('/apis/v2/sports/soccer/bra.1/standings', 'tabela.json');
  const posTabela = new Map<string, { pos: number; jogos: number }>();
  tabela.children[0].standings.entries.forEach((e, i) => {
    const id = TIMES_ESPN[e.team.displayName] ?? TIMES_ESPN[e.team.displayName.replace('Athletico Paranaense', 'Athletico-PR')];
    if (id) posTabela.set(id, { pos: i + 1, jogos: e.stats.find((s) => s.name === 'gamesPlayed')?.value ?? 0 });
  });

  const times = await espn<{ sports: { leagues: { teams: { team: { id: string; displayName: string } }[] }[] }[] }>('/apis/site/v2/sports/soccer/bra.1/teams', 'times.json');
  const dados = new Map<string, Linha2026>();
  const semPar: string[] = [];
  for (const { team } of times.sports[0].leagues[0].teams) {
    const clube = TIMES_ESPN[team.displayName];
    if (!clube) throw new Error(`time da ESPN sem correspondência: ${team.displayName}`);
    const ros = await espn<{ athletes: AtletaEspn[] }>(`/apis/site/v2/sports/soccer/bra.1/teams/${team.id}/roster`, `elenco-${team.id}.json`);
    const nossos = jogadores.filter((j) => j.clube === clube && !j.base);
    // casa pelo nome (apelido ou completo), confirmando pela data de nascimento; atribui pelos melhores pares do clube
    const pares: { a: AtletaEspn; j: Jog; s: number }[] = [];
    for (const a of ros.athletes) {
      const nasc = a.dateOfBirth?.slice(0, 10);
      for (const j of nossos) {
        const s = Math.max(semelhanca(j.apelido, a.displayName), semelhanca(j.nome, a.fullName ?? a.displayName), semelhanca(j.nome, a.displayName), semelhanca(j.apelido, a.fullName ?? '')) + (nasc && j.nasc === nasc ? 0.6 : 0);
        if (s >= 0.75) pares.push({ a, j, s });
      }
    }
    pares.sort((x, y) => y.s - x.s);
    const usados = new Set<AtletaEspn>();
    for (const { a, j } of pares) {
      if (usados.has(a) || dados.has(j.id)) continue;
      usados.add(a);
      const st = Object.fromEntries((a.statistics?.splits?.categories ?? []).flatMap((c) => c.stats.map((s) => [s.name, s.value])));
      const jogos = st.appearances ?? 0;
      dados.set(j.id, {
        jogos,
        titular: Math.max(0, jogos - (st.subIns ?? 0)),
        gols: st.totalGoals ?? 0,
        assist: st.goalAssists ?? 0,
        defesas: st.saves ?? 0,
        sofridos: st.goalsConceded ?? 0,
        lesionado: (a.injuries?.length ?? 0) > 0,
      });
    }
    for (const a of ros.athletes) {
      const jogos = Object.fromEntries((a.statistics?.splits?.categories ?? []).flatMap((c) => c.stats.map((s) => [s.name, s.value]))).appearances ?? 0;
      if (!usados.has(a) && jogos >= 5) semPar.push(`${a.displayName} (${clube}, ${jogos} jogos)`);
    }
  }

  const ajustes: Record<string, AjusteDesempenho> = {};
  const destaque = new Map(DESTAQUES.map(([n, c, o, m]) => [norm(n) + '@' + c, { o, m }]));
  const convocado = new Set(CONVOCADOS.map(([n, c]) => norm(n) + '@' + c));
  // entradas da curadoria valem pelo clube indicado ou, sem clube, pelo nome
  const curados = new Set(CURADORIA.map(([n, , , c]) => norm(n) + '@' + (c ?? '*')));
  const chave = (j: Jog) => [norm(j.apelido) + '@' + j.clube, norm(j.nome) + '@' + j.clube];

  for (const c of serieA) {
    const el = jogadores.filter((j) => j.clube === c.id && !j.base);
    const rodadas = posTabela.get(c.id)?.jogos || 31;
    // linha de titular do clube: o 11º melhor overall (antes do ajuste)
    const ordem = el.map(base).sort((a, b) => b - a);
    const linha = ordem[10] ?? ordem[ordem.length - 1] ?? 65;
    const topo = ordem[0] ?? linha + 8;
    const pos = posTabela.get(c.id)?.pos ?? 10;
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
        // nem abaixo do piso de um titular de Série A (os elencos dos clubes menores vieram subestimados)
        if (tit >= 0.5) {
          piso = PISO_TITULAR + 6 * (tit - 0.5);
          const alvo = Math.max(piso, Math.min(topo, linha + 1 + 6 * (tit - 0.5)));
          if (alvo > o) {
            d += 0.7 * (alvo - o);
            motivos.push(`titular em ${x.titular}/${rodadas}`);
          }
        } else if (usado < 0.25 && !x.lesionado && rodadas >= 15 && o > linha) {
          // pouco usado e acima da linha de titulares: desce um pouco (pode ser lesão ou chegada recente, por isso é leve)
          d -= Math.min(3, 0.4 * (o - linha) + 1);
          motivos.push(`pouco usado (${x.jogos} jogos)`);
        }
        // produção ofensiva por jogo como titular (meias e atacantes)
        if (['ATA', 'PD', 'PE', 'MEI'].includes(j.pos) && x.jogos >= 8) {
          const taxa = (x.gols + 0.6 * x.assist) / Math.max(1, x.titular + 0.4 * (x.jogos - x.titular));
          const ref = j.pos === 'ATA' ? 0.35 : 0.25;
          const b = clamp((taxa - ref) * 8, -1.5, 3);
          if (Math.abs(b) >= 0.5) {
            d += b;
            motivos.push(`${x.gols} gols e ${x.assist} assist.`);
          }
        }
        if (['ZAG', 'LD', 'LE', 'VOL', 'MC'].includes(j.pos) && x.gols + x.assist >= 6) {
          d += Math.min(2, (x.gols + x.assist - 4) * 0.3);
          motivos.push(`${x.gols} gols e ${x.assist} assist.`);
        }
        // goleiro: aproveitamento de defesas
        if (j.pos === 'GOL' && x.jogos >= 10 && x.defesas + x.sofridos > 0) {
          const ap = x.defesas / (x.defesas + x.sofridos);
          const b = clamp((ap - 0.7) * 15, -1.5, 1.5);
          if (Math.abs(b) >= 0.5) {
            d += b;
            motivos.push(`${Math.round(ap * 100)}% de defesas`);
          }
        }
      }
      // histórico: nota média em 2024 (API-Football), peso menor
      const h = apiId(j.id) ? d2024[apiId(j.id)!] : undefined;
      if (h?.nota && h.minutos >= 900) {
        const b = clamp((h.nota - (h.liga === 'A' ? 6.85 : 6.95)) * 4, -1.5, 1.5);
        if (Math.abs(b) >= 0.5) {
          d += b;
          motivos.push(`nota ${h.nota.toFixed(2)} em 2024 (Série ${h.liga})`);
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
      const [k1, k2] = [c1, c2];
      const dest = destaque.get(k1) ?? destaque.get(k2);
      if (dest) {
        novo = dest.o;
        motivos.unshift(dest.m);
      } else if (convocado.has(k1) || convocado.has(k2)) {
        novo = Math.max(novo, j.pos === 'GOL' ? 75 : 76);
        motivos.unshift('convocado (set/2026)');
      }
      novo = clamp(r1(novo), 40, 92);
      if (Math.abs(novo - o) >= 0.5) ajustes[j.id] = { d: r1(novo - o), m: motivos.join('; ') };
    }
  }

  // aplica e guarda
  const destaquesUsados = new Set<string>();
  for (const j of jogadores) {
    if (!serieA.some((c) => c.id === j.clube) || j.base) continue;
    for (const k of chave(j)) if (destaque.has(k)) destaquesUsados.add(k);
  }
  const faltando = DESTAQUES.filter(([n, c]) => !destaquesUsados.has(norm(n) + '@' + c)).map(([n, c]) => `${n} (${c})`);
  aplicarDesempenho(jogadores, ajustes);
  writeFileSync(join(SEEDS, 'desempenho.json'), JSON.stringify({ fonte: 'scripts/import/desempenho.ts', data: new Date().toISOString().slice(0, 10), ajustes }));
  writeFileSync(join(SEEDS, 'jogadores.json'), JSON.stringify(jogadores));

  // relatório
  const linhas: string[] = [
    '# Reavaliação de overall — Série A 2026',
    '',
    `Gerado por \`scripts/import/desempenho.ts\` em ${new Date().toISOString().slice(0, 10)}. Base: estatísticas da ESPN (${[...posTabela.values()][0]?.jogos ?? '?'} rodadas), notas de 2024 da API-Football e pesquisa editorial (convocações e destaques — fontes no próprio script).`,
    '',
    `Jogadores casados com a ESPN: ${dados.size}. Ajustados: ${Object.keys(ajustes).length}.`,
    '',
  ];
  for (const c of [...serieA].sort((a, b) => (posTabela.get(a.id)?.pos ?? 99) - (posTabela.get(b.id)?.pos ?? 99))) {
    const el = jogadores.filter((j) => j.clube === c.id && !j.base && ajustes[j.id]).sort((a, b) => ajustes[b.id].d - ajustes[a.id].d);
    if (!el.length) continue;
    linhas.push(`## ${posTabela.get(c.id)?.pos ?? '?'}º ${c.nome}`, '', '| Jogador | Pos | Antes | Depois | Motivo |', '|---|---|---|---|---|');
    for (const j of el) linhas.push(`| ${j.apelido} | ${j.pos} | ${Math.round(base(j))} | ${Math.round(j.ovr)} | ${ajustes[j.id].m || '—'} |`);
    linhas.push('');
  }
  writeFileSync(join(RAIZ, 'docs', 'DESEMPENHO.md'), linhas.join('\n'));

  const sobe = Object.values(ajustes).filter((a) => a.d > 0).length;
  console.log(`casados ESPN: ${dados.size} · ajustados: ${Object.keys(ajustes).length} (${sobe} sobem, ${Object.keys(ajustes).length - sobe} descem) · 2024: ${Object.keys(d2024).length} jogadores`);
  if (faltando.length) console.log('destaques não encontrados:', faltando.join(', '));
  if (semPar.length) console.log(`atletas da ESPN com 5+ jogos sem par nos seeds (${semPar.length}):`, semPar.slice(0, 40).join(', '));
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
