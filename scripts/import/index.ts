/**
 * Importador de dados reais (Wikipedia EN/PT + Wikidata) → packages/data/seeds/*.json
 *
 *   npm run import:data            (usa cache em scripts/.cache; apague-o para recoletar)
 *
 * Fontes: Wikipedia (CC BY-SA 4.0) para elencos e participantes; Wikidata (CC0) para
 * nascimento, posição, altura, pé, jogos pela seleção e "fama" (nº de artigos).
 * Contratos, salários e valores NÃO têm fonte livre: são estimados no build do mundo.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { candidatosDaPagina, paginaEstadual, resolverQids } from './participantes';
import { ESTADUAIS, NACIONAIS } from './fontes';
import { links, limpar, secao, wikitext, type Lang } from './wiki';
import { claimIds, claimQuantity, claimString, claimTime, entidades, label, nSitelinks, qidsDeTitulos, titulo, type Entity } from './wikidata';
import { elencoDaSelecao, elencoDoClube, type JogadorBruto } from './elencos';
import { CORES_CLUBES, coresPadrao, GRUPOS_COPA_2026, LIGA_PAIS, LIGAS_MERCADO, MERCADO_EXTRA, PAIS_QID, RIVALIDADES, SAFS, SELECOES, TORCIDAS_MI } from './tabelas';
import { requisicoesDeRede } from './http';
import { calibrar, type ClubeCal } from './calibracao';
import {
  ClubeSeed,
  EstadualSeed,
  JogadorSeed,
  MetaSeed,
  ParticipantesSeed,
  RivalidadeSeed,
  SelecaoSeed,
} from '../../packages/data/src/schema';
import { z } from 'zod';

const SAIDA = join(import.meta.dirname, '..', '..', 'packages', 'data', 'seeds');
mkdirSync(SAIDA, { recursive: true });

const CLUBE_P31 = new Set(['Q476028', 'Q847017', 'Q13580678', 'Q20639856', 'Q1194951', 'Q103229495', 'Q4438121', 'Q12973014', 'Q15944511', 'Q17270000']);
const NAO_CLUBE_P31 = new Set(['Q6979593', 'Q1478437', 'Q27020041', 'Q15991290', 'Q483110', 'Q1154710', 'Q515', 'Q3184121', 'Q5']);

function isClube(e: Entity | undefined): boolean {
  if (!e) return false;
  const p31 = claimIds(e, 'P31');
  if (p31.some((x) => NAO_CLUBE_P31.has(x))) return false;
  return p31.some((x) => CLUBE_P31.has(x));
}

const log = (...a: unknown[]) => console.log('[import]', ...a);

// ───────────── participantes ─────────────

/** rótulos curtos observados por QID (para nomes de exibição) */
const rotulos = new Map<string, Map<string, number>>();
const tituloPorQid = new Map<string, { lang: Lang; titulo: string }>();

async function clubesDe(lang: Lang, pagina: string, re: RegExp, estrito = true): Promise<string[]> {
  const cands = await candidatosDaPagina(lang, pagina, re, estrito);
  const res = await resolverQids(cands);
  const ents = await entidades(res.map((r) => r.qid));
  const out: string[] = [];
  for (const r of res) {
    if (!isClube(ents.get(r.qid))) continue;
    const m = rotulos.get(r.qid) ?? new Map<string, number>();
    const rot = limpar(r.c.rotulo).replace(/\s*\(.*\)$/, '');
    if (rot && rot.length <= 30) m.set(rot, (m.get(rot) ?? 0) + 1);
    rotulos.set(r.qid, m);
    if (!tituloPorQid.has(r.qid) || lang === 'en') tituloPorQid.set(r.qid, { lang, titulo: r.c.titulo });
    if (!out.includes(r.qid)) out.push(r.qid);
  }
  return out;
}

async function primeiroComMinimo(lang: Lang, pagina: string, res: RegExp[], min: number, estrito = true): Promise<string[]> {
  let melhor: string[] = [];
  for (const re of res) {
    const r = await clubesDe(lang, pagina, re, estrito);
    if (r.length >= min) return r;
    if (r.length > melhor.length) melhor = r;
  }
  return melhor;
}

