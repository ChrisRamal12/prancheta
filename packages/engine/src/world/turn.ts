import type { WorldState } from '../types';
import { timesDosAtletas } from '../career/atleta-base';
import type { TimedCommand } from '../match/types';
import { aplicarComando, COMANDOS_PRE, type ComandoEnviado, type ResultadoComando } from './commands';
import { fimDoDia, inicioDoDia, partidasDoDia, resolverConflitos } from './day';

/** Marcos que interrompem o avanço (decisões humanas). */
const MARCOS_PARADA = ['janela_abre', 'janela_fecha', 'convocacao:', 'fim_temporada'];

export function timesHumanos(w: WorldState): Set<string> {
  const s = new Set<string>();
  for (const h of Object.values(w.humans)) {
    if (!h.ativo) continue;
    const c = w.coaches[h.coach];
    if (c?.clube) s.add(c.clube);
    if (c?.selecao) s.add(c.selecao);
  }
  // carreira de jogador: os jogos do clube (e da seleção que convocou) do atleta também param o avanço
  for (const t of timesDosAtletas(w)) s.add(t);
  return s;
}

/** O dia é uma parada (algum humano joga, ou há marco de decisão)? */
export function isParada(w: WorldState, dia: number): boolean {
  const humanos = timesHumanos(w);
  if (humanos.size) {
    for (const id of w.agenda['d' + dia] ?? []) {
      const f = w.fixtures[id];
      if (!f || f.res) continue;
      if (w.comps[f.comp]?.base) continue;
      if (humanos.has(f.casa) || humanos.has(f.fora)) return true;
    }
  }
  const marcos = w.marcos['d' + dia] ?? [];
  if (humanos.size && marcos.some((m) => MARCOS_PARADA.some((p) => m.startsWith(p)))) return true;
  // virada de ano também para
  return false;
}

export interface ResultadoTurno {
  diaInicial: number;
  diaFinal: number;
  resultados: { seq: number; humano: string; tipo: string; ok: boolean; msg: string }[];
}

/**
 * Processa um turno: do dia atual (parada) até a próxima parada.
 * Comandos "pré" (tática/escalação/convocação) valem antes das partidas do dia;
 * os demais, depois. Após `iniciar_partida`, comandos pré do mesmo humano viram "pós".
 */
export function processarTurno(w: WorldState, comandos: ComandoEnviado[], opts: { maxDias?: number } = {}): ResultadoTurno {
  const ord = [...comandos].sort((a, b) => a.seq - b.seq);
  const diaInicial = w.dia;
  const resultados: ResultadoTurno['resultados'] = [];
  const registrar = (c: ComandoEnviado, r: ResultadoComando) => resultados.push({ seq: c.seq, humano: c.humano, tipo: c.cmd.tipo, ok: r.ok, msg: r.msg });

  // comandos de partida por fixture (só do humano que controla o time)
  const porPartida: Record<string, TimedCommand[]> = {};
  const travados = new Set<string>();
  const pre: ComandoEnviado[] = [];
  const pos: ComandoEnviado[] = [];
  for (const c of ord) {
    if (c.cmd.tipo === 'partida') {
      const f = w.fixtures[c.cmd.fixture];
      if (!f || f.dia !== w.dia || f.res) continue;
      const h = w.humans[c.humano];
      const coach = h ? w.coaches[h.coach] : undefined;
      const time = c.cmd.cmd.time === 0 ? f.casa : f.fora;
      // atleta humano: só as próprias decisões de lance, pelo time em que joga
      const atl = h?.atleta ? w.players[h.atleta.jogador] : undefined;
      if (atl) {
        if (c.cmd.cmd.tipo !== 'decisao' || (atl.clube !== time && atl.convocado !== time)) continue;
      } else if (!coach || (coach.clube !== time && coach.selecao !== time)) continue;
      (porPartida[f.id] ??= []).push({ passo: c.cmd.passo, cmd: c.cmd.cmd });
      continue;
    }
    if (c.cmd.tipo === 'iniciar_partida') {
      travados.add(c.humano);
      continue;
    }
    if (COMANDOS_PRE.has(c.cmd.tipo) && !travados.has(c.humano)) pre.push(c);
    else pos.push(c);
  }
  // a mesma ordem do jogo ao vivo entre dois técnicos (X1 e liga): por passo e, no mesmo passo, o mandante primeiro
  for (const lista of Object.values(porPartida)) lista.sort((a, b) => a.passo - b.passo || ((a.cmd as { time?: number }).time ?? 0) - ((b.cmd as { time?: number }).time ?? 0));
  for (const c of pre) registrar(c, aplicarComando(w, c));
  inicioDoDia(w);
  partidasDoDia(w, porPartida);
  for (const c of pos) registrar(c, aplicarComando(w, c));
  fimDoDia(w);
  // solo pode limitar o avanço (ex.: 1 dia depois da partida); a liga usa sempre o padrão do mundo
  const max = Math.max(1, Math.min(opts.maxDias ?? w.settings.maxDiasTurno, w.settings.maxDiasTurno));
  while (w.dia - diaInicial < max && !isParada(w, w.dia)) {
    inicioDoDia(w);
    partidasDoDia(w);
    fimDoDia(w);
  }
  // prepara o dia de parada: resolve conflitos para que a agenda mostrada seja a definitiva
  resolverConflitos(w, w.dia);
  w.turno++;
  // o hash do mundo (conferência entre clientes da liga) é pedido à parte: calcular a cada turno custava ~20% do avanço
  return { diaInicial, diaFinal: w.dia, resultados };
}

/** Avança N dias sem humanos (simulação de IA). */
export function simularDias(w: WorldState, dias: number): void {
  for (let i = 0; i < dias; i++) {
    inicioDoDia(w);
    partidasDoDia(w);
    fimDoDia(w);
  }
}
