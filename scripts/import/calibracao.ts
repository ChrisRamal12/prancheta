import type { JogadorSeed } from '../../packages/data/src/schema';
import type { Entity } from './wikidata';
import { claimIds } from './wikidata';
import { LIGA_PAIS, PAIS_QID, SELECOES } from './tabelas';
import type { JogadorBruto } from './elencos';

export interface ClubeCal {
  id: string;
  rep: number;
  tipo: 'brasileiro' | 'continental' | 'mercado';
  pais: string;
  sitelinks: number;
}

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

export interface Entrada {
  reg: Reg;
  qid?: string;
  ent?: Entity;
  posicoes: string[];
  pe: string;
  nasc?: string;
  alt?: number;
  fama: number;
  capsWd: number;
  nomeCompleto?: string;
  foto?: string;
  wiki?: string;
}

type Pos = JogadorSeed['pos'];

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}
const u01 = (s: string) => hash(s) / 4294967296;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

function posicaoDe(labels: string[], grossa: JogadorBruto['posGrossa'], pe: string, chave: string): Pos {
  const ladoEsq = /left/.test(pe);
  for (const l of labels) {
    if (!l) continue;
    if (/goalkeeper/.test(l)) return 'GOL';
    if (/left[- ]?(back|wing-back|full-back)/.test(l)) return 'LE';
    if (/right[- ]?(back|wing-back|full-back)/.test(l)) return 'LD';
    if (/full-back|wing-back|fullback/.test(l)) return ladoEsq ? 'LE' : 'LD';
    if (/centre-back|center-back|central defender|sweeper|centre back/.test(l)) return 'ZAG';
    if (/defensive midfield|holding/.test(l)) return 'VOL';
    if (/attacking midfield|playmaker|trequartista/.test(l)) return 'MEI';
    if (/left winger|left wing/.test(l)) return 'PE';
    if (/right winger|right wing/.test(l)) return 'PD';
    if (/winger|wide midfield|wing half/.test(l)) return ladoEsq ? 'PE' : 'PD';
    if (/second striker|centre-forward|center-forward|striker|forward/.test(l)) {
      if (grossa === 'MF') return 'MEI';
      return 'ATA';
    }
    if (/midfield/.test(l)) {
      if (grossa === 'FW') return 'MEI';
      return 'MC';
    }
    if (/defender/.test(l)) {
      if (grossa === 'MF') return 'VOL';
      return 'ZAG';
    }
  }
  const r = u01(chave + 'pos');
  switch (grossa) {
    case 'GK':
      return 'GOL';
    case 'DF':
      return r < 0.5 ? 'ZAG' : r < 0.75 ? 'LD' : 'LE';
    case 'MF':
      return r < 0.35 ? 'VOL' : r < 0.7 ? 'MC' : 'MEI';
    case 'FW':
      return r < 0.45 ? 'ATA' : r < 0.72 ? 'PD' : 'PE';
    default:
      return (['ZAG', 'MC', 'ATA', 'VOL', 'LD', 'LE', 'MEI', 'PD', 'PE'] as Pos[])[Math.floor(r * 9)];
  }
}

function peDe(pe: string, chave: string): 'D' | 'E' | 'A' {
  if (/ambidex|both/.test(pe)) return 'A';
  if (/left/.test(pe)) return 'E';
  if (/right/.test(pe)) return 'D';
  return u01(chave + 'pe') < 0.76 ? 'D' : 'E';
}

const PONTOS_SEL: Record<string, number> = Object.fromEntries(SELECOES.map((s) => [s.id, s.pontos]));

function nacionalidade(e: Entrada, clubes: Map<string, ClubeCal>): string {
  if (e.reg.nacSel) return e.reg.nacSel;
  if (e.reg.j.nac) return e.reg.j.nac;
  for (const p of [...claimIds(e.ent, 'P1532'), ...claimIds(e.ent, 'P27')]) if (PAIS_QID[p]) return PAIS_QID[p];
  const c = e.reg.clube ? clubes.get(e.reg.clube) : undefined;
  return c?.pais && c.pais !== 'INT' ? c.pais : 'BRA';
}

function idadeEm(nasc: string, ref: string): number {
  const [y, m, d] = nasc.split('-').map(Number);
  const [ry, rm, rd] = ref.split('-').map(Number);
  let a = ry - y;
  if (rm < m || (rm === m && rd < d)) a--;
  return a;
}