/** Entradas por fase numa tabela "Teams" (Libertadores/Sul-Americana). */
async function entradasPorFase(pagina: string, mapa: [RegExp, string][]): Promise<Record<string, string[]>> {
  const p = await wikitext('en', pagina);
  const out: Record<string, string[]> = {};
  if (!p) return out;
  const sec = secao(p.text, /^Teams$/i) ?? '';
  const linhas = sec.split(/\n\|-/);
  let atual: string | null = null;
  let resta = 0;
  const pendentes: { fase: string; titulos: string[] }[] = [];
  for (const row of linhas) {
    let achou: string | null = null;
    for (const [re, k] of mapa) if (re.test(row)) achou = k;
    if (achou) {
      atual = achou;
      const rs = row.match(/rowspan\s*=\s*"?(\d+)"?\s*\|\s*\[\[#/i) ?? row.match(/rowspan\s*=\s*"?(\d+)"?[^\n]*(Group stage|Second stage|First stage|Third stage)/i);
      resta = rs ? parseInt(rs[1], 10) : 1;
    }
    if (atual && resta > 0) {
      const ls = links(row).map((l) => l.alvo).filter((t) => !t.startsWith('#') && !/^\d{4} /.test(t));
      if (ls.length) pendentes.push({ fase: atual, titulos: ls });
      resta--;
      if (resta <= 0) atual = null;
    }
  }
  const todos = pendentes.flatMap((x) => x.titulos);
  const m = await qidsDeTitulos('en', todos);
  const ents = await entidades([...m.values()].map((x) => x.qid));
  for (const pnd of pendentes) {
    for (const t of pnd.titulos) {
      const q = m.get(t)?.qid;
      if (q && isClube(ents.get(q))) {
        (out[pnd.fase] ??= []).push(q);
        if (!tituloPorQid.has(q)) tituloPorQid.set(q, { lang: 'en', titulo: t });
        break;
      }
    }
  }
  return out;
}

// ───────────── utilidades ─────────────

export function slug(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const UF_NOMES: Record<string, string> = {
  Acre: 'AC', Alagoas: 'AL', Amapá: 'AP', Amazonas: 'AM', Bahia: 'BA', Ceará: 'CE', 'Distrito Federal': 'DF', 'Espírito Santo': 'ES', Goiás: 'GO', Maranhão: 'MA',
  'Mato Grosso': 'MT', 'Mato Grosso do Sul': 'MS', 'Minas Gerais': 'MG', Pará: 'PA', Paraíba: 'PB', Paraná: 'PR', Pernambuco: 'PE', Piauí: 'PI', 'Rio de Janeiro': 'RJ',
  'Rio Grande do Norte': 'RN', 'Rio Grande do Sul': 'RS', Rondônia: 'RO', Roraima: 'RR', 'Santa Catarina': 'SC', 'São Paulo': 'SP', Sergipe: 'SE', Tocantins: 'TO',
};

async function ufPorLocal(e: Entity): Promise<{ uf: string | null; cidade: string }> {
  const loc = [...claimIds(e, 'P159'), ...claimIds(e, 'P131')][0];
  if (!loc) return { uf: null, cidade: '' };
  let atual = (await entidades([loc])).get(loc);
  const cidade = label(atual, 'pt', 'en') ?? '';
  for (let i = 0; i < 4 && atual; i++) {
    const nome = label(atual, 'pt');
    if (nome && UF_NOMES[nome.replace(/^Estado d[eo] /, '')] && claimIds(atual, 'P31').includes('Q485258')) return { uf: UF_NOMES[nome.replace(/^Estado d[eo] /, '')], cidade };
    const prox = claimIds(atual, 'P131')[0];
    if (!prox) break;
    atual = (await entidades([prox])).get(prox);
  }
  return { uf: null, cidade };
}

const CORES_NOME: Record<string, string> = {
  white: '#ffffff', black: '#111111', red: '#c8102e', blue: '#0033a0', green: '#00843d', yellow: '#ffd200', 'sky blue': '#6cace4', 'light blue': '#6cace4', 'navy blue': '#1d2b5c', navy: '#1d2b5c',
  maroon: '#7a1f2b', claret: '#7a1f2b', burgundy: '#7a1f2b', orange: '#f47920', purple: '#5b2c83', grey: '#8a8d8f', gray: '#8a8d8f', gold: '#c99700', brown: '#6b4423', 'dark blue': '#002f6c', 'royal blue': '#0047ab', 'dark green': '#005a32', violet: '#7f3f98', pink: '#e7569a', crimson: '#a6192e', silver: '#c0c0c0', tricolor: '#7a1f2b',
};

async function coresDoClube(e: Entity): Promise<string[]> {
  const ids = claimIds(e, 'P6364').slice(0, 3);
  if (!ids.length) return [];
  const ents = await entidades(ids);
  const out: string[] = [];
  for (const id of ids) {
    const c = ents.get(id);
    const hex = claimString(c, 'P465');
    if (hex && /^[0-9a-fA-F]{6}$/.test(hex)) out.push('#' + hex.toLowerCase());
    else {
      const n = (label(c, 'en') ?? '').toLowerCase();
      if (CORES_NOME[n]) out.push(CORES_NOME[n]);
    }
  }
  return [...new Set(out)];
}

function ano(t: string | undefined): number | undefined {
  const m = t?.match(/^[+-](\d{4})/);
  return m ? parseInt(m[1], 10) : undefined;
}

function data(t: string | undefined): string | undefined {
  const m = t?.match(/^\+(\d{4})-(\d{2})-(\d{2})/);
  if (!m || m[2] === '00') return undefined;
  return `${m[1]}-${m[2]}-${m[3] === '00' ? '01' : m[3]}`;
}

function rotuloMaisComum(qid: string): string | undefined {
  const m = rotulos.get(qid);
  if (!m) return undefined;
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0];
}

function limparNomeClube(n: string): string {
  let s = n.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  if (s.length > 16) {
    s = s
      .replace(/\b(Football Club|Futbol Club|Fútbol Club|Futebol Clube|Foot-Ball Club|Associazione Calcio|Società Sportiva|Sporting Club|Club Deportivo|Club de Fútbol|Sport Club|Football|Futbol|Fútbol|Calcio)\b/gi, ' ')
      .replace(/(^|\s)(F\.?C\.?|A\.?F\.?C\.?|A\.?C\.?|S\.?C\.?|C\.?F\.?|S\.?S\.?C\.?|S\.?S\.?|U\.?S\.?|C\.?D\.?|S\.?A\.?D\.?|S\.?L\.?)(?=\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return s || n;
}

function sigla(curto: string): string {
  const s = curto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z ]/g, '')
    .toUpperCase()
    .split(' ')
    .filter((x) => x.length > 2 || /^[A-Z]{2,3}$/.test(x));
  if (!s.length) return 'CLU';
  if (s.length >= 2 && s[0].length <= 3 && /^[A-Z]{2,3}$/.test(s[0])) return s[0].padEnd(3, s[1][0]).slice(0, 3);
  return s[0].slice(0, 3).padEnd(3, 'X');
}

// ───────────── principal ─────────────

async function main() {
  const coletadoEm = new Date().toISOString().slice(0, 10);
  log('coletando participantes de 2026…');
  const serieA = await primeiroComMinimo('en', NACIONAIS.serieA, [/^League table$/i, /^Standings$/i], 18);
  const serieB = await primeiroComMinimo('en', NACIONAIS.serieB, [/^League table$/i, /^Standings$/i], 18);
  const serieC = await primeiroComMinimo('en', NACIONAIS.serieC, [/^First stage$/i, /^League table$/i, /^Teams$/i], 18);
  const serieD = await primeiroComMinimo('en', NACIONAIS.serieD, [/^Group stage$/i, /^Participating teams$/i], 80, false);
  log(`Série A ${serieA.length} | B ${serieB.length} | C ${serieC.length} | D ${serieD.length}`);
  const cdbTodos = await primeiroComMinimo('en', NACIONAIS.cdb, [/^Qualified teams$/i], 100, false);
  const cdbR1 = await clubesDe('en', NACIONAIS.cdb, /^First round$/i, false);
  log(`Copa do Brasil ${cdbTodos.length} (1ª fase ${cdbR1.length})`);
  const lib = await entradasPorFase(NACIONAIS.lib, [
    [/Group stage/i, 'grupos'],
    [/Second stage/i, 'e2'],
    [/First stage/i, 'e1'],
  ]);
  const sul = await entradasPorFase(NACIONAIS.sul, [
    [/Group stage/i, 'grupos'],
    [/First stage/i, 'primeira'],
  ]);
  log(`Libertadores g${lib.grupos?.length} e2 ${lib.e2?.length} e1 ${lib.e1?.length} | Sul-Americana g${sul.grupos?.length} p${sul.primeira?.length}`);
  const ne = await primeiroComMinimo('en', NACIONAIS.ne, [/^Group stage$/i, /^Teams$/i, /^Qualified teams$/i], 16, false);
  const sulse = await primeiroComMinimo('en', NACIONAIS.sulse, [/^Group stage$/i, /^Teams$/i, /^Qualified teams$/i], 10, false);
  const norte = await primeiroComMinimo('en', NACIONAIS.norte, [/^Qualified teams$/i, /^Group stage$/i], 10, false);
  const co = await primeiroComMinimo('en', NACIONAIS.co, [/^Qualified teams$/i, /^Group stage$/i], 10, false);
  const copinha = await primeiroComMinimo('en', NACIONAIS.copinha, [/^Group stage$/i], 60, false);
  log(`NE ${ne.length} SulSE ${sulse.length} Norte ${norte.length} CO ${co.length} Copinha ${copinha.length}`);

  const estaduais: { uf: string; nome: string; times: string[]; fonte: string }[] = [];
  for (const e of ESTADUAIS) {
    const pags = await paginaEstadual(e.uf, e.nome, e.en, e.pt);
    let times: string[] = [];
    let fonte = '';
    for (const p of pags) {
      const res =
        p.lang === 'en'
          ? [/^(First stage|Group stage|League table|Standings|Overall table|First phase)$/i, /^(Teams|Participating teams|Clubs|Participants)$/i]
          : [/^(Equipes participantes|Participantes|Clubes participantes|Times participantes|Clubes|Equipes)$/i, /^(Primeira fase|Fase de grupos|Classificação|Fase única|Fase classificatória)$/i, /2026/];
      const r = await primeiroComMinimo(p.lang, p.titulo, res, 6, false);
      if (r.length > times.length) {
        times = r;
        fonte = `${p.lang}.wikipedia: ${p.titulo}`;
      }
      if (times.length >= 8) break;
    }
    estaduais.push({ uf: e.uf, nome: e.nome, times, fonte });
    log(`  ${e.uf}: ${times.length} clubes (${fonte || 'sem fonte'})`);
  }

  // ───────── entidades dos clubes ─────────
  const brasileirosSet = new Set([...serieA, ...serieB, ...serieC, ...serieD, ...cdbTodos, ...ne, ...sulse, ...norte, ...co, ...estaduais.flatMap((e) => e.times)]);
  const continentais = new Set([...(lib.grupos ?? []), ...(lib.e2 ?? []), ...(lib.e1 ?? []), ...(sul.grupos ?? []), ...(sul.primeira ?? [])]);
  const todosClubes = [...new Set([...brasileirosSet, ...continentais])];
  await entidades(todosClubes);
  log(`clubes coletados: ${todosClubes.length}`);

  // ───────── elencos das seleções → define clubes de mercado ─────────
  log('elencos das seleções…');
  const elencosSel: Record<string, JogadorBruto[]> = {};
  for (const s of SELECOES) {
    const el = await elencoDaSelecao(s.en);
    for (const j of el) j.nac = s.id;
    elencosSel[s.id] = el;
  }
  log('  jogadores de seleção:', Object.values(elencosSel).reduce((a, b) => a + b.length, 0));

  const titulosClubeSel = [...new Set(Object.values(elencosSel).flat().map((j) => j.clubeTitulo).filter((x): x is string => !!x))];
  // ───────── ligas estrangeiras: todos os clubes, com elenco completo ─────────
  const clubesLigas: string[] = [];
  for (const l of LIGAS_MERCADO) {
    let achados: string[] = [];
    for (const pag of l.paginas) {
      const cands = await candidatosDaPagina('en', pag, /^(Teams|Clubs|Club information|Stadiums and locations|Stadia and locations|Teams and locations|Personnel and kits|Participating teams|Stadiums and personnel)/i);
      achados = [...new Set(cands.map((c) => c.titulo))];
      if (achados.length >= 10) break;
    }
    log(`  liga ${l.pais} (${l.paginas[0]}): ${achados.length} links`);
    clubesLigas.push(...achados);
    if (l.segunda) for (const a of achados) SEGUNDA_DIVISAO.add(a);
  }
  const extras = [...new Set([...MERCADO_EXTRA, ...clubesLigas])];
  const qClubeSel = await qidsDeTitulos('en', [...titulosClubeSel, ...extras]);
  const mercadoQ = new Set<string>();
  for (const v of qClubeSel.values()) if (!brasileirosSet.has(v.qid) && !continentais.has(v.qid)) mercadoQ.add(v.qid);
  const entsMercado = await entidades([...mercadoQ]);
  for (const q of [...mercadoQ]) if (!isClube(entsMercado.get(q))) mercadoQ.delete(q);
  for (const [t, v] of qClubeSel) if (!tituloPorQid.has(v.qid)) tituloPorQid.set(v.qid, { lang: 'en', titulo: t });
  log('clubes de mercado (estrangeiros):', mercadoQ.size);

  // ───────── monta clubes ─────────
  const clubes: ClubeSeed[] = [];
  const idPorQid = new Map<string, string>();
  const usados = new Set<string>();
  const ufDe = new Map<string, string>();
  for (const e of estaduais) for (const q of e.times) if (!ufDe.has(q)) ufDe.set(q, e.uf);
  const divDe = new Map<string, 'A' | 'B' | 'C' | 'D'>();
  for (const q of serieD) divDe.set(q, 'D');
  for (const q of serieC) divDe.set(q, 'C');
  for (const q of serieB) divDe.set(q, 'B');
  for (const q of serieA) divDe.set(q, 'A');

  const todosQ = [...todosClubes, ...mercadoQ];
  const ents = await entidades(todosQ);
  {
    const extras = new Set<string>();
    for (const q of todosQ) {
      const e = ents.get(q);
      for (const p of ['P115', 'P159', 'P131', 'P6364']) for (const x of claimIds(e, p).slice(0, 3)) extras.add(x);
    }
    const lv1 = await entidades([...extras]);
    const lv2 = new Set<string>();
    for (const e of lv1.values()) for (const x of claimIds(e, 'P131').slice(0, 1)) lv2.add(x);
    const e2 = await entidades([...lv2]);
    const lv3 = new Set<string>();
    for (const e of e2.values()) for (const x of claimIds(e, 'P131').slice(0, 1)) lv3.add(x);
    await entidades([...lv3]);
  }
  for (const q of todosQ) {
    const e = ents.get(q)!;
    const paisQ = claimIds(e, 'P17')[0];
    let pais = paisQ ? (PAIS_QID[paisQ] ?? 'INT') : 'INT';
    const brasileiro = brasileirosSet.has(q);
    if (brasileiro) pais = 'BRA';
    const tipo: ClubeSeed['tipo'] = brasileiro ? 'brasileiro' : continentais.has(q) ? 'continental' : 'mercado';
    const nomePt = label(e, 'pt', 'en', 'es') ?? q;
    const curtoBruto = [rotuloMaisComum(q), claimString(e, 'P1813', 'pt'), claimString(e, 'P1813', 'en'), label(e, 'pt', 'en'), nomePt].find((x) => x && x.length > 4) ?? nomePt;
    const curto = limparNomeClube(curtoBruto).replace(/^(SC|CR|EC|SE|FC|AA|CA)\s+/, (m) => (nomePt.length > 20 ? '' : m)).trim();
    let uf = ufDe.get(q) ?? null;
    let cidade = '';
    if (brasileiro) {
      const loc = await ufPorLocal(e);
      cidade = loc.cidade;
      if (!uf) uf = loc.uf;
    } else {
      const loc = [...claimIds(e, 'P159'), ...claimIds(e, 'P131')][0];
      if (loc) cidade = label((await entidades([loc])).get(loc), 'pt', 'en') ?? '';
    }
    let id = slug(curto);
    if (!id) id = slug(nomePt);
    if (usados.has(id)) id = `${id}-${(uf ?? pais).toLowerCase()}`;
    let k = 2;
    while (usados.has(id)) id = `${slug(curto)}-${k++}`;
    usados.add(id);
    idPorQid.set(q, id);
    const venueQ = claimIds(e, 'P115')[0];
    const venue = venueQ ? (await entidades([venueQ])).get(venueQ) : undefined;
    const cap = Math.round(claimQuantity(venue, 'P1083') ?? 0);
    const cores = await coresDoClube(e);
    const sl = nSitelinks(e);
    const div = divDe.get(q) ?? null;
    const torcidaMi = TORCIDAS_MI[label(e, 'pt') ?? ''] ?? TORCIDAS_MI[nomePt];
    const torcida = torcidaMi ? torcidaMi * 1000 : estimarTorcida(tipo, div, sl);
    const rep = calcularRep(tipo, div, sl, torcida, pais, e);
    clubes.push({
      id,
      qid: q,
      nome: nomePt,
      curto: curto.slice(0, 30),
      sigla: sigla(curto),
      pais,
      uf: brasileiro ? uf : null,
      cidade,
      cores: CORES_CLUBES[curto] ?? CORES_CLUBES[curto.replace(/ F\.C\.$/, '')] ?? (cores.length >= 2 ? cores.slice(0, 3) : cores.length === 1 ? [cores[0], cores[0] === '#ffffff' ? '#111111' : '#ffffff'] : coresPadrao(q)),
      estadio: { nome: label(venue, 'pt', 'en') ?? `Estádio de ${curto}`, cap: cap > 500 ? cap : Math.round(Math.max(3000, torcida * 4)) },
      torcida: Math.round(torcida),
      rep,
      divisao: div,
      tipo,
      fundacao: ano(claimTime(e, 'P571')),
      saf: SAFS.includes(label(e, 'pt') ?? '') || undefined,
      sitelinks: sl,
      wiki: tituloPorQid.get(q) ? `${tituloPorQid.get(q)!.lang}:${tituloPorQid.get(q)!.titulo}` : titulo(e, 'en') ? `en:${titulo(e, 'en')}` : undefined,
      logo: claimString(e, 'P154'),
    });
  }
  log('clubes montados:', clubes.length);

  // ───────── elencos dos clubes ─────────
  log('elencos dos clubes…');
  const brutos: { clube: string; j: JogadorBruto }[] = [];
  const convocadosPorClube = new Map<string, number>();
  for (const j of Object.values(elencosSel).flat()) {
    const q = j.clubeTitulo ? qClubeSel.get(j.clubeTitulo)?.qid : undefined;
    if (q) convocadosPorClube.set(q, (convocadosPorClube.get(q) ?? 0) + 1);
  }
  const extrasQ = new Set(extras.map((x) => qClubeSel.get(x)?.qid).filter(Boolean));
  for (const c of clubes) {
    if (c.tipo === 'mercado' && !extrasQ.has(c.qid) && (convocadosPorClube.get(c.qid!) ?? 0) < 5) continue;
    const e = ents.get(c.qid!);
    const en = titulo(e, 'en');
    const pt = titulo(e, 'pt');
    let el: JogadorBruto[] = [];
    if (en) el = await elencoDoClube('en', en);
    if (el.filter((j) => j.cat === 'pro').length < 12 && pt && c.tipo === 'brasileiro') {
      const elPt = await elencoDoClube('pt', pt);
      if (elPt.length > el.length) el = elPt;
    }
    for (const j of el) brutos.push({ clube: c.id, j });
  }
  log('  entradas de elenco:', brutos.length);

  // jogadores de seleção que não estão em elencos importados
  const qidPorTituloEn = await qidsDeTitulos('en', brutos.filter((b) => b.j.lang === 'en' && b.j.titulo).map((b) => b.j.titulo!));
  const qidPorTituloPt = await qidsDeTitulos('pt', brutos.filter((b) => b.j.lang === 'pt' && b.j.titulo).map((b) => b.j.titulo!));
  const qidSel = await qidsDeTitulos('en', Object.values(elencosSel).flat().filter((j) => j.titulo).map((j) => j.titulo!));
  const qidDe = (j: JogadorBruto) => (j.titulo ? (j.lang === 'en' ? qidPorTituloEn.get(j.titulo) : qidPorTituloPt.get(j.titulo))?.qid : undefined);

  const clubePorTituloEn = new Map<string, string>();
  for (const c of clubes) {
    const e = ents.get(c.qid!);
    const en = titulo(e, 'en');
    if (en) clubePorTituloEn.set(en, c.id);
  }
  for (const [t, v] of qClubeSel) if (idPorQid.has(v.qid)) clubePorTituloEn.set(t, idPorQid.get(v.qid)!);

  interface Reg {
    j: JogadorBruto;
    qid?: string;
    clube: string | null;
    base: boolean;
    emprestadoDe?: string;
    caps?: number;
    gols?: number;
    nasc?: string;
    nacSel?: string;
  }
  const porChave = new Map<string, Reg>();
  const prioridade = (r: Reg) => (r.j.cat === 'pro' ? 3 : r.j.cat === 'base' ? 2 : 1);
  for (const { clube, j } of brutos) {
    const qid = qidDe(j);
    const chave = qid ?? `${clube}:${slug(j.nome)}`;
    const empDe = j.emprestadoDe ? clubePorTituloEn.get(j.emprestadoDe) : undefined;
    const novo: Reg = { j, qid, clube, base: j.cat === 'base', emprestadoDe: empDe };
    const ant = porChave.get(chave);
    if (!ant || prioridade(novo) > prioridade(ant)) porChave.set(chave, novo);
  }
  for (const [nac, el] of Object.entries(elencosSel)) {
    for (const j of el) {
      const qid = j.titulo ? qidSel.get(j.titulo)?.qid : undefined;
      const chave = qid ?? `sel-${nac}:${slug(j.nome)}`;
      const ant = porChave.get(chave);
      if (ant) {
        ant.caps = j.caps;
        ant.gols = j.gols;
        ant.nasc = ant.nasc ?? j.nasc;
        ant.nacSel = nac;
        continue;
      }
      const clube = j.clubeTitulo ? (clubePorTituloEn.get(j.clubeTitulo) ?? null) : null;
      porChave.set(chave, { j, qid, clube, base: false, caps: j.caps, gols: j.gols, nasc: j.nasc, nacSel: nac });
    }
  }
  log('jogadores únicos:', porChave.size);

  // ───────── Wikidata dos jogadores ─────────
  const qidsJog = [...porChave.values()].map((r) => r.qid).filter((x): x is string => !!x);
  log('consultando Wikidata de', qidsJog.length, 'jogadores…');
  const entsJog = await entidades(qidsJog);
  const posQ = new Set<string>();
  const peQ = new Set<string>();
  for (const e of entsJog.values()) {
    for (const p of claimIds(e, 'P413')) posQ.add(p);
    for (const p of claimIds(e, 'P552')) peQ.add(p);
  }
  const entsPos = await entidades([...posQ, ...peQ]);
  const posNome = new Map<string, string>();
  for (const [q, e] of entsPos) posNome.set(q, (label(e, 'en') ?? '').toLowerCase());

  // ───────── calibração e saída ─────────
  const clubeCal = new Map<string, ClubeCal>(clubes.map((c) => [c.id, { id: c.id, rep: c.rep, tipo: c.tipo, pais: c.pais, sitelinks: c.sitelinks }]));
  const jogadores: JogadorSeed[] = calibrar([...porChave.values()].map((r) => {
    const e = r.qid ? entsJog.get(r.qid) : undefined;
    return {
      reg: r,
      qid: r.qid,
      ent: e,
      posicoes: claimIds(e, 'P413').map((q) => posNome.get(q) ?? ''),
      pe: claimIds(e, 'P552').map((q) => posNome.get(q) ?? '').join(' '),
      nasc: data(claimTime(e, 'P569')) ?? r.nasc,
      alt: claimQuantity(e, 'P2048'),
      fama: nSitelinks(e),
      capsWd: capsDaSelecao(e),
      nomeCompleto: label(e, 'pt', 'en'),
      foto: claimString(e, 'P18'),
      wiki: r.j.titulo ? `${r.j.lang}:${r.j.titulo}` : undefined,
    };
  }), clubeCal, coletadoEm);
  log('jogadores calibrados:', jogadores.length);

  // ───────── seleções ─────────
  const selecoes: SelecaoSeed[] = SELECOES.map((s) => ({ id: s.id, nome: s.nome, confed: s.confed as SelecaoSeed['confed'], pontos: s.pontos, cores: s.cores }));

  // ───────── participantes ─────────
  const id = (q: string) => idPorQid.get(q)!;
  const ids = (l: string[] | undefined) => (l ?? []).map(id).filter(Boolean);
  const A = ids(serieA);
  const r5 = [...A];
  const r1 = ids(cdbR1).filter((x) => !A.includes(x)).slice(0, 28);
  const nomesR3 = ['ponte-preta', 'barra', 'paysandu'];
  const r3 = nomesR3.filter((n) => clubes.some((c) => c.id === n));
  const outrosCdb = ids(cdbTodos).filter((x) => !A.includes(x) && !r1.includes(x) && !r3.includes(x));
  const repDe = (x: string) => clubes.find((c) => c.id === x)?.rep ?? 0;
  while (r3.length < 4 && outrosCdb.length) {
    const melhor = [...outrosCdb].sort((a, b) => repDe(b) - repDe(a))[0];
    r3.push(melhor);
    outrosCdb.splice(outrosCdb.indexOf(melhor), 1);
  }
  const participantes = {
    ano: 2026 as const,
    serieA: A,
    serieB: ids(serieB),
    serieC: ids(serieC),
    serieD: ids(serieD),
    cdb: { r1, r2: outrosCdb.slice(0, 74), r3, r5 },
    lib: { e1: ids(lib.e1), e2: ids(lib.e2), grupos: ids(lib.grupos) },
    sul: (() => {
      const naLib = new Set([...ids(lib.e1), ...ids(lib.e2), ...ids(lib.grupos)]);
      const pais = (x: string) => clubes.find((c) => c.id === x)?.pais ?? '';
      const g = ids(sul.grupos).filter((x) => !naLib.has(x));
      const grupos = [...g.filter((x) => pais(x) === 'BRA' || pais(x) === 'ARG'), ...g.filter((x) => pais(x) !== 'BRA' && pais(x) !== 'ARG')].slice(0, 12);
      return { primeira: ids(sul.primeira).filter((x) => !naLib.has(x) && !grupos.includes(x)), grupos };
    })(),
    ne: ids(ne),
    sulse: ids(sulse),
    norte: ids(norte),
    co: ids(co),
    copinha: ids(copinha),
    sub20: [...A].sort((a, b) => repDe(b) - repDe(a)),
    supercopa: ['flamengo', 'corinthians'].every((x) => clubes.some((c) => c.id === x)) ? (['flamengo', 'corinthians'] as [string, string]) : null,
    // Recopa 2026: campeão da Libertadores 2025 (Flamengo) × campeão da Sul-Americana 2025 (Lanús)
    recopa: (() => {
      const lib = clubes.find((c) => c.id === 'flamengo')?.id;
      const sul = clubes.find((c) => /lan[uú]s/i.test(c.nome) && c.pais === 'ARG')?.id;
      return lib && sul ? ([lib, sul] as [string, string]) : null;
    })(),
    copa2026: GRUPOS_COPA_2026,
  };

  // ───────── estaduais ─────────
  const VAGAS_D: Record<string, number> = { AC: 3, AL: 3, AP: 2, AM: 3, BA: 4, CE: 5, DF: 4, ES: 3, GO: 5, MA: 4, MT: 5, MS: 2, MG: 5, PA: 2, PB: 3, PR: 4, PE: 4, PI: 4, RJ: 6, RN: 3, RS: 4, RO: 2, RR: 3, SC: 4, SP: 5, SE: 2, TO: 2 };
  const VAGAS_CDB: Record<string, number> = { SP: 10, RJ: 6, MG: 6, RS: 6, PR: 5, SC: 5, BA: 4, PE: 4, CE: 4, GO: 4, PA: 4 };
  const PREMIO: Record<string, number> = { SP: 5_000_000, RJ: 3_000_000, MG: 3_000_000, RS: 2_500_000, PR: 1_500_000, SC: 1_200_000, BA: 1_200_000, PE: 1_200_000, CE: 1_000_000, GO: 1_000_000 };
  const estSeeds: EstadualSeed[] = [];
  for (const e of estaduais) {
    let times = ids(e.times).filter((x) => clubes.find((c) => c.id === x)?.uf === e.uf);
    // completa com clubes do estado nas competições nacionais
    if (times.length < 6) {
      const extra = clubes.filter((c) => c.uf === e.uf && !times.includes(c.id)).sort((a, b) => b.rep - a.rep);
      times = [...times, ...extra.map((c) => c.id)].slice(0, 8);
    }
    if (times.length < 4) continue;
    const n = times.length;
    const formato =
      n <= 10
        ? { tipo: 'liga' as const, classificam: 4, mata: [{ nome: 'Semifinal', idaVolta: false }, { nome: 'Final', idaVolta: true }] }
        : n <= 14
          ? { tipo: 'grupos' as const, nGrupos: 2, classificam: 2, mata: [{ nome: 'Semifinal', idaVolta: false }, { nome: 'Final', idaVolta: true }] }
          : { tipo: 'liga' as const, rodadas: 8, classificam: 8, mata: [{ nome: 'Quartas de final', idaVolta: false }, { nome: 'Semifinal', idaVolta: false }, { nome: 'Final', idaVolta: true }] };
    estSeeds.push({ uf: e.uf, nome: e.nome, formato, times, premio: PREMIO[e.uf] ?? 400_000, vagasCdb: VAGAS_CDB[e.uf] ?? 3, vagasD: VAGAS_D[e.uf] ?? 3, fonte: e.fonte || 'clubes do estado nas competições nacionais' });
  }

  // ───────── rivalidades ─────────
  const porCurto = new Map<string, string>();
  for (const c of clubes) {
    porCurto.set(c.curto.toLowerCase(), c.id);
    porCurto.set(c.nome.toLowerCase(), c.id);
  }
  const achar = (nome: string) => porCurto.get(nome.toLowerCase()) ?? clubes.find((c) => c.curto.toLowerCase().startsWith(nome.toLowerCase()))?.id;
  const rivalidades: RivalidadeSeed[] = [];
  for (const [a, b, nome] of RIVALIDADES) {
    const ia = achar(a);
    const ib = achar(b);
    if (ia && ib && ia !== ib) rivalidades.push({ a: ia, b: ib, nome });
  }

  // ───────── validação e escrita ─────────
  const escrever = <T>(arquivo: string, schema: z.ZodType<T>, dados: T) => {
    const r = schema.safeParse(dados);
    if (!r.success) {
      console.error(`Falha de validação em ${arquivo}:`, JSON.stringify(r.error.issues.slice(0, 5), null, 1));
      throw new Error('schema');
    }
    writeFileSync(join(SAIDA, arquivo), JSON.stringify(dados, null, arquivo.includes('jogadores') ? 0 : 1));
  };
  escrever('clubes.json', z.array(ClubeSeed), clubes);
  escrever('jogadores.json', z.array(JogadorSeed), jogadores);
  escrever('selecoes.json', z.array(SelecaoSeed), selecoes);
  escrever('estaduais.json', z.array(EstadualSeed), estSeeds);
  escrever('rivalidades.json', z.array(RivalidadeSeed), rivalidades);
  const relax = ParticipantesSeed.extend({ serieA: z.array(z.string()), serieB: z.array(z.string()), serieC: z.array(z.string()) });
  escrever('participantes-2026.json', relax, participantes);
  const meta: MetaSeed = {
    versao: `2026.${coletadoEm.replace(/-/g, '')}`,
    coletadoEm,
    fontes: [
      { nome: 'Wikipedia (inglês)', url: 'https://en.wikipedia.org', licenca: 'CC BY-SA 4.0', uso: 'elencos atuais (Fs player), participantes das competições de 2026, elencos de seleções' },
      { nome: 'Wikipedia (português)', url: 'https://pt.wikipedia.org', licenca: 'CC BY-SA 4.0', uso: 'participantes de estaduais e elencos de clubes menores' },
      { nome: 'Wikidata', url: 'https://www.wikidata.org', licenca: 'CC0 1.0', uso: 'datas de nascimento, posições, altura, pé, jogos pela seleção, estádios, cores, fundação e fama (nº de artigos)' },
    ],
    observacoes: [
      'Contratos, salários e valores de mercado não possuem fonte livre e são estimados no build do mundo (marcados como estimados).',
      'Atributos são calibrados a partir do nível do clube, fama (sitelinks), jogos pela seleção e idade.',
      'Clubes sem elenco disponível nas fontes recebem jogadores gerados, marcados como gerados.',
      `Requisições de rede nesta coleta: ${requisicoesDeRede()}.`,
    ],
    contagem: {
      clubes: clubes.length,
      brasileiros: clubes.filter((c) => c.tipo === 'brasileiro').length,
      continentais: clubes.filter((c) => c.tipo === 'continental').length,
      mercado: clubes.filter((c) => c.tipo === 'mercado').length,
      jogadores: jogadores.length,
      estaduais: estSeeds.length,
    },
  };
  escrever('meta.json', MetaSeed, meta);
  log('OK →', SAIDA, meta.contagem);
}

function capsDaSelecao(e: Entity | undefined): number {
  let caps = 0;
  for (const c of e?.claims?.P54 ?? []) {
    const q = c.qualifiers?.P1350?.[0]?.datavalue?.value as { amount?: string } | undefined;
    const n = q?.amount ? parseInt(q.amount, 10) : 0;
    // heurística: seleções têm muitos jogos registrados; pega o maior valor (seleção principal)
    if (n > caps && n < 250) caps = n;
  }
  return caps;
}

function estimarTorcida(tipo: ClubeSeed['tipo'], div: string | null, sl: number): number {
  if (tipo !== 'brasileiro') return Math.round(200 + sl * sl * 3);
  const base = div === 'A' ? 600 : div === 'B' ? 250 : div === 'C' ? 100 : div === 'D' ? 40 : 15;
  return Math.round(base * (0.6 + sl / 25));
}

/** títulos (en) de clubes de segunda divisão estrangeira: nível-base menor */
const SEGUNDA_DIVISAO = new Set<string>();

function calcularRep(tipo: ClubeSeed['tipo'], div: string | null, sl: number, torcidaMil: number, pais: string, e: Entity): number {
  const segunda = SEGUNDA_DIVISAO.has(titulo(e, 'en') ?? '');
  const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
  if (tipo === 'brasileiro') {
    const base = div === 'A' ? 62 : div === 'B' ? 48 : div === 'C' ? 38 : div === 'D' ? 29 : 20;
    const fama = clamp((sl - 15) * 0.22, -5, 16);
    const torc = Math.min(12, Math.sqrt(torcidaMil / 1000) * 2);
    return Math.round(clamp(base + fama + torc, 5, 97));
  }
  const liga = (LIGA_PAIS[pais] ?? 48) - (segunda ? 10 : 0);
  const fama = clamp((sl - 25) * 0.2, -8, 26);
  return Math.round(clamp(liga + fama, 20, 99));
}

void calcularRep;
await main();
