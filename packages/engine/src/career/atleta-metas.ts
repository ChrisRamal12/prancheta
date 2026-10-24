import type { CarreiraAtleta, Human, Player, WorldState } from '../types';
import { clamp } from '../core/math';
import { ratingAt, roundSalario } from '../player/attributes';
import { elencoProfissional } from '../ai/lineup';
import { noticia, fmtDinheiro } from '../news/news';

/**
 * Metas da temporada da carreira de jogador: o técnico passa 3 objetivos no começo do ano
 * (jogos, gols/assistências ou jogos sem sofrer gol, nota média) e cada um cumprido vale
 * confiança do técnico, moral e um bônus do clube.
 */

export type TipoMeta = 'jogos' | 'gols' | 'assist' | 'sg' | 'nota';
export interface MetaAtleta {
  tipo: TipoMeta;
  alvo: number;
  premio: number;
  cumprida?: boolean;
}

export const NOMES_META: Record<TipoMeta, (alvo: number) => string> = {
  jogos: (n) => `Jogar ${n} partidas`,
  gols: (n) => `Marcar ${n} gols`,
  assist: (n) => `Dar ${n} assistências`,
  sg: (n) => `${n} jogos sem sofrer gol`,
  nota: (n) => `Nota média ${n.toFixed(1)} (10+ jogos)`,
};

/** Números da temporada pelo clube (sem seleção). */
export function numerosTemporada(w: WorldState, p: Player): { j: number; g: number; a: number; sg: number; media: number } {
  let j = 0;
  let g = 0;
  let a = 0;
  let sg = 0;
  let nota = 0;
  for (const [cid, st] of Object.entries(p.temp)) {
    if (w.comps[cid]?.selecoes) continue;
    j += st.j;
    g += st.g;
    a += st.a;
    sg += st.sg ?? 0;
    nota += st.nota;
  }
  return { j, g, a, sg, media: j ? nota / j : 0 };
}

export function progressoMeta(w: WorldState, p: Player, m: MetaAtleta): number {
  const n = numerosTemporada(w, p);
  if (m.tipo === 'nota') return n.j >= 10 ? Math.round(n.media * 100) / 100 : 0;
  return n[m.tipo === 'jogos' ? 'j' : m.tipo === 'gols' ? 'g' : m.tipo === 'assist' ? 'a' : 'sg'];
}

/** Metas do ano conforme posição e espaço no elenco (quem briga por vaga tem metas menores). */
function gerarMetas(w: WorldState, p: Player): MetaAtleta[] {
  const ovr = ratingAt(p.a, p.pos);
  const top = elencoProfissional(w, p.clube!)
    .filter((x) => x.id !== p.id)
    .map((x) => ratingAt(x.a, x.pos))
    .sort((a, b) => b - a)
    .slice(0, 14);
  const nivel = top.length ? top.reduce((a, b) => a + b, 0) / top.length : 50;
  const espaco = clamp((ovr - nivel + 8) / 12, 0.35, 1.2);
  const bonus = roundSalario(Math.max(2_000, p.contrato.salario * 1.5));
  const metas: MetaAtleta[] = [{ tipo: 'jogos', alvo: Math.max(6, Math.round(28 * espaco)), premio: bonus }];
  if (p.pos === 'GOL') metas.push({ tipo: 'sg', alvo: Math.max(3, Math.round(10 * espaco)), premio: bonus });
  else if (p.pos === 'ATA') metas.push({ tipo: 'gols', alvo: Math.max(3, Math.round(14 * espaco)), premio: bonus * 2 });
  else if (p.pos === 'PD' || p.pos === 'PE') metas.push({ tipo: 'gols', alvo: Math.max(2, Math.round(8 * espaco)), premio: bonus * 2 });
  else if (p.pos === 'MEI' || p.pos === 'MC') metas.push({ tipo: 'assist', alvo: Math.max(2, Math.round(7 * espaco)), premio: bonus * 2 });
  else metas.push({ tipo: 'sg', alvo: Math.max(3, Math.round(9 * espaco)), premio: bonus });
  metas.push({ tipo: 'nota', alvo: espaco >= 0.9 ? 6.9 : 6.7, premio: bonus });
  return metas;
}

/** Diário: metas novas a cada temporada, conferência das cumpridas e registro mensal do overall. */
export function diarioMetas(w: WorldState, h: Human, at: CarreiraAtleta, p: Player): void {
  if (!at.historicoOvr?.length) at.historicoOvr = [{ dia: at.inicio, ovr: at.ovrInicial }];
  const ultimo = at.historicoOvr[at.historicoOvr.length - 1];
  if (w.dia - ultimo.dia >= 30) {
    at.historicoOvr.push({ dia: w.dia, ovr: Math.round(ratingAt(p.a, p.pos) * 10) / 10 });
    if (at.historicoOvr.length > 120) at.historicoOvr.splice(1, 1);
  }
  if (!p.clube) return;
  if (!at.metas || at.metas.ano !== w.ano) {
    at.metas = { ano: w.ano, lista: gerarMetas(w, p) };
    noticia(w, 'carreira', `Metas para ${w.ano}`, `O técnico do ${w.clubs[p.clube]?.curto ?? 'clube'} conversou com você: ${at.metas.lista.map((m) => NOMES_META[m.tipo](m.alvo).toLowerCase()).join('; ')}. Cada meta cumprida vale bônus e confiança.`, { humanos: [h.id] });
    return;
  }
  for (const m of at.metas.lista) {
    if (m.cumprida || progressoMeta(w, p, m) < m.alvo) continue;
    m.cumprida = true;
    p.confTec = clamp((p.confTec ?? 50) + 6, 5, 95);
    p.moral = clamp(p.moral + 5, 5, 100);
    at.saldo = (at.saldo ?? 0) + m.premio;
    at.extrasMes = (at.extrasMes ?? 0) + m.premio;
    noticia(w, 'carreira', 'Meta cumprida!', `${NOMES_META[m.tipo](m.alvo)}: feito! O clube pagou ${fmtDinheiro(m.premio)} de bônus e o técnico confia mais em você.`, { humanos: [h.id] });
  }
}
