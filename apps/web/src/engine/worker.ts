/// <reference lib="webworker" />
import {
  aplicarComando,
  createWorld,
  hashValue,
  montarInput,
  processarTurno,
  type ComandoEnviado,
  type Comando,
  type WorldState,
} from '@prancheta/engine';
import { construirMundo, type Overrides } from '@prancheta/data';
import { carregarOverridesRepo, carregarSeeds, juntarOverrides } from './seeds';
import { VIEWS, type NomeView } from './views';

/**
 * Estado do worker:
 * - base: estado canônico no início do turno (igual em todos os clientes)
 * - preview: base + comandos do próprio humano (feedback imediato na interface)
 * - log: comandos do humano neste turno
 */
let base: WorldState | null = null;
let preview: WorldState | null = null;
let log: ComandoEnviado[] = [];
let humano = 'solo';
let seq = 1;

function clonar(w: WorldState): WorldState {
  return structuredClone(w);
}

function reiniciarPreview(): void {
  if (!base) return;
  preview = clonar(base);
  for (const c of log) aplicarComando(preview, c);
}

type Msg = { id: number; tipo: string; args?: any };

const handlers: Record<string, (args: any) => unknown | Promise<unknown>> = {
  async novo(a: { seed: number; humano: string; nome: string; clube?: string; selecao?: string; modo?: 'acumula' | 'exclusivo'; overrides?: Overrides }) {
    const seeds = await carregarSeeds();
    const input = construirMundo(seeds, { seed: a.seed, overrides: juntarOverrides(await carregarOverridesRepo(), a.overrides) });
    input.settings = { modo: a.modo ?? 'acumula' };
    base = createWorld(input);
    humano = a.humano;
    log = [];
    seq = 1;
    if (a.clube || a.selecao) {
      const r = aplicarComando(base, { seq: 0, humano, cmd: { tipo: 'assumir', nome: a.nome, clube: a.clube, selecao: a.selecao } });
      if (!r.ok) throw new Error(r.msg);
    }
    reiniciarPreview();
    return { ok: true };
  },
  /** Mundo novo sem humano (multiplayer: estado inicial antes dos comandos da liga). */
  async criarBase(a: { seed: number; modo?: 'acumula' | 'exclusivo' }) {
    const seeds = await carregarSeeds();
    const input = construirMundo(seeds, { seed: a.seed, overrides: await carregarOverridesRepo() });
    input.settings = { modo: a.modo ?? 'acumula' };
    base = createWorld(input);
    log = [];
    reiniciarPreview();
    return { hash: hashValue(base), dia: base.dia, turno: base.turno };
  },
  carregar(a: { estado: WorldState; log?: ComandoEnviado[]; humano: string }) {
    base = a.estado;
    humano = a.humano;
    log = a.log ?? [];
    seq = log.reduce((m, c) => Math.max(m, c.seq), 0) + 1;
    reiniciarPreview();
    return { ok: true, dia: base.dia, turno: base.turno };
  },
  definirHumano(a: { humano: string }) {
    humano = a.humano;
    return { ok: true };
  },
  exportar() {
    return { estado: base, log };
  },
  comando(a: { cmd: Comando; admin?: boolean }) {
    if (!preview) throw new Error('Sem mundo carregado.');
    const env: ComandoEnviado = { seq: seq++, humano, cmd: a.cmd, admin: a.admin };
    const r = aplicarComando(preview, env);
    // comandos inválidos não entram no log (exceto os de partida, sempre válidos)
    if (r.ok) log.push(env);
    return { ...r, seq: env.seq };
  },
  /** Registra comandos de partida ao vivo (não alteram a prévia). */
  comandosPartida(a: { fixture: string; cmds: { passo: number; cmd: any }[] }) {
    log.push({ seq: seq++, humano, cmd: { tipo: 'iniciar_partida', fixture: a.fixture } });
    for (const c of a.cmds) log.push({ seq: seq++, humano, cmd: { tipo: 'partida', fixture: a.fixture, passo: c.passo, cmd: c.cmd } });
    return { ok: true };
  },
  /** Multiplayer: restaura os comandos próprios já enviados no turno aberto (após recarregar a página). */
  definirLog(a: { log: ComandoEnviado[] }) {
    log = a.log;
    seq = log.reduce((m, c) => Math.max(m, c.seq), 0) + 1;
    reiniciarPreview();
    return { ok: true };
  },
  estadoBase() {
    return { dia: base?.dia ?? 0, turno: base?.turno ?? 0, ano: base?.ano ?? 2026 };
  },
  logAtual() {
    return log;
  },
  /** Solo: processa o turno com os comandos do humano. */
  avancar() {
    if (!base) throw new Error('Sem mundo.');
    const r = processarTurno(base, log);
    log = [];
    reiniciarPreview();
    return r;
  },
  /** Multiplayer: processa o turno com os comandos oficiais (ordenados pelo servidor). */
  processarTurnoOficial(a: { comandos: ComandoEnviado[] }) {
    if (!base) throw new Error('Sem mundo.');
    const r = processarTurno(base, a.comandos);
    // comandos locais já enviados ao servidor saem do log
    log = [];
    reiniciarPreview();
    return r;
  },
  /** Multiplayer: aplica comandos de configuração imediatamente na base (ex.: assumir antes do 1º turno). */
  aplicarNaBase(a: { comandos: ComandoEnviado[] }) {
    if (!base) throw new Error('Sem mundo.');
    const res = a.comandos.map((c) => aplicarComando(base!, c));
    reiniciarPreview();
    return res;
  },
  hash() {
    return base ? hashValue(base) : null;
  },
  partidaInput(a: { fixture: string }) {
    if (!preview) throw new Error('Sem mundo.');
    const f = preview.fixtures[a.fixture];
    if (!f) throw new Error('Partida não encontrada.');
    return montarInput(preview, f, true);
  },
  view(a: { nome: NomeView; args?: any }) {
    if (!preview) return null;
    const fn = VIEWS[a.nome] as (w: WorldState, h: string, args: any) => unknown;
    return fn(preview, humano, a.args ?? {});
  },
};

self.onmessage = async (ev: MessageEvent<Msg>) => {
  const { id, tipo, args } = ev.data;
  try {
    const h = handlers[tipo];
    if (!h) throw new Error('Mensagem desconhecida: ' + tipo);
    const data = await h(args);
    (self as unknown as Worker).postMessage({ id, ok: true, data });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id, ok: false, erro: e instanceof Error ? e.message : String(e) });
  }
};
