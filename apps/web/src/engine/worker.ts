/// <reference lib="webworker" />
import {
  aplicarComando,
  createWorld,
  fichaX1,
  poolDraft,
  poolLeilao,
  hashValue,
  montarInput,
  processarTurno,
  type ComandoEnviado,
  type Comando,
  type Formacao,
  type ModoDraft, type ModoLeilao,
  type Tatica,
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
/** mundo de 2026 montado em segundo plano para o próximo "Novo jogo solo" */
let mundoPronto: Promise<WorldState> | null = null;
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
  /**
   * Adianta o novo jogo: enquanto a pessoa está na tela inicial, baixa os dados e monta um mundo de 2026
   * (semente aleatória). "Novo jogo solo" usa esse mundo pronto em vez de esperar tudo de novo.
   */
  preaquecer() {
    mundoPronto ??= (async () => {
      const seeds = await carregarSeeds();
      const seed = (Date.now() % 2_000_000_000) | 0;
      const input = construirMundo(seeds, { seed, overrides: await carregarOverridesRepo() });
      input.settings = { modo: 'acumula' };
      return createWorld(input);
    })();
    return mundoPronto.then(() => ({ ok: true }));
  },
  /**
   * Mundo novo sem humano. Liga: estado inicial com a semente da liga (antes dos comandos).
   * Solo (sem semente): aproveita o mundo adiantado na tela inicial, se houver.
   */
  async criarBase(a: { seed?: number; modo?: 'acumula' | 'exclusivo' }) {
    if (a.seed === undefined && (a.modo ?? 'acumula') === 'acumula') {
      if (!mundoPronto) void handlers.preaquecer({});
      const pronto = mundoPronto!;
      mundoPronto = null;
      base = await pronto;
      log = [];
      reiniciarPreview();
      return { hash: hashValue(base), dia: base.dia, turno: base.turno };
    }
    const seeds = await carregarSeeds();
    const input = construirMundo(seeds, { seed: a.seed ?? ((Date.now() % 2_000_000_000) | 0), overrides: await carregarOverridesRepo() });
    input.settings = { modo: a.modo ?? 'acumula' };
    base = createWorld(input);
    log = [];
    reiniciarPreview();
    return { hash: hashValue(base), dia: base.dia, turno: base.turno };
  },
  /** X1: garante um mundo para ler os elencos (usa o que estiver aberto, sem mexer nele; senão monta o de 2026). */
  async prepararX1() {
    if (!base) await handlers.criarBase({});
    return { ok: true };
  },
  /** X1: ficha do clube com a escalação da IA na formação escolhida (só leitura do mundo). */
  fichaX1(a: { clube: string; formacao?: Formacao; mentalidade?: Tatica['mentalidade'] }) {
    if (!base) throw new Error('Mundo não carregado.');
    return fichaX1(base, a.clube, { formacao: a.formacao, mentalidade: a.mentalidade });
  },
  /** X1 draft: banco de cartas do modo (Mundial ou Brasileirão), lido do mundo aberto. */
  poolDraft(a: { modo: ModoDraft }) {
    if (!base) throw new Error('Mundo não carregado.');
    return poolDraft(base, a.modo);
  },
  /** Leilão: Brasileirão (Séries A e B) ou Mundo. */
  poolLeilao(a: { modo: ModoLeilao }) {
    if (!base) throw new Error('Mundo não carregado.');
    return poolLeilao(base, a.modo);
  },
  /**
   * Save/cache comprimido gerado aqui no worker: converter ~25 MB de estado em texto na tela principal
   * travava a interface a cada salvamento (e copiar o objeto entre threads também custa caro).
   * comLog: formato do save solo ({ estado, log }); sem ele, só o estado (cache e snapshot da liga).
   */
  async exportarComprimido(a: { comLog?: boolean }) {
    if (!base) return null;
    const blob = await gzip(JSON.stringify(a.comLog ? { estado: base, log } : base));
    return { blob, dia: base.dia };
  },
  async carregarComprimido(a: { blob: Blob; humano: string; comLog?: boolean }) {
    const dados = JSON.parse(await gunzip(a.blob)) as { estado: WorldState; log?: ComandoEnviado[] } | WorldState;
    if (a.comLog) {
      const d = dados as { estado: WorldState; log?: ComandoEnviado[] };
      return handlers.carregar({ estado: d.estado, log: d.log, humano: a.humano });
    }
    return handlers.carregar({ estado: dados as WorldState, humano: a.humano });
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
  avancar(a?: { maxDias?: number }) {
    if (!base) throw new Error('Sem mundo.');
    const r = processarTurno(base, log, { maxDias: a?.maxDias });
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

async function gzip(texto: string): Promise<Blob> {
  return new Response(new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
}
async function gunzip(blob: Blob): Promise<string> {
  return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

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