/** Calcula overall e potencial coerentes com a reputação real. */
export function calibrar(lista: Entrada[], clubes: Map<string, ClubeCal>, coletadoEm: string): JogadorSeed[] {
  // ranking de fama dentro de cada elenco
  const porClube = new Map<string, Entrada[]>();
  for (const e of lista) if (e.reg.clube) (porClube.get(e.reg.clube) ?? porClube.set(e.reg.clube, []).get(e.reg.clube)!).push(e);
  const rank = new Map<Entrada, number>();
  for (const el of porClube.values()) {
    const ord = [...el].filter((x) => !x.reg.base).sort((a, b) => b.fama + (b.reg.caps ?? b.capsWd) * 0.3 - (a.fama + (a.reg.caps ?? a.capsWd) * 0.3));
    ord.forEach((x, i) => rank.set(x, i));
  }
  const out: JogadorSeed[] = [];
  const ids = new Set<string>();
  for (const e of lista) {
    const chave = e.qid ?? `${e.reg.clube}:${e.reg.j.nome}`;
    const nac = nacionalidade(e, clubes);
    const pos = posicaoDe(e.posicoes, e.reg.j.posGrossa, e.pe, chave);
    let nasc = e.nasc;
    let estimado = false;
    if (!nasc || !/^\d{4}-\d{2}-\d{2}$/.test(nasc)) {
      const idade = e.reg.base ? 17 + Math.floor(u01(chave + 'id') * 4) : 20 + Math.floor(u01(chave + 'id') * 12);
      const y = Number(coletadoEm.slice(0, 4)) - idade;
      nasc = `${y}-${String(1 + Math.floor(u01(chave + 'm') * 12)).padStart(2, '0')}-${String(1 + Math.floor(u01(chave + 'd') * 28)).padStart(2, '0')}`;
      estimado = true;
    }
    const idade = idadeEm(nasc, '2026-01-01');
    const c = e.reg.clube ? clubes.get(e.reg.clube) : undefined;
    let L: number;
    if (c) {
      L = 36 + c.rep * 0.36;
      if (c.tipo === 'mercado') L += ((LIGA_PAIS[c.pais] ?? 48) - 58) * 0.3;
    } else {
      L = 45 + ((PONTOS_SEL[nac] ?? 1300) - 1200) / 20;
    }
    const fama = clamp((Math.sqrt(e.fama) - 3) * 1.4, -4, 7);
    const caps = e.reg.caps ?? e.capsWd ?? 0;
    const forcaSel = clamp(((PONTOS_SEL[nac] ?? 1350) - 1250) / 630, 0.3, 1);
    const capsB = caps > 0 ? Math.min(7, 1.5 + Math.sqrt(caps) * 0.8) * forcaSel : 0;
    const r = rank.get(e);
    const rankB = r === undefined ? 0 : r < 5 ? 2 : r < 14 ? 0.5 : -1.5;
    let idadeB = 0;
    if (idade < 18) idadeB = -8;
    else if (idade < 20) idadeB = -5;
    else if (idade < 22) idadeB = -2.5;
    else if (idade >= 34) idadeB = -3;
    else if (idade >= 32) idadeB = -1.5;
    else if (idade >= 30) idadeB = -0.5;
    const ruido = (u01(chave + 'ovr') - 0.5) * 4;
    let ovr = L - 3 + fama + capsB + rankB + idadeB + ruido + (e.reg.base ? -6 : 0);
    if (pos === 'GOL') ovr -= 1;
    ovr = Math.round(clamp(ovr, 30, 94) * 10) / 10;
    let gap = 0;
    const rr = u01(chave + 'pot');
    if (idade <= 17) gap = 12 + rr * 14;
    else if (idade <= 19) gap = 8 + rr * 12;
    else if (idade <= 21) gap = 5 + rr * 10;
    else if (idade <= 23) gap = 2 + rr * 7;
    else if (idade <= 26) gap = rr * 4;
    if (idade <= 23) gap += Math.min(5, e.fama / 12);
    const pot = Math.round(clamp(ovr + gap, ovr, 95) * 10) / 10;
    let id = e.qid ? `p-${e.qid.toLowerCase()}` : `p-${(e.reg.clube ?? nac).toLowerCase()}-${e.reg.j.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    let k = 2;
    while (ids.has(id)) id = `${id}-${k++}`;
    ids.add(id);
    const alt = e.alt && e.alt > 1.4 && e.alt < 2.2 ? Math.round(e.alt * 100) : e.alt && e.alt > 140 && e.alt < 220 ? Math.round(e.alt) : undefined;
    out.push({
      id,
      qid: e.qid,
      nome: (e.nomeCompleto && e.nomeCompleto.length <= 60 ? e.nomeCompleto : e.reg.j.nome).trim(),
      apelido: e.reg.j.nome.slice(0, 40),
      nasc,
      nascEstimado: estimado || undefined,
      nac,
      pos,
      pe: peDe(e.pe, chave),
      alt,
      clube: e.reg.clube,
      numero: e.reg.j.numero,
      ovr,
      pot,
      fama: e.fama,
      caps: caps || undefined,
      golsSelecao: e.reg.gols || undefined,
      base: e.reg.base || undefined,
      emprestadoDe: e.reg.emprestadoDe,
      wiki: e.wiki,
      foto: e.foto,
    });
  }
  return out;
}
