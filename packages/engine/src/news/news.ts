import type { Noticia, TipoNoticia, WorldState } from '../types';
import { nextId } from '../competition/progress';

const MAX_NOTICIAS = 400;

export function noticia(
  w: WorldState,
  tipo: TipoNoticia,
  titulo: string,
  texto: string,
  extra: { times?: string[]; humanos?: string[]; pauta?: string; jogador?: string } = {},
): Noticia {
  const n: Noticia = { id: nextId(w, 'n'), dia: w.dia, tipo, titulo, texto, ...extra };
  w.noticias.push(n);
  if (w.noticias.length > MAX_NOTICIAS) w.noticias.splice(0, w.noticias.length - MAX_NOTICIAS);
  return n;
}

/** Humanos interessados num time (clube ou seleção). */
export function humanosDoTime(w: WorldState, time: string): string[] {
  const out: string[] = [];
  for (const h of Object.values(w.humans)) {
    const c = w.coaches[h.coach];
    if (!c) continue;
    if (c.clube === time || c.selecao === time) out.push(h.id);
  }
  return out;
}

export function nomeTime(w: WorldState, id: string): string {
  return w.clubs[id]?.curto ?? w.nations[id]?.nome ?? id;
}

export function fmtDinheiro(v: number): string {
  const neg = v < 0;
  const a = Math.abs(v);
  let s: string;
  if (a >= 1e9) s = `R$ ${(a / 1e9).toFixed(2).replace('.', ',')} bi`;
  else if (a >= 1e6) s = `R$ ${(a / 1e6).toFixed(1).replace('.', ',')} mi`;
  else if (a >= 1e3) s = `R$ ${Math.round(a / 1e3)} mil`;
  else s = `R$ ${Math.round(a)}`;
  return neg ? `-${s}` : s;
}

/** Inteiro com separador de milhar (sem depender de Intl — determinístico). */
export function fmtInt(n: number): string {
  const s = String(Math.round(Math.abs(n)));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += '.';
    out += s[i];
  }
  return (n < 0 ? '-' : '') + out;
}
