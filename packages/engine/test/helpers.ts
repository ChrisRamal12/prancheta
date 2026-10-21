import { Rng } from '../src/core/rng';
import { gerarJogador } from '../src/player/generate';
import { FORMACOES, taticaPadrao } from '../src/match/formations';
import type { MatchInput, MatchPlayer, TeamSheet } from '../src/match/types';
import type { Formacao, Player } from '../src/types';

export function timeSintetico(id: string, ovr: number, seed = id, formacao: Formacao = '4-3-3'): { sheet: TeamSheet; players: Player[] } {
  const rng = new Rng(seed);
  const slots = FORMACOES[formacao];
  const players: Player[] = [];
  slots.forEach((s, i) => players.push(gerarJogador(rng, { id: `${id}_${i}`, nac: 'BRA', pos: s.pos, ovr: ovr + rng.int(-3, 3), idade: 26, dia: 0, clube: id, repClube: 50, agente: 'ag' })));
  const reservas = ['GOL', 'ZAG', 'LD', 'VOL', 'MC', 'MEI', 'PD', 'ATA', 'ATA'] as const;
  reservas.forEach((pos, i) => players.push(gerarJogador(rng, { id: `${id}_r${i}`, nac: 'BRA', pos, ovr: ovr - 4, idade: 24, dia: 0, clube: id, repClube: 50, agente: 'ag' })));
  const jogadores: Record<string, MatchPlayer> = {};
  players.forEach((p, i) => (jogadores[p.id] = { id: p.id, nome: p.apelido, num: i + 1, pos: p.pos, posSec: p.posSec, a: p.a, cond: 100, moral: 70, forma: 50, temp: p.pers.temp, pres: p.pers.pres, gk: p.pos === 'GOL' }));
  const sheet: TeamSheet = {
    id, nome: id, sigla: id.slice(0, 3).toUpperCase(), cores: ['#fff', '#000'], tatica: taticaPadrao(formacao),
    escalacao: { titulares: players.slice(0, 11).map((p) => p.id), reservas: players.slice(11).map((p) => p.id) },
    jogadores, ia: true, entrosamento: 1,
  };
  return { sheet, players };
}

export function inputSintetico(a: TeamSheet, b: TeamSheet, seed: string, eventos = false): MatchInput {
  return { casa: a, fora: b, ctx: { seed, neutro: false, decisivo: false, prorrogacao: false, mando: 0.03, classico: false, maxSubs: 5, eventos } };
}
