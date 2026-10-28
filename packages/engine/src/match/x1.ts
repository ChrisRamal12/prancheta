import type { Formacao, Tatica, WorldState } from '../types';
import type { MatchCommand, MatchInput, TeamSheet, TimedCommand } from './types';
import type { MatchSim } from './engine';
import { elencoProfissional, escalarAuto, formacaoIA, sheetBase } from '../ai/lineup';

/**
 * X1: partida avulsa entre dois técnicos, cada um no seu aparelho.
 * Os dois rodam o mesmo simulador (mesma entrada e semente) em lockstep: a partida é dividida em trechos de
 * X1_TRECHO passos; cada lado manda, ao chegar à fronteira j, os comandos que fez no trecho anterior, e os
 * comandos dos dois entram juntos na fronteira j + 1 (anfitrião primeiro). Assim os dois veem o mesmo jogo.
 */
export const X1_TRECHO = 30;

/** Ficha de um clube do mundo-base para o X1: escalação da IA na formação escolhida, todos disponíveis. */
export function fichaX1(w: WorldState, clube: string, op: { formacao?: Formacao; mentalidade?: Tatica['mentalidade'] } = {}): TeamSheet {
  const c = w.clubs[clube];
  if (!c) throw new Error('Clube inválido.');
  const jogadores = elencoProfissional(w, clube).filter((p) => !p.lesao);
  if (jogadores.length < 14) throw new Error(`${c.curto} não tem jogadores suficientes para o X1.`);
  const formacao = op.formacao ?? formacaoIA(c.tatica.formacao, jogadores);
  const tatica: Tatica = { ...c.tatica, formacao, papeis: [], posicoes: undefined, posicoesSem: undefined, subsAuto: false, ...(op.mentalidade ? { mentalidade: op.mentalidade } : {}) };
  const esc = escalarAuto(jogadores, formacao, 0);
  return sheetBase(clube, c.curto, c.sigla, [c.cores[0], c.cores[1]], tatica, esc, jogadores, false, 1, w.dia);
}

/** Entrada da partida X1: campo neutro, decidida nos pênaltis se empatar. */
export function inputX1(casa: TeamSheet, fora: TeamSheet, seed: string): MatchInput {
  return { casa, fora, ctx: { seed: `x1:${seed}`, neutro: true, decisivo: true, prorrogacao: false, mando: 0, classico: false, maxSubs: 5, eventos: true } };
}

export interface MsgTrecho {
  lado: 0 | 1;
  /** fronteira em que os comandos entram */
  k: number;
  cmds: MatchCommand[];
}

/** Só comandos de técnico (sem as decisões da carreira de jogador), sempre do próprio lado. */
function limpar(cmds: unknown, lado: 0 | 1): MatchCommand[] {
  if (!Array.isArray(cmds)) return [];
  const out: MatchCommand[] = [];
  for (const c of cmds.slice(0, 20) as MatchCommand[]) {
    if (!c || typeof c !== 'object') continue;
    if (c.tipo === 'sub' && typeof c.sai === 'string' && typeof c.entra === 'string') out.push({ tipo: 'sub', time: lado, sai: c.sai, entra: c.entra });
    else if (c.tipo === 'tatica' && c.tatica && typeof c.tatica === 'object') out.push({ tipo: 'tatica', time: lado, tatica: c.tatica });
    else if (c.tipo === 'troca_posicao' && typeof c.a === 'string' && typeof c.b === 'string') out.push({ tipo: 'troca_posicao', time: lado, a: c.a, b: c.b });
  }
  return out;
}

/** Controle do lockstep de um lado (sem rede: quem usa liga `enviar` e `receber` ao transporte). */
export class LockstepX1 {
  private fila: MatchCommand[] = [];
  private msgs = new Map<string, MatchCommand[]>();
  private enviadas: MsgTrecho[] = [];
  /** comandos do meu lado já aplicados no simulador, com o passo (a liga reenvia esses ao servidor para o resultado oficial) */
  private aplicados: TimedCommand[] = [];
  /** próxima fronteira cujos comandos ainda não entraram */
  fronteira = 1;
  /** adversário saiu: as fronteiras dele passam vazias (o time dele segue no automático) */
  solo = false;

  constructor(
    private sim: MatchSim,
    readonly lado: 0 | 1,
    private enviar: (m: MsgTrecho) => void,
  ) {
    this.publicar({ lado, k: 1, cmds: [] });
  }

  private publicar(m: MsgTrecho): void {
    this.msgs.set(`${m.lado}:${m.k}`, m.cmds);
    this.enviadas.push(m);
    if (this.enviadas.length > 4) this.enviadas.shift();
    this.enviar(m);
  }

  /** Último passo que o simulador pode jogar antes de esperar a próxima fronteira. */
  limite(): number {
    return this.fronteira * X1_TRECHO;
  }

  /** Comandos do meu lado que entraram no jogo (para registrar na liga). */
  meusComandos(): TimedCommand[] {
    return this.aplicados.map((c) => ({ passo: c.passo, cmd: c.cmd }));
  }

  /** Comando do técnico deste aparelho: entra na fronteira depois da próxima, nos dois aparelhos. */
  comando(cmd: MatchCommand): void {
    this.fila.push({ ...cmd, time: this.lado } as MatchCommand);
  }

  receber(m: MsgTrecho): void {
    if (!m || (m.lado !== 0 && m.lado !== 1) || m.lado === this.lado || !Number.isInteger(m.k) || m.k < 1) return;
    const chave = `${m.lado}:${m.k}`;
    if (!this.msgs.has(chave)) this.msgs.set(chave, limpar(m.cmds, m.lado));
  }

  /** Esperando o adversário na fronteira atual? */
  get esperando(): boolean {
    return !this.sim.terminado && this.sim.passo >= this.limite() && !this.pronta(this.fronteira);
  }

  private pronta(k: number): boolean {
    return this.msgs.has(`${this.lado}:${k}`) && (this.solo || this.msgs.has(`${1 - this.lado}:${k}`));
  }

  /**
   * Chamado quando o simulador chegou ao limite: manda os comandos do trecho que terminou e, se os do
   * adversário para esta fronteira já chegaram, aplica os dois e libera o próximo trecho. Retorna se liberou.
   */
  avancar(): boolean {
    if (this.sim.passo < this.limite()) return true;
    const k = this.fronteira;
    if (!this.msgs.has(`${this.lado}:${k + 1}`)) {
      this.publicar({ lado: this.lado, k: k + 1, cmds: this.fila });
      this.fila = [];
    }
    if (!this.pronta(k)) return false;
    for (const l of [0, 1] as const)
      for (const cmd of this.msgs.get(`${l}:${k}`) ?? []) {
        const tc = this.sim.comando(cmd);
        if (l === this.lado) this.aplicados.push({ passo: tc.passo, cmd: tc.cmd });
      }
    this.msgs.delete(`0:${k - 1}`);
    this.msgs.delete(`1:${k - 1}`);
    this.fronteira++;
    return true;
  }

  /**
   * Mensagens para reenviar enquanto espera (o transporte pode perder alguma). Na fronteira F, o adversário
   * pode estar até duas atrás (ele já mandou F-1, então chegou à F-2) e precisar de qualquer uma de F-2 a F+1.
   * Quem termina a partida primeiro continua reenviando até o adversário avisar que também terminou.
   */
  reenvio(): MsgTrecho[] {
    return this.enviadas.slice(-4);
  }
}
