/**
 * Enriquecimento dos jogadores com dados da Wikipedia (CC BY-SA; visualizações: Wikimedia, CC0):
 *  - posição do infobox (mais precisa que a P413 da Wikidata, que mistura "defensor" e "lateral-esquerdo");
 *  - popularidade atual = visualizações dos últimos 60 dias (artigo em inglês + português).
 * A popularidade entra na calibração do overall no lugar de parte da "fama" por sitelinks,
 * que favorecia jogadores europeus e subestimava ídolos do futebol brasileiro.
 *
 *   npx tsx scripts/import/enriquecer.ts      (lê e regrava packages/data/seeds/jogadores.json)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ClubeSeed, JogadorSeed } from '../../packages/data/src/schema';
import { getJSON } from './http';
import { LIGA_PAIS, SELECOES } from './tabelas';
import { aplicarCuradoria } from './curadoria';
import { aplicarDesempenho, type AjusteDesempenho } from './desempenho';

type Pos = JogadorSeed['pos'];
type JogadorBase = JogadorSeed & { ovrSitelinks?: number; potSitelinks?: number };

interface Pagina {
  title: string;
  missing?: boolean;
  revisions?: { slots?: { main?: { content?: string } } }[];
  pageviews?: Record<string, number | null>;
  langlinks?: { lang: string; title: string }[];
}
interface Resp {
  continue?: Record<string, string>;
  query?: { pages?: Pagina[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] };
}

/** Termos de posição (inglês e português), do mais específico para o mais genérico. */
const TERMOS: [RegExp, Pos | 'LAT' | 'PONTA' | 'DEF' | 'MEIO' | 'ATQ'][] = [
  [/goalkeeper|goleiro|guarda-redes/, 'GOL'],
  [/left[- ]?(back|wing[- ]?back|full[- ]?back)|lateral[- ]esquerd/, 'LE'],
  [/right[- ]?(back|wing[- ]?back|full[- ]?back)|lateral[- ]direit/, 'LD'],
  [/centre[- ]?back|center[- ]?back|central defender|sweeper|zagueiro|defesa[- ]central|libero/, 'ZAG'],
  [/defensive midfield|holding midfield|volante|médio[- ]defensivo/, 'VOL'],
  [/attacking midfield|playmaker|meia[- ]atacante|meia[- ]armador|trequartista|^meia$|médio[- ]ofensivo/, 'MEI'],
  [/left[- ]?wing(er)?|ponta[- ]esquerd|extremo[- ]esquerd/, 'PE'],
  [/right[- ]?wing(er)?|ponta[- ]direit|extremo[- ]direit/, 'PD'],
  [/centre[- ]?forward|center[- ]?forward|striker|centroavante|ponta[- ]de[- ]lança|^atacante$/, 'ATA'],
  [/full[- ]?back|wing[- ]?back|^lateral$/, 'LAT'],
  [/winger|wide midfield|^ponta$|extremo/, 'PONTA'],
  [/central midfield|box[- ]to[- ]box|meio[- ]campista|médio[- ]centro|^midfielder$|^médio$/, 'MC'],
  [/second striker|forward|atacante/, 'ATQ'],
  [/defender|defensor|zagueiro/, 'DEF'],
  [/midfield|meio[- ]campo/, 'MEIO'],
];

