import { getJSON } from './http';

export type Lang = 'en' | 'pt';

interface ParseResp {
  parse?: { title: string; wikitext: string };
  error?: { code: string };
}

/** Wikitext de um artigo (segue redirecionamentos). */
export async function wikitext(lang: Lang, title: string): Promise<{ title: string; text: string } | null> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(title)}&prop=wikitext&format=json&formatversion=2&redirects=1`;
  const r = await getJSON<ParseResp>(url);
  if (!r.parse) return null;
  return { title: r.parse.title, text: r.parse.wikitext };
}

/** Conteúdo de uma seção cujo título casa com o regex (até o próximo título de nível igual ou superior). */
export function secao(text: string, re: RegExp): string | null {
  const lines = text.split('\n');
  let start = -1;
  let nivel = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if (!m) continue;
    if (start < 0) {
      if (re.test(m[2])) {
        start = i + 1;
        nivel = m[1].length;
      }
    } else if (m[1].length <= nivel) {
      return lines.slice(start, i).join('\n');
    }
  }
  return start >= 0 ? lines.slice(start).join('\n') : null;
}

export function todasSecoes(text: string, re: RegExp): string[] {
  const out: string[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if (!m || !re.test(m[2])) continue;
    const nivel = m[1].length;
    let j = i + 1;
    for (; j < lines.length; j++) {
      const n = lines[j].match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
      if (n && n[1].length <= nivel) break;
    }
    out.push(lines.slice(i + 1, j).join('\n'));
  }
  return out;
}

const IGNORAR = /^(File|Image|Arquivo|Imagem|Category|Categoria|Template|Predefinição|wikt|w|Help|Ajuda|Wikipedia|Wikipédia|:)/i;

/** Wikilinks [[alvo|rótulo]] presentes no texto. */
export function links(text: string): { alvo: string; rotulo: string }[] {
  const out: { alvo: string; rotulo: string }[] = [];
  const re = /\[\[([^[\]|#]+)(?:#[^[\]|]*)?(?:\|([^[\]]*))?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const alvo = m[1].trim();
    if (!alvo || IGNORAR.test(alvo)) continue;
    out.push({ alvo: alvo.charAt(0).toUpperCase() + alvo.slice(1), rotulo: (m[2] ?? m[1]).trim() });
  }
  return out;
}

/** Extrai chamadas de predefinições (templates) com parâmetros nomeados. */
export function templates(text: string, nomes: RegExp): { nome: string; params: Record<string, string> }[] {
  const out: { nome: string; params: Record<string, string> }[] = [];
  let i = 0;
  while (i < text.length) {
    const ini = text.indexOf('{{', i);
    if (ini < 0) break;
    // encontra o fim respeitando aninhamento
    let depth = 0;
    let j = ini;
    for (; j < text.length - 1; j++) {
      if (text[j] === '{' && text[j + 1] === '{') {
        depth++;
        j++;
      } else if (text[j] === '}' && text[j + 1] === '}') {
        depth--;
        j++;
        if (depth === 0) break;
      }
    }
    const corpo = text.slice(ini + 2, j - 1);
    const partes = splitTopLevel(corpo);
    const nome = (partes[0] ?? '').trim();
    if (nomes.test(nome)) {
      const params: Record<string, string> = {};
      let pos = 1;
      for (const p of partes.slice(1)) {
        const eq = p.indexOf('=');
        const temChave = eq > 0 && !/[[{]/.test(p.slice(0, eq));
        if (temChave) params[p.slice(0, eq).trim().toLowerCase()] = p.slice(eq + 1).trim();
        else params[String(pos++)] = p.trim();
      }
      out.push({ nome, params });
      i = ini + 2;
    } else {
      i = ini + 2;
    }
  }
  return out;
}

function splitTopLevel(s: string): string[] {
  const out: string[] = [];
  let depthB = 0;
  let depthL = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const n = s[i + 1];
    if (c === '{' && n === '{') {
      depthB++;
      cur += '{{';
      i++;
      continue;
    }
    if (c === '}' && n === '}') {
      depthB--;
      cur += '}}';
      i++;
      continue;
    }
    if (c === '[' && n === '[') {
      depthL++;
      cur += '[[';
      i++;
      continue;
    }
    if (c === ']' && n === ']') {
      depthL--;
      cur += ']]';
      i++;
      continue;
    }
    if (c === '|' && depthB === 0 && depthL === 0) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

/** Remove marcação wiki de um texto curto (rótulos de nomes). */
export function limpar(s: string): string {
  return s
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[\s\S]*?<\/ref>/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^[\]|]*\|)?([^[\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

/** Primeiro link de um parâmetro (ex.: name=[[Alvo|Rótulo]]). */
export function primeiroLink(s: string): { alvo: string; rotulo: string } | null {
  const l = links(s);
  return l[0] ?? null;
}
