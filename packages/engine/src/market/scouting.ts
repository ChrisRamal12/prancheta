import type { Club, Player, WorldState } from '../types';
import { N_ATTR } from '../types';
import { rngFor, hashString } from '../core/rng';
import { clamp } from '../core/math';
import { ratingAt } from '../player/attributes';
import { isClubHuman } from '../career/career';

export type Regiao = 'BR' | 'AMS' | 'EUR' | 'OUT';
export const NOMES_REGIAO: Record<Regiao, string> = { BR: 'Brasil', AMS: 'América do Sul', EUR: 'Europa', OUT: 'Resto do mundo' };
const AMS = new Set(['ARG', 'URU', 'PAR', 'CHI', 'COL', 'ECU', 'PER', 'BOL', 'VEN']);
const EUR = new Set(['POR', 'ESP', 'ENG', 'FRA', 'GER', 'ITA', 'NED', 'BEL', 'SUI', 'AUT', 'TUR', 'GRE', 'SCO', 'RUS', 'UKR', 'CRO', 'SRB', 'CZE', 'POL', 'DEN', 'SWE', 'NOR']);

export function regiaoJogador(w: WorldState, p: Player): Regiao {
  const pais = p.clube ? (w.clubs[p.clube]?.pais ?? p.nac) : p.nac;
  if (pais === 'BRA') return 'BR';
  if (AMS.has(pais)) return 'AMS';
  if (EUR.has(pais)) return 'EUR';
  return 'OUT';
}

/** Conhecimento (0-100) que o clube tem do jogador. */
export function conhecimento(w: WorldState, club: Club, p: Player): number {
  if (p.clube === club.id) return 100;
  const k = club.scoutInfo[p.id] ?? 0;
  // jogadores da mesma divisão são parcialmente conhecidos
  const outro = p.clube ? w.clubs[p.clube] : undefined;
  const base = outro && outro.divisao && outro.divisao === club.divisao ? 35 : outro?.pais === 'BRA' ? 15 : 5;
  return Math.max(k, base);
}

export interface Relatorio {
  conhecimento: number;
  /** atributos estimados: [mín, máx] */
  attrs: [number, number][];
  overall: [number, number];
  potencial: [number, number] | null;
  texto: string;
}

export function relatorio(w: WorldState, club: Club, p: Player): Relatorio {
  const k = conhecimento(w, club, p);
  const erro = Math.round((100 - k) / 6);
  const rng = rngFor(hashString(club.id + p.id), 'rel');
  const attrs: [number, number][] = [];
  for (let i = 0; i < N_ATTR; i++) {
    const v = p.a[i];
    const off = rng.int(-erro, erro);
    const c = clamp(Math.round(v + off * 0.5), 1, 99);
    attrs.push([clamp(c - erro, 1, 99), clamp(c + erro, 1, 99)]);
  }
  const o = ratingAt(p.a, p.pos);
  const overall: [number, number] = [Math.round(clamp(o - erro * 0.7, 1, 99)), Math.round(clamp(o + erro * 0.7, 1, 99))];
  let potencial: [number, number] | null = null;
  if (k >= 40) {
    const pe = Math.round((100 - k) / 4) + Math.max(0, 6 - club.est.scout);
    const centro = p.pot + rng.int(-pe, pe) * 0.4;
    potencial = [Math.round(clamp(centro - pe, o, 99)), Math.round(clamp(centro + pe, o, 99))];
  }
  let texto: string;
  if (k < 30) texto = 'Pouca informação. Envie olheiros para a região ou adicione à shortlist.';
  else if (!potencial) texto = 'Relatório parcial: atributos aproximados.';
  else if (potencial[1] - o >= 15) texto = 'Promessa: pode evoluir muito nos próximos anos.';
  else if (potencial[1] - o >= 6) texto = 'Ainda tem margem de evolução.';
  else texto = 'Jogador pronto, próximo do auge.';
  return { conhecimento: k, attrs, overall, potencial, texto };
}

/** Atualização diária do scouting dos clubes humanos. */
export function scoutingDiario(w: WorldState): void {
  const humanos = Object.values(w.clubs).filter((c) => isClubHuman(w, c.id));
  if (!humanos.length) return;
  const todos = Object.values(w.players).filter((p) => !p.aposentado);
  for (const club of humanos) {
    const rng = rngFor(w.seed, 'scout', club.id, w.dia);
    for (const id of club.shortlist) {
      const p = w.players[id];
      if (p) club.scoutInfo[id] = clamp((club.scoutInfo[id] ?? 0) + 2 + club.est.scout * 0.6, 0, 100);
    }
    if (!club.olheiros.length) continue;
    const n = club.est.scout * 2 * club.olheiros.length;
    for (let i = 0; i < n; i++) {
      const p = todos[rng.int(0, todos.length - 1)];
      if (!club.olheiros.includes(regiaoJogador(w, p))) continue;
      club.scoutInfo[p.id] = clamp((club.scoutInfo[p.id] ?? 0) + rng.int(8, 20) + club.est.scout, 0, 100);
    }
  }
}

/** Limpa conhecimento de jogadores aposentados/removidos (fim de temporada). */
export function limparScouting(w: WorldState): void {
  for (const c of Object.values(w.clubs)) {
    if (!Object.keys(c.scoutInfo).length) continue;
    for (const id of Object.keys(c.scoutInfo)) if (!w.players[id] || w.players[id].aposentado) delete c.scoutInfo[id];
  }
}
