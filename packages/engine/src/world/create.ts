import type { Club, Coach, EstadualDef, LigaDef, Nation, Participantes, Player, WorldSettings, WorldState } from '../types';
import { seedState } from '../core/rng';
import { startSeason } from '../season/season';
import { prepararClubes, recalcularElencos, resolverConflitos } from './day';
import { assumirTime, novoTreinador } from '../career/career';
import { calcValor } from '../player/attributes';
import { recalcularPosicoesRanking } from '../nations/nations';
import './day';

export const VERSAO_MUNDO = 1;

export interface WorldInput {
  seed: number;
  coletadoEm: string;
  versaoDados: string;
  clubs: Club[];
  players: Player[];
  nations: Nation[];
  coaches?: Coach[];
  agentes: { id: string; nome: string; ganancia: number }[];
  estaduais: EstadualDef[];
  ligas?: LigaDef[];
  participantes: Participantes;
  copa2026?: string[][];
  settings?: Partial<WorldSettings>;
}

export function createWorld(input: WorldInput): WorldState {
  const w: WorldState = {
    versao: VERSAO_MUNDO,
    seed: input.seed,
    dia: 0,
    ano: 2026,
    turno: 0,
    rng: seedState(input.seed),
    settings: { modo: 'acumula', maxDiasTurno: 7, dificuldade: 2, demissoes: true, ...input.settings },
    clubs: {},
    players: {},
    nations: {},
    coaches: {},
    humans: {},
    comps: {},
    fixtures: {},
    agenda: {},
    ofertas: {},
    transferencias: [],
    noticias: [],
    entrevistas: [],
    empregos: [],
    historico: { temporadas: [], artilheirosTodos: {}, hallDaFama: [], transferenciasRecorde: [], classificadosCopa: {}, titulos: {} },
    janelaAberta: false,
    seq: {},
    fonte: { coletadoEm: input.coletadoEm, versaoDados: input.versaoDados },
    marcos: {},
    agentes: {},
    participantes: input.participantes,
    estaduais: input.estaduais,
    ligas: input.ligas ?? [],
    copa2026: input.copa2026,
  };
  for (const a of input.agentes) w.agentes[a.id] = a;
  for (const c of input.clubs) w.clubs[c.id] = c;
  for (const n of input.nations) w.nations[n.id] = n;
  for (const p of input.players) {
    w.players[p.id] = p;
    p.valor = calcValor(p, 0);
  }
  for (const c of input.coaches ?? []) w.coaches[c.id] = c;
  // treinadores da IA para quem não tem
  for (const c of Object.values(w.clubs)) {
    if (!c.tecnico || !w.coaches[c.tecnico]) {
      c.tecnico = '';
      assumirTime(w, novoTreinador(w, c.rep, c.pais === 'BRA' ? 'BRA' : c.pais), 'clube', c.id);
    }
  }
  for (const n of Object.values(w.nations)) {
    if (!n.tecnico || !w.coaches[n.tecnico]) {
      n.tecnico = '';
      assumirTime(w, novoTreinador(w, n.rep, n.id), 'selecao', n.id);
    }
  }
  recalcularElencos(w);
  recalcularPosicoesRanking(w);
  startSeason(w, 2026);
  prepararClubes(w);
  resolverConflitos(w, 0);
  return w;
}
