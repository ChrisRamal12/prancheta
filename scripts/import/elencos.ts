import { limpar, links, templates, wikitext, type Lang } from './wiki';
import { codigoNac } from './tabelas';

export type Cat = 'pro' | 'base' | 'emprestado';

export interface JogadorBruto {
  nome: string; // rótulo exibido
  titulo?: string; // artigo (para Wikidata)
  lang: Lang;
  nac: string | null;
  posGrossa: 'GK' | 'DF' | 'MF' | 'FW' | null;
  numero?: number;
  cat: Cat;
  /** clube de onde veio emprestado (título do artigo) */
  emprestadoDe?: string;
  /** dados de seleção */
  nasc?: string;
  caps?: number;
  gols?: number;
  clubeTitulo?: string;
  clubeNat?: string;
}

const RE_LOAN = /loan|empr[eé]stad/i;
const RE_BASE = /youth|reserve|under[- ]?2\d|u-?2\d|u2\d|b team|academy|juniores|sub-2\d|base/i;
const RE_ELENCO = /squad|players|plantel|elenco|first team|current|team/i;
const RE_IGNORAR = /former|retired|notable|records|staff|coach|history|captains|managers|personnel|board|hall/i;

function posDe(s: string | undefined): JogadorBruto['posGrossa'] {
  const p = (s ?? '').toUpperCase().trim();
  if (p.startsWith('GK') || p === 'GOL' || p === 'G') return 'GK';
  if (p.startsWith('DF') || p === 'DEF' || p === 'ZAG' || p === 'LAT' || p === 'D') return 'DF';
  if (p.startsWith('MF') || p === 'MEI' || p === 'VOL' || p === 'M') return 'MF';
  if (p.startsWith('FW') || p === 'ATA' || p === 'A') return 'FW';
  return null;
}

/** Elenco a partir do artigo do clube (Fs player). */
export async function elencoDoClube(lang: Lang, titulo: string): Promise<JogadorBruto[]> {
  const p = await wikitext(lang, titulo);
  if (!p) return [];
  const out = parseFs(p.text, lang);
  if (out.length >= 8 || lang === 'en') return out;
  // pt: elenco em predefinição separada ({{Elenco Clube}})
  const m = p.text.match(/\{\{\s*(Elenco [^}|]+)\}\}/);
  if (m) {
    const t = await wikitext('pt', `Predefinição:${m[1].trim()}`);
    if (t) return parseFs(t.text, 'pt');
  }
  return out;
}

function parseFs(text: string, lang: Lang): JogadorBruto[] {
  const out: JogadorBruto[] = [];
  const lines = text.split('\n');
  let cat: Cat | null = lang === 'pt' ? 'pro' : null;
  let dentroElenco = lang === 'pt';
  for (const line of lines) {
    const h = line.match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if (h) {
      const nome = limpar(h[2]);
      if (RE_IGNORAR.test(nome)) {
        dentroElenco = false;
        cat = null;
      } else if (RE_LOAN.test(nome)) {
        dentroElenco = true;
        cat = 'emprestado';
      } else if (RE_BASE.test(nome)) {
        dentroElenco = true;
        cat = 'base';
      } else if (RE_ELENCO.test(nome)) {
        dentroElenco = true;
        cat = 'pro';
      } else if (h[1].length <= 2) {
        dentroElenco = false;
        cat = null;
      }
      continue;
    }
    if (!dentroElenco || !cat) continue;
    for (const t of templates(line, /^(fs player|futebol elenco jogador|jogador elenco|fs player2|elenco jogador)$/i)) {
      const pr = t.params;
      const nomeRaw = pr.name ?? pr.nome ?? pr['3'] ?? '';
      const l = links(nomeRaw)[0];
      const nome = limpar(nomeRaw);
      if (!nome) continue;
      const other = pr.other ?? pr.outro ?? pr.obs ?? '';
      let emprestadoDe: string | undefined;
      if (/on loan from|emprestado/i.test(other)) emprestadoDe = links(other)[0]?.alvo;
      out.push({
        nome,
        titulo: l?.alvo,
        lang,
        nac: codigoNac(pr.nat ?? pr.nac ?? pr.país ?? pr['1']),
        posGrossa: posDe(pr.pos ?? pr.posição ?? pr['2']),
        numero: pr.no ? parseInt(pr.no, 10) || undefined : undefined,
        cat,
        emprestadoDe,
      });
    }
  }
  return out;
}

/** Elenco atual da seleção (nat fs g player) + convocados recentes. */
export async function elencoDaSelecao(titulo: string): Promise<JogadorBruto[]> {
  const p = await wikitext('en', titulo);
  if (!p) return [];
  const out: JogadorBruto[] = [];
  for (const t of templates(p.text, /^(nat fs g player|nat fs r player|nat fs player)$/i)) {
    const pr = t.params;
    const nomeRaw = pr.name ?? '';
    const l = links(nomeRaw)[0];
    const nome = limpar(nomeRaw);
    if (!nome) continue;
    let nasc: string | undefined;
    const bd = (pr.age ?? '').match(/(\d{4})\|(\d{1,2})\|(\d{1,2})/);
    if (bd) nasc = `${bd[1]}-${bd[2].padStart(2, '0')}-${bd[3].padStart(2, '0')}`;
    const clubeL = links(pr.club ?? '')[0];
    out.push({
      nome,
      titulo: l?.alvo,
      lang: 'en',
      nac: null,
      posGrossa: posDe(pr.pos),
      cat: 'pro',
      nasc,
      caps: pr.caps ? parseInt(pr.caps, 10) || 0 : undefined,
      gols: pr.goals ? parseInt(pr.goals, 10) || 0 : undefined,
      clubeTitulo: clubeL?.alvo,
      clubeNat: (pr.clubnat ?? '').trim() || undefined,
    });
  }
  // remove duplicados (mesmo jogador em "atual" e "recentes")
  const vistos = new Set<string>();
  return out.filter((j) => {
    const k = j.titulo ?? j.nome;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}
