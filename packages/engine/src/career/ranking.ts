import type { Coach, Fixture, WorldState } from '../types';
import type { Day } from '../core/date';
import { pontosTitulo } from '../world/hooks';

/**
 * Ranking público de técnicos: cada jogo do clube do técnico humano vale pontos.
 * Leitura pura do estado (não muda nada): o cliente manda os lançamentos novos ao servidor,
 * que soma por semana, temporada e carreira.
 *
 * Por jogo: vitória 3, empate 1; zebra (adversário de reputação maior) dá bônus; vitória por 3+ gols +1;
 * vitória em torneio continental +1. Título: pontos do título ÷ 5 (Série A 12, Libertadores 14, estadual 2).
 */
export interface LancamentoRanking {
  /** id estável: o servidor ignora repetidos */
  id: string;
  /** temporada do mundo */
  ano: number;
  dia: Day;
  comp: string;
  /** adversário (jogo) ou vazio (título) */
  adv: string;
  gp: number;
  gc: number;
  /** V, E, D ou T (título) */
  r: 'V' | 'E' | 'D' | 'T';
  pts: number;
}

const CONTINENTAIS = new Set(['LIB', 'SUL', 'RECOPA']);

function resultado(f: Fixture, casa: boolean): { gp: number; gc: number; r: 'V' | 'E' | 'D' } | null {
  if (!f.res) return null;
  const gp = casa ? f.res.gc : f.res.gf;
  const gc = casa ? f.res.gf : f.res.gc;
  if (gp === gc && f.res.pc !== undefined) {
    const [pe, pd] = casa ? [f.res.pc, f.res.pf ?? 0] : [f.res.pf ?? 0, f.res.pc];
    return { gp, gc, r: pe > pd ? 'V' : 'D' };
  }
  return { gp, gc, r: gp > gc ? 'V' : gp < gc ? 'D' : 'E' };
}

/** Pontos de um jogo já disputado do clube `clube` (null se não vale: sem resultado, base ou seleções). */
export function pontosDoJogo(w: WorldState, f: Fixture, clube: string): LancamentoRanking | null {
  const comp = w.comps[f.comp];
  if (!comp || comp.base || comp.selecoes) return null;
  const casa = f.casa === clube;
  if (!casa && f.fora !== clube) return null;
  const res = resultado(f, casa);
  if (!res) return null;
  const advId = casa ? f.fora : f.casa;
  const eu = w.clubs[clube];
  const adv = w.clubs[advId];
  const dRep = adv && eu ? adv.rep - eu.rep : 0;
  let pts = res.r === 'V' ? 3 : res.r === 'E' ? 1 : 0;
  if (res.r === 'V') {
    if (dRep > 0) pts += Math.min(3, Math.round(dRep / 8));
    if (res.gp - res.gc >= 3) pts += 1;
    if (CONTINENTAIS.has(comp.tipo)) pts += 1;
  } else if (res.r === 'E' && dRep > 0) pts += Math.min(2, Math.round(dRep / 12));
  return { id: f.id, ano: comp.ano, dia: f.dia, comp: comp.curto, adv: adv?.curto ?? advId, gp: res.gp, gc: res.gc, r: res.r, pts };
}

/**
 * Lançamentos do técnico: jogos de clube disputados sob o comando dele (todas as passagens
 * cujos jogos ainda estão no mundo) e títulos de competições em que ele dirigiu o campeão.
 */
export function lancamentosRanking(w: WorldState, coach: Coach): LancamentoRanking[] {
  const out: LancamentoRanking[] = [];
  const passagens = coach.hist.filter((s) => s.tipo === 'clube');
  if (!passagens.length) return out;
  const dirigiu = (time: string, dia: Day) => passagens.some((s) => s.time === time && dia >= s.inicio && (s.fim === undefined || dia <= s.fim));
  const compsDirigidas = new Map<string, string>();
  for (const f of Object.values(w.fixtures)) {
    if (!f.res) continue;
    for (const time of [f.casa, f.fora]) {
      if (!dirigiu(time, f.dia)) continue;
      const l = pontosDoJogo(w, f, time);
      if (l) {
        out.push(l);
        compsDirigidas.set(f.comp, time);
      }
    }
  }
  for (const [cid, time] of compsDirigidas) {
    const comp = w.comps[cid];
    if (!comp?.encerrada || comp.campeao !== time) continue;
    const ultimo = out.filter((l) => l.comp === comp.curto && l.ano === comp.ano).reduce((m, l) => Math.max(m, l.dia), 0);
    out.push({ id: `t:${comp.id}`, ano: comp.ano, dia: ultimo, comp: comp.curto, adv: '', gp: 0, gc: 0, r: 'T', pts: Math.round(pontosTitulo(comp.tipo) / 5) });
  }
  return out.sort((a, b) => a.dia - b.dia);
}
