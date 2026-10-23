import type { CarreiraAtleta, Human, Player, WorldState } from '../types';
import { fatorVida } from './atleta-vida';
import { clamp } from '../core/math';

/**
 * Consultas da carreira de jogador (beta) sem dependências do resto do motor:
 * mercado, escalação e evolução usam estas funções sem criar ciclos de import.
 */

/** Humano que controla o atleta (carreira ativa), se houver. */
export function humanoDoAtleta(w: WorldState, pid: string): string | undefined {
  for (const h of Object.values(w.humans)) if (h.ativo && h.atleta && !h.atleta.aposentado && h.atleta.jogador === pid) return h.id;
  return undefined;
}

/** O jogador é (ou foi) o atleta de alguma carreira humana? */
export function ehAtletaHumano(w: WorldState, pid: string): boolean {
  for (const h of Object.values(w.humans)) if (h.atleta?.jogador === pid) return true;
  return false;
}

export function atletasAtivos(w: WorldState): { h: Human; at: CarreiraAtleta; p: Player }[] {
  const out: { h: Human; at: CarreiraAtleta; p: Player }[] = [];
  for (const h of Object.values(w.humans)) {
    const at = h.atleta;
    if (!h.ativo || !at || at.aposentado) continue;
    const p = w.players[at.jogador];
    if (p && !p.aposentado) out.push({ h, at, p });
  }
  return out;
}

/** Times (clube atual e seleção que o convocou) dos atletas humanos. */
export function timesDosAtletas(w: WorldState): Set<string> {
  const s = new Set<string>();
  for (const { p } of atletasAtivos(w)) {
    if (p.clube) s.add(p.clube);
    if (p.convocado) s.add(p.convocado);
  }
  return s;
}

/** Humanos-atletas que jogam por um time (para notícias do clube ou da seleção). */
export function atletasDoTime(w: WorldState, time: string): string[] {
  const out: string[] = [];
  for (const { h, p } of atletasAtivos(w)) if (p.clube === time || p.convocado === time) out.push(h.id);
  return out;
}

/**
 * Multiplicador da evolução mensal do atleta: intensidade do treino e as notas dos últimos 30 dias
 * (quem joga bem cresce mais rápido; quem treina leve cresce menos).
 */
export function fatorEvolucaoAtleta(w: WorldState, pid: string): number {
  const hid = humanoDoAtleta(w, pid);
  const at = hid ? w.humans[hid].atleta : undefined;
  if (!at) return 1;
  // base 0,62: o atleta tem um potencial alto e sem isso chegava ao auge em 2 temporadas
  const int = 0.62 * (at.intensidade === 3 ? 1.15 : at.intensidade === 1 ? 0.88 : 1);
  const recentes = at.jogos.filter((j) => j.nota !== undefined && w.dia - j.dia <= 31);
  const vida = fatorVida(at);
  if (!recentes.length) return int * 0.9 * vida;
  const media = recentes.reduce((a, j) => a + (j.nota ?? 0), 0) / recentes.length;
  const minutos = recentes.reduce((a, j) => a + j.min, 0);
  return int * vida * clamp(1 + (media - 6.6) * 0.3, 0.8, 1.3) * clamp(0.9 + minutos / 1800, 0.9, 1.15);
}