/** Texto do campo de posição do infobox, sem links/refs, separado nas posições listadas. */
function posicoesInfobox(wikitext: string): string[] {
  const m = wikitext.match(/\|\s*(?:position|posição|posicao)\s*=\s*([^\n]*)/i);
  if (!m) return [];
  const bruto = m[1]
    .replace(/<ref[^>]*\/>|<ref[^>]*>.*?<\/ref>/gi, '')
    .replace(/\{\{[^}]*\}\}/g, ' / ')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/<br\s*\/?>/gi, ' / ')
    .replace(/'''?|<[^>]+>/g, '')
    .toLowerCase();
  return bruto
    .split(/\s*(?:\/|,|;| and | e | or | ou |\n)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Primeira posição listada que tem termo conhecido; genéricos são resolvidos com a posição atual e o pé. */
export function posicaoDoInfobox(lista: string[], atual: Pos, pe: string): Pos | null {
  for (const item of lista) {
    for (const [re, p] of TERMOS) {
      if (!re.test(item)) continue;
      switch (p) {
        case 'LAT':
          return atual === 'LE' || atual === 'LD' ? atual : pe === 'E' ? 'LE' : 'LD';
        case 'PONTA':
          return atual === 'PE' || atual === 'PD' ? atual : pe === 'E' ? 'PE' : 'PD';
        case 'DEF':
          return ['ZAG', 'LD', 'LE'].includes(atual) ? atual : 'ZAG';
        case 'MEIO':
          return ['VOL', 'MC', 'MEI'].includes(atual) ? atual : 'MC';
        case 'ATQ':
          return ['ATA', 'PD', 'PE'].includes(atual) ? atual : 'ATA';
        default:
          return p;
      }
    }
  }
  return null;
}

/** Campos numerados do infobox (clubs1, caps1, … / nationalteam1, nationalcaps1, …). */
function campo(t: string, nome: string): string | undefined {
  const m = t.match(new RegExp('\\|\\s*' + nome + '\\s*=\\s*([^\\n|]*)', 'i'));
  return m ? m[1].replace(/<!--.*?-->|<ref[^>]*\/>|<ref[^>]*>.*?<\/ref>/g, '').trim() : undefined;
}
const numero = (s?: string) => {
  const m = s?.replace(/[(),]/g, ' ').match(/\d+/);
  return m ? Number(m[0]) : undefined;
};

/** Jogos pela seleção principal (ignora sub-xx, olímpica e seleção B) e jogos/gols no clube atual. */
export function estatisticasInfobox(t: string): { capsSelecao?: number; jogosClube?: number; golsClube?: number } {
  let capsSelecao: number | undefined;
  for (let i = 1; i <= 12; i++) {
    const time = campo(t, 'nationalteam' + i);
    if (!time) continue;
    if (/u-?\s?\d{2}|under[- ]?\d{2}|sub-?\d{2}|olympic|olímpic|\bb\b|amateur|futsal/i.test(time)) continue;
    const c = numero(campo(t, 'nationalcaps' + i));
    if (c !== undefined) capsSelecao = Math.max(capsSelecao ?? 0, c);
  }
  // clube atual: última passagem cujo período está em aberto ("2021–")
  let atual = -1;
  for (let i = 1; i <= 20; i++) {
    const anos = campo(t, 'years' + i);
    if (!anos) continue;
    if (/–\s*(\}\})?\s*$|-\s*$|present/.test(anos.replace(/&ndash;/g, '–')) && !/loan|empr/i.test(campo(t, 'clubs' + i) ?? '')) atual = i;
  }
  if (atual < 0) return { capsSelecao };
  return { capsSelecao, jogosClube: numero(campo(t, 'caps' + atual)), golsClube: numero(campo(t, 'goals' + atual)) };
}

const PONTOS_SEL: Record<string, number> = Object.fromEntries(SELECOES.map((x) => [x.id, x.pontos]));
/** Mesmo bônus de seleção de calibracao.ts. */
function bonusSelecao(caps: number, nac: string): number {
  const forcaSel = clamp(((PONTOS_SEL[nac] ?? 1350) - 1250) / 630, 0.3, 1);
  return caps > 0 ? Math.min(7, 1.5 + Math.sqrt(caps) * 0.8) * forcaSel : 0;
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const famaSitelinks = (s: number) => clamp((Math.sqrt(s) - 3) * 1.4, -4, 7);
const rankBonus = (r: number | undefined) => (r === undefined ? 0 : r < 5 ? 2 : r < 14 ? 0.5 : -1.5);

async function consultar(lang: 'en' | 'pt', titulos: string[], comTexto: boolean): Promise<Map<string, Pagina>> {
  const out = new Map<string, Pagina>();
  for (let i = 0; i < titulos.length; i += 50) {
    const lote = titulos.slice(i, i + 50);
    const props = comTexto ? 'revisions|pageviews|langlinks' : 'pageviews';
    const extra = comTexto ? `&rvprop=content&rvslots=main&rvsection=0&lllang=${lang === 'en' ? 'pt' : 'en'}&lllimit=max` : '';
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=${props}${extra}&pvipdays=60&titles=${encodeURIComponent(lote.join('|'))}`;
    // a API pagina visualizações/langlinks (pvipcontinue, llcontinue): junta todas as páginas da resposta
    const r = await getJSON<Resp>(url);
    let cont = r.continue;
    for (let k = 0; cont && k < 20; k++) {
      const q = Object.entries(cont).map(([a, b]) => `&${a}=${encodeURIComponent(b)}`).join('');
      const r2 = await getJSON<Resp>(url + q);
      const porT = new Map((r.query?.pages ?? []).map((p) => [p.title, p]));
      for (const p of r2.query?.pages ?? []) {
        const alvo = porT.get(p.title);
        if (!alvo) continue;
        if (p.pageviews) alvo.pageviews = { ...(alvo.pageviews ?? {}), ...Object.fromEntries(Object.entries(p.pageviews).filter(([, v]) => v !== null)) };
        if (p.langlinks) alvo.langlinks = [...(alvo.langlinks ?? []), ...p.langlinks];
        if (p.revisions && !alvo.revisions) alvo.revisions = p.revisions;
      }
      cont = r2.continue;
    }
    const alias = new Map<string, string>();
    for (const x of [...(r.query?.normalized ?? []), ...(r.query?.redirects ?? [])]) alias.set(x.from, x.to);
    const porTitulo = new Map((r.query?.pages ?? []).map((p) => [p.title, p]));
    for (const t of lote) {
      let alvo = t;
      for (let k = 0; k < 3 && alias.has(alvo); k++) alvo = alias.get(alvo)!;
      const p = porTitulo.get(alvo);
      if (p && !p.missing) out.set(t, p);
    }
    if ((i / 50) % 20 === 0) console.log(`  ${lang}: ${Math.min(i + 50, titulos.length)}/${titulos.length}`);
  }
  return out;
}

const visitas = (p?: Pagina) => Object.values(p?.pageviews ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0);

export async function enriquecerJogadores(jogadores: JogadorSeed[], clubes: ClubeSeed[]): Promise<{ posicoes: number; comVisitas: number }> {
  const comWiki = jogadores.filter((j) => j.wiki);
  const porLang: Record<'en' | 'pt', string[]> = { en: [], pt: [] };
  for (const j of comWiki) {
    const [lang, ...resto] = j.wiki!.split(':');
    if (lang === 'en' || lang === 'pt') porLang[lang].push(resto.join(':'));
  }
  console.log(`enriquecendo ${comWiki.length} jogadores (en ${porLang.en.length}, pt ${porLang.pt.length})…`);
  const paginas = { en: await consultar('en', [...new Set(porLang.en)], true), pt: await consultar('pt', [...new Set(porLang.pt)], true) };
  // segunda língua: só visualizações
  const outra: Record<'en' | 'pt', string[]> = { en: [], pt: [] };
  for (const lang of ['en', 'pt'] as const) for (const p of paginas[lang].values()) for (const l of p.langlinks ?? []) if (l.lang === 'en' || l.lang === 'pt') outra[l.lang as 'en' | 'pt'].push(l.title);
  const segunda = { en: await consultar('en', [...new Set(outra.en)], false), pt: await consultar('pt', [...new Set(outra.pt)], false) };

  const info = new Map<string, { pos: string[]; views: number; est: ReturnType<typeof estatisticasInfobox> }>();
  for (const j of comWiki) {
    const [lang, ...resto] = j.wiki!.split(':') as ['en' | 'pt', ...string[]];
    const p = paginas[lang]?.get(resto.join(':'));
    if (!p) continue;
    const ll = p.langlinks?.find((l) => l.lang === (lang === 'en' ? 'pt' : 'en'));
    const p2 = ll ? segunda[lang === 'en' ? 'pt' : 'en'].get(ll.title) : undefined;
    const texto = p.revisions?.[0]?.slots?.main?.content ?? '';
    info.set(j.id, { pos: posicoesInfobox(texto), views: visitas(p) + visitas(p2), est: estatisticasInfobox(texto) });
  }

  // posição
  let posicoes = 0;
  for (const j of jogadores) {
    const x = info.get(j.id);
    if (!x) continue;
    const nova = posicaoDoInfobox(x.pos, j.pos, j.pe ?? 'D');
    if (nova && nova !== j.pos) {
      j.pos = nova;
      posicoes++;
    }
  }

  // overall: o nível absoluto continua vindo do clube/seleção/idade; a popularidade atual (visualizações)
  // só ordena o elenco — percentil dentro do clube — no lugar do ranking por sitelinks (que favorecia europeus).
  const reps = new Map(clubes.map((c) => [c.id, c]));
  const logV = (j: JogadorSeed) => Math.log10((info.get(j.id)?.views ?? 0) + 1);
  const porClube = new Map<string, JogadorSeed[]>();
  for (const j of jogadores) if (j.clube && !j.base) (porClube.get(j.clube) ?? porClube.set(j.clube, []).get(j.clube)!).push(j);
  const pct = new Map<string, number>();
  const rankAntigo = new Map<string, number>();
  for (const el of porClube.values()) {
    // ranking antigo (mesma regra de calibracao.ts) para remover o bônus que ele dava
    [...el].sort((a, b) => (b.fama ?? 0) + (b.caps ?? 0) * 0.3 - ((a.fama ?? 0) + (a.caps ?? 0) * 0.3)).forEach((j, i) => rankAntigo.set(j.id, i));
    const ord = [...el].sort((a, b) => logV(a) + (a.caps ?? 0) * 0.01 - (logV(b) + (b.caps ?? 0) * 0.01));
    ord.forEach((j, i) => pct.set(j.id, el.length > 1 ? i / (el.length - 1) : 0.5));
  }
  let comVisitas = 0;
  for (const j of jogadores) {
    const x = info.get(j.id);
    if (x) {
      j.visitas = x.views;
      comVisitas++;
    }
    const p = pct.get(j.id);
    if (p === undefined) continue; // sem clube ou da base: mantém a calibração original
    const base = j as JogadorBase;
    base.ovrSitelinks ??= j.ovr;
    base.potSitelinks ??= j.pot;
    const base2 = base as JogadorBase & { capsOriginal?: number };
    base2.capsOriginal ??= j.caps ?? 0;
    const sl = famaSitelinks(j.fama ?? 0);
    // caps corretos (infobox): troca o bônus de seleção calculado com o número errado da Wikidata
    const est = x?.est;
    const caps = est?.capsSelecao ?? (base2.capsOriginal > 160 ? 0 : base2.capsOriginal);
    const semFama = base.ovrSitelinks - sl - rankBonus(rankAntigo.get(j.id)) - bonusSelecao(base2.capsOriginal, j.nac) + bonusSelecao(caps, j.nac);
    j.caps = caps || undefined;
    const c = j.clube ? reps.get(j.clube) : undefined;
    // popularidade: percentil no elenco; em clubes estrangeiros, metade vem da popularidade mundial
    const noElenco = (p - 0.45) * 15; // topo do elenco +8, fundo −7
    const mundial = clamp((Math.log10((x?.views ?? 0) + 1) - 4.7) * 5, -7, 9);
    const popularidade = c && c.pais !== 'BRA' ? 0.5 * noElenco + 0.5 * mundial : noElenco;
    // artilheiros/garçons: gols por jogo no clube atual (com amostra mínima)
    let golsB = 0;
    if (est?.jogosClube && est.jogosClube >= 15 && est.golsClube !== undefined && ['ATA', 'PD', 'PE', 'MEI'].includes(j.pos)) {
      const gpj = est.golsClube / est.jogosClube;
      golsB = clamp((gpj - (j.pos === 'ATA' ? 0.3 : 0.18)) * 10, -2, 4);
    }
    const teto = c ? 36 + c.rep * 0.36 + (c.tipo === 'mercado' ? ((LIGA_PAIS[c.pais] ?? 48) - 58) * 0.3 : 0) + 20 : 94;
    const gap = base.potSitelinks - base.ovrSitelinks;
    j.ovr = Math.round(clamp(semFama + 0.45 * sl + popularidade + golsB, 30, Math.min(94, teto)) * 10) / 10;
    j.pot = Math.round(clamp(j.ovr + gap, j.ovr, 95) * 10) / 10;
  }
  return { posicoes, comVisitas };
}

// execução direta
if (process.argv[1]?.endsWith('enriquecer.ts')) {
  const dir = join(import.meta.dirname, '..', '..', 'packages', 'data', 'seeds');
  const jogadores = JSON.parse(readFileSync(join(dir, 'jogadores.json'), 'utf8')) as JogadorSeed[];
  const clubes = JSON.parse(readFileSync(join(dir, 'clubes.json'), 'utf8')) as ClubeSeed[];
  const r = await enriquecerJogadores(jogadores, clubes);
  console.log(`posições corrigidas: ${r.posicoes} · jogadores com visualizações: ${r.comVisitas}`);
  const cur = aplicarCuradoria(jogadores);
  console.log(`curadoria: ${cur.aplicados} jogadores${cur.naoEncontrados.length ? ` · não encontrados: ${cur.naoEncontrados.join(', ')}` : ''}`);
  // reavaliação por desempenho recente (scripts/import/desempenho.ts), sobre o overall recém-calculado
  const arqDesempenho = join(dir, 'desempenho.json');
  if (existsSync(arqDesempenho)) {
    for (const j of jogadores as (JogadorSeed & { ovrAntesDesempenho?: number; potAntesDesempenho?: number })[]) {
      delete j.ovrAntesDesempenho;
      delete j.potAntesDesempenho;
    }
    const n = aplicarDesempenho(jogadores, (JSON.parse(readFileSync(arqDesempenho, 'utf8')) as { ajustes: Record<string, AjusteDesempenho> }).ajustes);
    console.log(`desempenho: ${n} jogadores ajustados`);
  }
  writeFileSync(join(dir, 'jogadores.json'), JSON.stringify(jogadores));
}
