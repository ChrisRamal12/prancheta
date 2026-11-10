import type { CartaDraft, Comando, ComandoEnviado, Formacao, MatchInput, ModoDraft, ModoLeilao, ResultadoTurno, Tatica, TeamSheet, WorldState } from '@prancheta/engine';
import type { NomeView, ViewData } from './views';

type Pendente = { resolve: (v: any) => void; reject: (e: Error) => void };

/** Ponte RPC com o Web Worker do motor. */
class MotorClient {
  private worker: Worker;
  private seq = 1;
  private pend = new Map<number, Pendente>();

  constructor() {
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; data?: unknown; erro?: string }>) => {
      const p = this.pend.get(ev.data.id);
      if (!p) return;
      this.pend.delete(ev.data.id);
      if (ev.data.ok) p.resolve(ev.data.data);
      else p.reject(new Error(ev.data.erro));
    };
  }

  call<T = unknown>(tipo: string, args?: unknown): Promise<T> {
    const id = this.seq++;
    return new Promise<T>((resolve, reject) => {
      this.pend.set(id, { resolve, reject });
      this.worker.postMessage({ id, tipo, args });
    });
  }

  view<N extends NomeView>(nome: N, args?: unknown): Promise<ViewData<N>> {
    return this.call('view', { nome, args });
  }

  novo(a: { seed: number; humano: string; nome: string; clube?: string; selecao?: string; modo?: 'acumula' | 'exclusivo' }) {
    return this.call<{ ok: boolean }>('novo', a);
  }

  /** Liga: com a semente da liga. Solo: sem semente, aproveita o mundo adiantado por `preaquecer`. */
  criarBase(a: { seed?: number; modo?: 'acumula' | 'exclusivo' }) {
    return this.call<{ hash: string; dia: number; turno: number }>('criarBase', a);
  }

  /** X1: garante um mundo para ler os elencos (não mexe numa carreira aberta). */
  prepararX1() {
    return this.call<{ ok: boolean }>('prepararX1');
  }

  /** X1: ficha do clube (escalação da IA na formação escolhida). */
  fichaX1(a: { clube: string; formacao?: Formacao; mentalidade?: Tatica['mentalidade'] }) {
    return this.call<TeamSheet>('fichaX1', a);
  }

  /** X1 draft: banco de cartas do modo. */
  poolDraft(modo: ModoDraft) {
    return this.call<CartaDraft[]>('poolDraft', { modo });
  }

  poolLeilao(modo: ModoLeilao) {
    return this.call<CartaDraft[]>('poolLeilao', { modo });
  }

  /** Baixa os dados e monta um mundo de 2026 em segundo plano (para o "Novo jogo solo" abrir rápido). */
  preaquecer() {
    return this.call<{ ok: boolean }>('preaquecer');
  }

  carregar(estado: WorldState, humano: string, log?: ComandoEnviado[]) {
    return this.call<{ ok: boolean; dia: number; turno: number }>('carregar', { estado, humano, log });
  }

  definirHumano(humano: string) {
    return this.call('definirHumano', { humano });
  }

  /** Estado já serializado e comprimido no worker (save solo com comLog; cache/snapshot da liga sem). */
  exportarComprimido(comLog: boolean) {
    return this.call<{ blob: Blob; dia: number } | null>('exportarComprimido', { comLog });
  }

  carregarComprimido(blob: Blob, humano: string, comLog: boolean) {
    return this.call<{ ok: boolean; dia: number; turno: number }>('carregarComprimido', { blob, humano, comLog });
  }

  exportar() {
    return this.call<{ estado: WorldState; log: ComandoEnviado[] }>('exportar');
  }

  comando(cmd: Comando, admin = false) {
    return this.call<{ ok: boolean; msg: string; seq: number }>('comando', { cmd, admin });
  }

  comandosPartida(fixture: string, cmds: { passo: number; cmd: unknown }[]) {
    return this.call('comandosPartida', { fixture, cmds });
  }

  definirLog(log: ComandoEnviado[]) {
    return this.call('definirLog', { log });
  }

  estadoBase() {
    return this.call<{ dia: number; turno: number; ano: number }>('estadoBase');
  }

  logAtual() {
    return this.call<ComandoEnviado[]>('logAtual');
  }

  /** Solo: avança até o próximo compromisso (ou no máximo `maxDias` dias, ex.: 1 = só o dia seguinte). */
  avancar(maxDias?: number) {
    return this.call<ResultadoTurno>('avancar', { maxDias });
  }

  processarTurnoOficial(comandos: ComandoEnviado[]) {
    return this.call<ResultadoTurno>('processarTurnoOficial', { comandos });
  }

  aplicarNaBase(comandos: ComandoEnviado[]) {
    return this.call<{ ok: boolean; msg: string }[]>('aplicarNaBase', { comandos });
  }

  hash() {
    return this.call<string | null>('hash');
  }

  partidaInput(fixture: string) {
    return this.call<MatchInput>('partidaInput', { fixture });
  }
}

export const motor = new MotorClient();
