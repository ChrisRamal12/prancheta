import { Rng } from '../core/rng';
import { clamp, dexp } from '../core/math';
import { A, type MatchResult, type MatchStats, type Pos, type Tatica } from '../types';
import { FORMACOES, normalizarPosicoes, normalizarSemBola, slotsDe, type Slot } from './formations';
import type {
  AcaoAtleta,
  LanceAtleta,
  MomentoAtleta,
  OpcaoAvaliada,
  EstJogo,
  EventKind,
  MatchCommand,
  MatchEvent,
  MatchInput,
  MatchOutput,
  MatchPlayer,
  TeamSheet,
  TimedCommand,
} from './types';

const W = 105;
const H = 68;
const HALF = 45 * 60;

const VIZ: Record<Pos, Pos[]> = {
  GOL: [],
  ZAG: ['VOL', 'LD', 'LE'],
  LD: ['LE', 'PD', 'ZAG'],
  LE: ['LD', 'PE', 'ZAG'],
  VOL: ['MC', 'ZAG'],
  MC: ['VOL', 'MEI'],
  MEI: ['MC', 'PD', 'PE', 'ATA'],
  PD: ['PE', 'MEI', 'ATA', 'LD'],
  PE: ['PD', 'MEI', 'ATA', 'LE'],
  ATA: ['PD', 'PE', 'MEI'],
};

function fitFactor(p: MatchPlayer, pos: Pos): number {
  if (p.pos === pos) return 1;
  if (p.posSec.includes(pos)) return 0.97;
  if (pos === 'GOL' || p.gk) return 0.45;
  if (VIZ[p.pos].includes(pos)) return 0.9;
  return 0.78;
}

const estVazia = (): EstJogo => ({ g: 0, a: 0, ch: 0, ca: 0, pc: 0, pe: 0, pl: 0, dg: 0, dp: 0, int: 0, bl: 0, af: 0, dfs: 0, dfx: 0, dpen: 0, ft: 0, pp: 0, gs: 0 });

interface PState {
  mp: MatchPlayer;
  slot: number; // índice na formação (-1 = fora)
  cond: number;
  fit: number;
  e: EstJogo;
  entrouSeg: number;
  saiuSeg: number;
  amarelos: number;
  expulso: boolean;
  lesionado: boolean;
  gols: number;
  /** fator efetivo cacheado */
  f: number;
}

interface TState {
  sheet: TeamSheet;
  tatica: Tatica;
  slots: Slot[];
  /** id do jogador por slot (null = vazio, expulso) */
  campo: (string | null)[];
  banco: string[];
  ps: Record<string, PState>;
  subs: number;
  janelasSub: number;
  ultimaJanelaSeg: number;
  mando: number;
  /** fator "dia inspirado" da partida */
  dia: number;
}

function emptyStats(): MatchStats {
  return {
    posse: [0, 0],
    chutes: [0, 0],
    noAlvo: [0, 0],
    xg: [0, 0],
    passes: [0, 0],
    passesCertos: [0, 0],
    desarmes: [0, 0],
    faltas: [0, 0],
    escanteios: [0, 0],
    impedimentos: [0, 0],
    defesas: [0, 0],
  };
}

/**
 * Simulador de partida passo a passo (determinístico por seed + comandos).
 * Cada `step()` resolve uma ação de jogo.
 */
/** Ação escolhida pelo atleta → índice dos pesos em acao() ('auto' segue o sorteio normal). */
const INDICE_ACAO: Partial<Record<AcaoAtleta, number>> = { passar: 0, lancar: 1, driblar: 2, conduzir: 3, cruzar: 4, chutar: 5 };

const NOME_ACAO: Record<Exclude<AcaoAtleta, 'auto'>, string> = {
  chutar: 'Chutar',
  passar: 'Passar',
  lancar: 'Lançar',
  driblar: 'Driblar',
  conduzir: 'Conduzir',
  cruzar: 'Cruzar',
  canto_esq: 'Bater no canto esquerdo',
  meio: 'Bater no meio',
  canto_dir: 'Bater no canto direito',
};

export class MatchSim {
  readonly input: MatchInput;
  private rng: Rng;
  t = 0; // segundos no período corrente acumulado
  periodo = 1; // 1, 2 (tempo normal), 3, 4 (prorrogação), 5 pênaltis
  private fimPeriodo: number;
  passo = 0;
  terminado = false;
  placar: [number, number] = [0, 0];
  pen: [number, number] | null = null;
  posse: 0 | 1 = 0;
  portador: string;
  bx = W / 2;
  by = H / 2;
  teams: [TState, TState];
  stats: MatchStats = emptyStats();
  eventos: MatchEvent[] = [];
  private pendentes: TimedCommand[] = [];
  private res: MatchResult;
  private ultimoToque: string | null = null;
  private ultimoPasse: string | null = null;
  /** buffer de eventos gerados no passo atual (sempre preenchido, p/ stepping ao vivo) */
  private buf: MatchEvent[] = [];
  private proxChecagemIA = 0;
  private tempoPosse: [number, number] = [0, 0];
  /**
   * Carreira de jogador: ao vivo (interativo) a partida para quando o atleta pega a bola num lance importante
   * e espera o comando 'decisao'. Sem interação (simulação, replay, servidor), o lance segue como a IA faria —
   * a mesma sequência de comandos sempre dá o mesmo jogo.
   */
  interativo = false;
  momento: MomentoAtleta | null = null;
  private decisao: AcaoAtleta | null = null;
  private ultMomento = -9999;
  private nMomentos = 0;
  /** pênalti marcado, cobrado no próximo passo */
  private penaltiPendente: 0 | 1 | null = null;
  /** atleta que escolheu o lance: concentração extra nessa jogada */
  private bonusFoco: string | null = null;
  /** para onde o goleiro pulou no último pênalti escolhido pelo atleta (narração) */
  ultimoPulo: AcaoAtleta | null = null;
  /** decisões do atleta nesta partida, avaliadas e com o desfecho (não afetam o sorteio do jogo) */
  lances: LanceAtleta[] = [];
  private lanceAberto: { l: LanceAtleta; tm: 0 | 1; notaAntes: number; passos: number } | null = null;

  constructor(input: MatchInput, comandos: TimedCommand[] = []) {
    this.input = input;
    this.rng = new Rng(input.ctx.seed);
    this.pendentes = [...comandos].sort((a, b) => a.passo - b.passo);
    this.teams = [this.mkTeam(input.casa, input.ctx.neutro ? 0 : input.ctx.mando), this.mkTeam(input.fora, 0)];
    this.fimPeriodo = HALF + this.acrescimos(1);
    this.res = {
      gc: 0,
      gf: 0,
      publico: 0,
      renda: 0,
      gols: [],
      cartoes: [],
      lesoes: [],
      stats: this.stats,
      notas: {},
    };
    this.posse = this.rng.chance(0.5) ? 0 : 1;
    this.portador = this.kickoffPlayer(this.posse);
    this.emit('inicio', this.posse, this.portador, W / 2, H / 2);
  }

  private mkTeam(sheet: TeamSheet, mando: number): TState {
    const slots = slotsDe(sheet.tatica);
    const ps: Record<string, PState> = {};
    const campo: (string | null)[] = [];
    sheet.escalacao.titulares.forEach((id, i) => {
      const mp = sheet.jogadores[id];
      campo.push(id);
      ps[id] = this.mkP(mp, i, slots[i].pos, 0);
    });
    for (const id of sheet.escalacao.reservas) {
      const mp = sheet.jogadores[id];
      if (mp) ps[id] = this.mkP(mp, -1, mp.pos, -1);
    }
    return {
      sheet,
      tatica: { ...sheet.tatica },
      slots,
      campo,
      banco: [...sheet.escalacao.reservas],
      ps,
      subs: 0,
      janelasSub: 0,
      ultimaJanelaSeg: -999,
      mando,
      // forma do dia (um time inteiro mais inspirado): pouca variação, senão vira goleada em cadeia
      dia: 1 + this.rng.gauss(0, 0.05),
    };
  }

  private mkP(mp: MatchPlayer, slot: number, pos: Pos, entrou: number): PState {
    const p: PState = {
      mp,
      slot,
      cond: mp.cond,
      fit: fitFactor(mp, pos),
      e: estVazia(),
      entrouSeg: entrou,
      saiuSeg: -1,
      amarelos: 0,
      expulso: false,
      lesionado: false,
      gols: 0,
      f: 1,
    };
    this.refreshF(p, 0);
    return p;
  }

  private refreshF(p: PState, mando: number): void {
    const c = 0.72 + 0.28 * (p.cond / 100);
    const m = 0.95 + 0.1 * (p.mp.moral / 100);
    const fo = 0.97 + 0.06 * (p.mp.forma / 100);
    p.f = c * m * fo * p.fit * (1 + mando);
  }

  private acrescimos(periodo: number): number {
    if (periodo >= 3) return this.rng.int(0, 2) * 60;
    return (periodo === 1 ? this.rng.int(1, 4) : this.rng.int(3, 8)) * 60;
  }

  // ───────────── utilidades de posição ─────────────

  private absX(tm: 0 | 1, fx: number): number {
    return tm === 0 ? fx : W - fx;
  }
  private absY(tm: 0 | 1, fy: number): number {
    return tm === 0 ? fy : H - fy;
  }
  /** progresso do ataque do time tm na posição x absoluta (0 própria meta, 1 meta adversária) */
  private prog(tm: 0 | 1, x: number): number {
    return tm === 0 ? x / W : (W - x) / W;
  }

  /** posição dinâmica de um jogador (coords absolutas). */
  private cBx = -1;
  private cBy = -1;
  private cPosse = -1;
  /** incrementado quando formação/tática/campo mudam */
  private versao = 0;
  private cVersao = -1;
  private cachePos: [number, number][][] = [[], []];

  posDin(tm: 0 | 1, slotIdx: number): [number, number] {
    if (this.bx !== this.cBx || this.by !== this.cBy || this.posse !== this.cPosse || this.versao !== this.cVersao) {
      this.cBx = this.bx;
      this.cBy = this.by;
      this.cPosse = this.posse;
      this.cVersao = this.versao;
      this.cachePos[0].length = 0;
      this.cachePos[1].length = 0;
    }
    const c = this.cachePos[tm][slotIdx];
    if (c) return c;
    const r = this.calcPosDin(tm, slotIdx);
    this.cachePos[tm][slotIdx] = r;
    return r;
  }

  private calcPosDin(tm: 0 | 1, slotIdx: number): [number, number] {
    const T = this.teams[tm];
    const s = T.slots[slotIdx];
    const ballF = tm === 0 ? this.bx : W - this.bx;
    const ballFy = tm === 0 ? this.by : H - this.by;
    let fx: number;
    let fy: number;
    if (s.pos === 'GOL') {
      fx = 4 + Math.max(0, ballF - 52) * 0.12;
      fy = 34 + (ballFy - 34) * 0.15;
    } else if (this.posse === tm) {
      const push = (T.tatica.mentalidade - 3) * 1.5 + (T.tatica.linha - 2) * 1;
      fx = s.x * 0.72 + ballF * 0.3 + push + 4;
      // quem defende lá atrás chega atrasado no ataque
      const sem = T.tatica.posicoesSem?.[slotIdx];
      if (sem) fx -= Math.max(0, s.x - sem.x - 25) * 0.18;
      const larg = 0.7 + T.tatica.largura * 0.12;
      fy = 34 + (s.y - 34) * larg + (ballFy - 34) * 0.18;
      // papéis mudam o desenho com a bola (lateral de apoio sobe, ponta invertido fecha, falso 9 recua…)
      const papel = T.tatica.papeis[slotIdx];
      if (papel && papel !== 'padrao') {
        const lado = Math.sign(s.y - 34);
        if (papel === 'lateral_apoio') fx += 9;
        else if (papel === 'lateral_defensivo') fx -= 3;
        else if (papel === 'box_to_box' || papel === 'meia_atacante') fx += 5;
        else if (papel === 'volante_destruidor') fx -= 3;
        else if (papel === 'falso_9' && s.pos === 'ATA') fx -= 7;
        else if (papel === 'ponta_invertido') fy -= lado * 6;
        else if (papel === 'ponta_aberto') fy += lado * 3;
      }
    } else {
      const sem = T.tatica.posicoesSem?.[slotIdx];
      if (sem) {
        // desenho sem a bola feito pelo técnico: a âncora já é a posição defensiva (só acompanha a bola)
        fx = sem.x * 0.8 + ballF * 0.22 - 2;
        fy = 34 + (sem.y - 34) * 0.86 + (ballFy - 34) * 0.22;
      } else {
        const drop = (2 - T.tatica.linha) * 5 + (3 - T.tatica.mentalidade) * 2;
        fx = s.x * 0.7 + ballF * 0.26 - drop - 4;
        fy = 34 + (s.y - 34) * 0.78 + (ballFy - 34) * 0.25;
        if (T.tatica.papeis[slotIdx] === 'lateral_apoio') fx += 2;
      }
    }
    fx = clamp(fx, 1, W - 1);
    fy = clamp(fy, 1, H - 1);
    return [this.absX(tm, fx), this.absY(tm, fy)];
  }

  /**
   * Nota do jogador (3–10), no estilo Sofascore: parte de 6,4 e soma gols, assistências, chutes no alvo,
   * passes (certos e errados), divididas, interceptações, bloqueios e defesas; desconta erros, cartões e
   * gols sofridos; o resultado do time pesa. Retorno decrescente: só atuação muito acima da média passa de 8,5.
   */
  notaDe(tm: 0 | 1, id: string): number {
    const T = this.teams[tm];
    const p = T.ps[id];
    if (!p || p.entrouSeg < 0) return 6;
    const e = p.e;
    const pos = p.slot >= 0 ? T.slots[p.slot].pos : p.mp.pos;
    const gol = pos === 'GOL';
    const defensor = pos === 'ZAG' || pos === 'LD' || pos === 'LE';
    const fim = p.saiuSeg >= 0 ? p.saiuSeg : this.tAbs();
    const minutos = Math.max(1, (fim - p.entrouSeg) / 60);
    let x = 0;
    x += e.g * 1.0 + e.a * 0.6 + e.ca * 0.12 - (e.ch - e.ca) * 0.04;
    x += e.pc * 0.006 + e.pl * 0.02 - e.pe * 0.035;
    x += e.dg * 0.025 - e.dp * 0.03 + e.int * 0.01 + e.bl * 0.12 + e.af * 0.03;
    x -= e.ft * 0.05 + e.pp * 0.8 + p.amarelos * 0.3 + (p.expulso ? 1.4 : 0);
    if (gol) {
      x += e.dfs * 0.15 + e.dfx * 0.4 + e.dpen * 0.5 - e.gs * 0.32;
      if (e.gs === 0 && minutos >= 60) x += 0.35;
    } else if (defensor || pos === 'VOL') {
      x -= e.gs * (defensor ? 0.12 : 0.06);
      if (e.gs === 0 && minutos >= 60) x += defensor ? 0.3 : 0.15;
    }
    // resultado: vitória ajuda, derrota pesa (ninguém do time derrotado costuma ser destaque absoluto)
    const meu = this.placar[tm];
    const deles = this.placar[tm === 0 ? 1 : 0];
    if (meu > deles) x += 0.25 + Math.min(2, meu - deles) * 0.05;
    else if (meu < deles) x -= 0.3 + Math.min(3, deles - meu) * 0.1;
    // quem jogou pouco fica perto da média
    x *= clamp(minutos / 45, 0.35, 1);
    const n = 6.4 + (x > 0 ? 3.3 * Math.tanh(x / 3.3) : 3.0 * Math.tanh(x / 3.0));
    return clamp(Math.round(n * 10) / 10, 3, 10);
  }

  private fieldIds(tm: 0 | 1, incluirGol = false): string[] {
    const T = this.teams[tm];
    const out: string[] = [];
    for (let i = 0; i < T.campo.length; i++) {
      const id = T.campo[i];
      if (!id) continue;
      if (!incluirGol && T.slots[i].pos === 'GOL') continue;
      out.push(id);
    }
    return out;
  }

  private goleiro(tm: 0 | 1): PState | null {
    const T = this.teams[tm];
    for (let i = 0; i < T.campo.length; i++) {
      const id = T.campo[i];
      if (id && T.slots[i].pos === 'GOL') return T.ps[id];
    }
    // sem goleiro (expulso sem substituição): improvisado
    const ids = this.fieldIds(tm);
    return ids.length ? T.ps[ids[0]] : null;
  }

  private nearest(tm: 0 | 1, x: number, y: number, excluir?: string, incluirGol = false): string | null {
    const T = this.teams[tm];
    let best: string | null = null;
    let bd = Infinity;
    for (let i = 0; i < T.campo.length; i++) {
      const id = T.campo[i];
      if (!id || id === excluir) continue;
      if (!incluirGol && T.slots[i].pos === 'GOL') continue;
      const [px, py] = this.posDin(tm, i);
      const d = (px - x) * (px - x) + (py - y) * (py - y);
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }

  /** Recebedor do passe: sorteado entre os 3 companheiros mais próximos do alvo (peso pela proximidade). */
  private recebedor(tm: 0 | 1, x: number, y: number, excluir: string): string | null {
    const T = this.teams[tm];
    // os 3 mais próximos sem ordenar a lista toda (é chamado a cada passe de todas as partidas do mundo);
    // empate mantém a ordem do elenco, como a ordenação estável fazia — o sorteio fica idêntico
    const ids: string[] = [];
    const ds: number[] = [];
    for (let i = 0; i < T.campo.length; i++) {
      const id = T.campo[i];
      if (!id || id === excluir || T.slots[i].pos === 'GOL') continue;
      const [px, py] = this.posDin(tm, i);
      const d = Math.sqrt((px - x) * (px - x) + (py - y) * (py - y));
      let k = ds.length;
      while (k > 0 && d < ds[k - 1]) k--;
      if (k >= 3) continue;
      ids.splice(k, 0, id);
      ds.splice(k, 0, d);
      if (ds.length > 3) {
        ids.pop();
        ds.pop();
      }
    }
    if (!ids.length) return null;
    return ids[this.rng.weightedIndex(ds.map((d) => 1 / (d + 4)))];
  }

  /** Espaço que o time concede por atacar (mentalidade/linha/pressão altas); 0 quando joga retraído. */
  private exposicao(tm: 0 | 1): number {
    const t = this.teams[tm].tatica;
    const { altosDefendendo, linhaDeTras, aglomerados } = this.desenho(tm);
    // defendendo: quem fica no campo de ataque deixa buracos (2 lá na frente é o normal de um 4-4-2),
    // e menos de 4 na linha de trás também; gente amontoada abre espaço
    return (
      Math.max(0, (t.mentalidade - 3) * 0.6 + (t.linha - 2) * 0.6 + (t.pressao - 2) * 0.3) +
      Math.max(0, altosDefendendo - 2) * 0.45 +
      Math.max(0, 4 - linhaDeTras) * 0.5 +
      Math.min(4, aglomerados * 0.5)
    );
  }

  /** Quantos atacantes passam de 4 e quantos defensores faltam para 3, no desenho atual (posições livres inclusive). */
  /**
   * Desenho do time: com a bola (atacantes demais congestionam a área, gente amontoada) e sem a bola
   * (quantos ficam no campo de ataque e quantos formam a linha de trás quando o time defende).
   */
  private desenho(tm: 0 | 1): { excessoAtaque: number; altosDefendendo: number; linhaDeTras: number; aglomerados: number } {
    const T = this.teams[tm];
    let ata = 0;
    let altosDefendendo = 0;
    let linhaDeTras = 0;
    let aglomerados = 0;
    const drop = (2 - T.tatica.linha) * 5 + (3 - T.tatica.mentalidade) * 2;
    T.slots.forEach((s, i) => {
      if (!T.campo[i]) return;
      if (s.pos === 'ATA' || s.pos === 'PD' || s.pos === 'PE' || s.pos === 'MEI') ata++;
      if (s.pos !== 'GOL') {
        // onde a vaga fica defendendo: o desenho sem a bola ou, sem ele, o recuo padrão (como em calcPosDin)
        const xDef = T.tatica.posicoesSem?.[i]?.x ?? s.x * 0.7 - 4 - drop;
        if (xDef >= 48) altosDefendendo++;
        if (xDef <= 26) linhaDeTras++;
      }
      // pares de jogadores de linha empilhados (menos de 6 m entre as âncoras)
      if (s.pos === 'GOL') return;
      for (let k = i + 1; k < T.slots.length; k++) {
        const o = T.slots[k];
        if (!T.campo[k] || o.pos === 'GOL') continue;
        if ((s.x - o.x) * (s.x - o.x) + (s.y - o.y) * (s.y - o.y) < 36) aglomerados++;
      }
    });
    return { excessoAtaque: Math.max(0, ata - 4), altosDefendendo, linhaDeTras, aglomerados };
  }

  private distTo(tm: 0 | 1, id: string, x: number, y: number): number {
    const p = this.teams[tm].ps[id];
    const [px, py] = this.posDin(tm, p.slot);
    return Math.sqrt((px - x) * (px - x) + (py - y) * (py - y));
  }

  /** atributo efetivo */
  private at(tm: 0 | 1, id: string, attr: number): number {
    const p = this.teams[tm].ps[id];
    const v = p.mp.a[attr] * p.f * (0.9 + 0.1 * this.teams[tm].sheet.entrosamento) * (this.bonusFoco === id ? 1.07 : 1);
    // compressão: diferenças de atributo pesam menos em cada disputa (evita efeito composto exagerado)
    return (62 + (v - 62) * 0.35) * (1 + this.teams[tm].mando) * this.teams[tm].dia;
  }

  private kickoffPlayer(tm: 0 | 1): string {
    const T = this.teams[tm];
    for (let i = T.campo.length - 1; i >= 0; i--) if (T.campo[i]) return T.campo[i] as string;
    return T.campo.find((x) => x) as string;
  }

  private emit(k: EventKind, tm: 0 | 1, p: string | undefined, x: number, y: number, extra?: Partial<MatchEvent>): void {
    const tAbs = this.tAbs();
    const ev: MatchEvent = { t: tAbs, min: this.minuto(), k, tm, p, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ...extra };
    this.buf.push(ev);
    if (this.input.ctx.eventos) this.eventos.push(ev);
  }

  /** tempo absoluto de exibição em segundos */
  tAbs(): number {
    const base = this.periodo === 1 ? 0 : this.periodo === 2 ? HALF : this.periodo === 3 ? 2 * HALF : this.periodo === 4 ? 2 * HALF + 900 : 2 * HALF + 1800;
    return base + this.t;
  }

  minuto(): number {
    const lim = this.periodo <= 2 ? HALF : 900;
    const base = this.periodo === 1 ? 0 : this.periodo === 2 ? 45 : this.periodo === 3 ? 90 : 105;
    const m = Math.floor(Math.min(this.t, lim) / 60) + 1;
    return base + Math.min(m, lim / 60) + (this.t > lim ? 0 : 0);
  }

  // ───────────── loop principal ─────────────

  /** Executa uma ação; retorna eventos gerados. */
  step(): MatchEvent[] {
    this.buf = [];
    if (this.terminado) return this.buf;
    while (this.pendentes.length && this.pendentes[0].passo <= this.passo) {
      const c = this.pendentes.shift() as TimedCommand;
      this.aplicar(c.cmd);
    }
    if (this.periodo === 5) {
      this.disputaPenaltis();
      this.finalizar();
      return this.buf;
    }
    const dt = this.acao();
    // aguardando a decisão do atleta (só ao vivo): nada andou, o mesmo passo roda de novo depois do comando
    if (dt < 0) return this.buf;
    this.acompanharLance();
    this.avancarTempo(dt);
    this.passo++;
    return this.buf;
  }

  /** Agenda/aplica um comando ao vivo (no próximo passo). */
  comando(cmd: MatchCommand): TimedCommand {
    const tc = { passo: this.passo, cmd };
    this.pendentes.push(tc);
    return tc;
  }

  runToEnd(): MatchOutput {
    let guard = 0;
    while (!this.terminado && guard < 20000) {
      this.step();
      guard++;
    }
    if (!this.terminado) this.finalizar();
    return this.output();
  }

  private avancarTempo(dt: number): void {
    this.t += dt;
    this.tempoPosse[this.posse] += dt;
    // posse ao vivo (intervalo e estatísticas durante o jogo); o valor final é fechado em finalizar()
    const totPosse = this.tempoPosse[0] + this.tempoPosse[1];
    if (totPosse > 0) {
      const p0 = Math.round((this.tempoPosse[0] / totPosse) * 100);
      this.stats.posse = [p0, 100 - p0];
    }
    // fadiga e lesões por segundos decorridos
    for (const tm of [0, 1] as const) {
      const T = this.teams[tm];
      const intens = 1 + (T.tatica.pressao - 2) * 0.22 + (T.tatica.ritmo - 2) * 0.12;
      for (let i = 0; i < T.campo.length; i++) {
        const id = T.campo[i];
        if (!id) continue;
        const p = T.ps[id];
        const gk = T.slots[i].pos === 'GOL';
        const res = p.mp.a[A.RES];
        // 90 minutos levam um jogador médio a ~74% (resistência, idade e intensidade da tática mudam isso)
        // idade: a partir dos 30 o fôlego acaba antes; até os 23 sobra gás
        const idade = p.mp.idade ?? 26;
        const fIdade = 1 + Math.max(0, idade - 29) * 0.04 - Math.max(0, 23 - idade) * 0.025;
        // quem ataca lá na frente e volta lá atrás para defender corre o campo todo: cansa bem mais
        const sem = T.tatica.posicoesSem?.[i];
        const fDesloc = sem ? 1 + Math.max(0, T.slots[i].x - sem.x - 25) / 45 : 1;
        const drop = (dt / 60) * 0.34 * (1.55 - res / 100) * intens * fIdade * fDesloc * (gk ? 0.3 : 1);
        p.cond = Math.max(5, p.cond - drop);
        // lesão
        const pl = (dt / 60) * 0.00009 * (1 + (100 - p.cond) / 35);
        if (this.rng.chance(pl)) this.lesao(tm, id);
      }
    }
    if (this.t >= this.proxChecagemIA) {
      this.proxChecagemIA = this.t + 300;
      for (const tm of [0, 1] as const) {
        const T = this.teams[tm];
        for (const id of this.fieldIds(tm, true)) this.refreshF(T.ps[id], 0);
        if (T.sheet.ia || T.tatica.subsAuto) this.iaTecnico(tm);
      }
    }
    if (this.t >= this.fimPeriodo) this.fimDePeriodo();
  }

  private fimDePeriodo(): void {
    const ctx = this.input.ctx;
    if (this.periodo === 1) {
      this.emit('intervalo', this.posse, undefined, W / 2, H / 2);
      this.periodo = 2;
      this.t = 0;
      this.fimPeriodo = HALF + this.acrescimos(2);
      this.proxChecagemIA = 0;
      // intervalo: recuperação leve
      for (const tm of [0, 1] as const) for (const id of this.fieldIds(tm, true)) this.teams[tm].ps[id].cond += 4;
      this.posse = this.posse === 0 ? 1 : 0;
      this.portador = this.kickoffPlayer(this.posse);
      this.bx = W / 2;
      this.by = H / 2;
      this.emit('reinicio', this.posse, this.portador, W / 2, H / 2);
      // janela de substituição do intervalo é gratuita
      this.iaTecnico(0, true);
      this.iaTecnico(1, true);
      return;
    }
    const empatado = this.precisaDesempate();
    if (this.periodo === 2 && empatado && ctx.prorrogacao) {
      this.emit('prorrogacao', this.posse, undefined, W / 2, H / 2);
      this.periodo = 3;
      this.t = 0;
      this.fimPeriodo = 900 + this.acrescimos(3);
      this.bx = W / 2;
      this.by = H / 2;
      this.input.ctx.maxSubs += 1;
      return;
    }
    if (this.periodo === 3) {
      this.periodo = 4;
      this.t = 0;
      this.fimPeriodo = 900 + this.acrescimos(4);
      this.bx = W / 2;
      this.by = H / 2;
      return;
    }
    if (empatado) {
      this.periodo = 5;
      this.emit('disputa_penaltis', 0, undefined, W - 11, H / 2);
      return;
    }
    this.finalizar();
  }

  private precisaDesempate(): boolean {
    const ctx = this.input.ctx;
    if (!ctx.decisivo) return false;
    const ag = ctx.agregado ?? [0, 0];
    return this.placar[0] + ag[0] === this.placar[1] + ag[1];
  }

  // ───────────── ações ─────────────

  private acao(): number {
    this.bonusFoco = null;
    this.momento = null;
    if (this.penaltiPendente !== null) {
      const tp = this.penaltiPendente;
      const cob = this.cobrador(tp, 'penalti');
      // o atleta humano vai bater: ao vivo, escolhe o canto
      if (cob && cob === this.input.ctx.atleta && this.interativo && !this.decisao) {
        this.momento = { minuto: this.minuto(), zona: 'penalti', opcoes: ['canto_esq', 'meio', 'canto_dir'], pressao: 1 };
        return -1;
      }
      this.penaltiPendente = null;
      const escolha = cob === this.input.ctx.atleta ? this.decisao : null;
      if (escolha && escolha !== 'auto') this.abrirLancePenalti(tp, (tp === 0 ? 1 : 0) as 0 | 1, cob as string, escolha);
      this.decisao = null;
      return this.penalti(tp, (tp === 0 ? 1 : 0) as 0 | 1, escolha);
    }
    const tm = this.posse;
    const op = (tm === 0 ? 1 : 0) as 0 | 1;
    const T = this.teams[tm];
    const car = this.portador;
    const cp = T.ps[car];
    if (!cp || cp.slot < 0 || T.campo[cp.slot] !== car) {
      // portador saiu (substituído/expulso): bola para o mais próximo
      const n = this.nearest(tm, this.bx, this.by, undefined, true);
      if (!n) return 5;
      this.portador = n;
      return 1;
    }
    const z = this.prog(tm, this.bx);
    const lat = Math.abs(this.by - 34);
    const tat = T.tatica;
    const slotPos = T.slots[cp.slot].pos;
    const gk = slotPos === 'GOL';

    // marcador mais próximo e pressão
    const def = this.nearest(op, this.bx, this.by, undefined, false);
    const dDef = def ? this.distTo(op, def, this.bx, this.by) : 30;
    const pressTat = this.teams[op].tatica.pressao;
    const pressao = clamp((10 - dDef) / 10, 0, 1) * (0.7 + pressTat * 0.15);

    if (gk) return this.acaoGoleiro(tm, op, car);

    // momento de decisão do atleta humano (no máximo 1 a cada 5 minutos e 9 por jogo)
    let forcada: number | null = null;
    const atl = this.input.ctx.atleta;
    const defensor = slotPos === 'ZAG' || slotPos === 'LD' || slotPos === 'LE' || slotPos === 'VOL';
    if (atl && car === atl && this.periodo <= 4 && this.nMomentos < (this.input.ctx.momentos?.max ?? 9) && this.tAbs() - this.ultMomento >= (this.input.ctx.momentos?.intervalo ?? 300) && z >= (defensor ? 0.25 : 0.42)) {
      if (this.decisao) {
        if (this.decisao !== 'auto') {
          const zona = z > 0.72 ? 'ataque' : z >= 0.42 ? 'meio' : 'defesa';
          const opcoes: MomentoAtleta['opcoes'] = zona === 'ataque' ? ['chutar', 'passar', 'driblar'] : zona === 'meio' ? ['passar', 'lancar', 'driblar', 'conduzir'] : ['passar', 'lancar', 'conduzir'];
          if (lat > 15 && z > 0.62) opcoes.push('cruzar');
          if (!opcoes.includes(this.decisao as Exclude<AcaoAtleta, 'auto'>)) opcoes.push(this.decisao as Exclude<AcaoAtleta, 'auto'>);
          this.abrirLance(tm, op, car, this.decisao, zona, opcoes, z, pressao, def, dDef);
        }
        forcada = INDICE_ACAO[this.decisao] ?? null;
        this.decisao = null;
      } else if (this.interativo) {
        const zona = z > 0.72 ? 'ataque' : z >= 0.42 ? 'meio' : 'defesa';
        const opcoes: MomentoAtleta['opcoes'] = zona === 'ataque' ? ['chutar', 'passar', 'driblar'] : zona === 'meio' ? ['passar', 'lancar', 'driblar', 'conduzir'] : ['passar', 'lancar', 'conduzir'];
        if (lat > 15 && z > 0.62) opcoes.push('cruzar');
        this.momento = { minuto: this.minuto(), zona, opcoes, pressao: Math.round(pressao * 100) / 100 };
        return -1;
      }
      this.ultMomento = this.tAbs();
      this.nMomentos++;
    }

    const fin = this.at(tm, car, A.FIN);
    const dri = this.at(tm, car, A.DRI);
    const cru = this.at(tm, car, A.CRU);
    const vis = this.at(tm, car, A.VIS);

    let wChute = 0;
    if (z > 0.86) wChute = 3.4 + fin / 30;
    else if (z > 0.76) wChute = 1.0 * (fin / 60);
    else if (z > 0.66) wChute = 0.22 * (fin / 70) * (tat.mentalidade >= 4 ? 1.4 : 1);
    if (lat < 11) wChute *= 1.5;
    else if (lat > 22) wChute *= 0.5;

    let wCruz = 0;
    if (lat > 17 && z > 0.66) wCruz = 2.2 + cru / 40 + (tat.largura - 2) * 0.6;
    else if (lat > 12 && z > 0.72) wCruz = 0.6;

    const papel = tat.papeis[cp.slot] ?? 'padrao';
    let wDri = (dri / 32) * (z > 0.35 ? 1 : 0.35);
    if (slotPos === 'PD' || slotPos === 'PE' || slotPos === 'MEI') wDri *= 1.5;
    if (papel === 'ponta_aberto' || papel === 'meia_atacante') wDri *= 1.3;
    if (pressao > 0.6) wDri *= 1.2;

    let wCurto = 5.2 + (3 - tat.passe) * 1.4;
    if (z > 0.75) wCurto *= 0.75;
    let wLongo = tat.passe * 0.9 + (z > 0.25 && z < 0.72 ? 1 : 0.3) + vis / 55;
    if (tat.contraAtaque && this.ultimoToque === 'recuperacao') wLongo *= 2.2;
    let wCond = dDef > 9 ? 2.2 : 0.4;
    if (z > 0.8) wCond *= 0.4;
    const wAfast = z < 0.2 && pressao > 0.55 ? 1.6 * (1 - this.at(tm, car, A.CMP) / 140) : 0;

    // gerenciar o placar: com 2+ gols de vantagem o time toca a bola e arrisca menos
    const vantagem = this.placar[tm] - this.placar[op];
    if (vantagem >= 2) {
      const k = Math.max(0.45, 1 - (vantagem - 1) * 0.22);
      wChute *= k;
      wDri *= k;
      wCurto *= 1.15;
    }
    // mentalidade
    const ment = tat.mentalidade;
    wChute *= 0.8 + ment * 0.07;
    wLongo *= ment <= 2 ? 1.2 : 1;
    wCurto *= ment <= 2 ? 1.1 : 1;
    if (papel === 'volante_destruidor' || papel === 'lateral_defensivo') {
      wDri *= 0.5;
      wCurto *= 1.2;
    }
    if (papel === 'meia_armador' || papel === 'volante_armador' || papel === 'zagueiro_saida') wLongo *= 1.35;
    if (papel === 'centroavante_area') {
      wChute *= 1.3;
      wDri *= 0.6;
    }
    this.ultimoToque = null;

    const pesos = [wCurto, wLongo, wDri, wCond, wCruz, wChute, wAfast];
    const escolha = forcada ?? this.rng.weightedIndex(pesos);
    if (forcada !== null) this.bonusFoco = car;
    switch (escolha) {
      case 0:
        return this.passe(tm, op, car, false, pressao, def);
      case 1:
        return this.passe(tm, op, car, true, pressao, def);
      case 2:
        return this.drible(tm, op, car, def, pressao);
      case 3:
        return this.conducao(tm, car);
      case 4:
        return this.cruzamento(tm, op, car, false);
      case 5: {
        // quem chega para concluir a jogada: nem sempre é o portador
        const fin = forcada === null && z > 0.74 && this.rng.chance(0.45) ? this.finalizadorQueChega(tm, car) : car;
        if (fin !== car) {
          this.ultimoPasse = car;
          this.portador = fin;
        }
        return this.chute(tm, op, fin, pressao, def, 'jogada');
      }
      default:
        return this.afastamento(tm, op, car);
    }
  }

  private acaoGoleiro(tm: 0 | 1, op: 0 | 1, car: string): number {
    const T = this.teams[tm];
    const longo = T.tatica.passe === 3 || this.rng.chance(T.tatica.passe === 1 ? 0.15 : 0.4);
    if (T.tatica.papeis[0] === 'goleiro_libero' && this.rng.chance(0.7)) return this.passe(tm, op, car, false, 0, null);
    return this.passe(tm, op, car, longo, 0, null);
  }

  private finalizadorQueChega(tm: 0 | 1, car: string): string {
    const T = this.teams[tm];
    const PESO: Partial<Record<Pos, number>> = { ATA: 2.2, PD: 2.2, PE: 2.2, MEI: 2.4, MC: 1.4, VOL: 0.5, LD: 0.45, LE: 0.45, ZAG: 0.25 };
    const ids: string[] = [];
    const ws: number[] = [];
    for (let i = 0; i < T.campo.length; i++) {
      const id = T.campo[i];
      if (!id || T.slots[i].pos === 'GOL') continue;
      const papel = T.tatica.papeis[i];
      let w = (PESO[T.slots[i].pos] ?? 0.5) * (0.6 + this.at(tm, id, A.FIN) / 150);
      if (papel === 'box_to_box' || papel === 'meia_atacante' || papel === 'lateral_apoio' || papel === 'ponta_invertido') w *= 1.4;
      if (id === car) w *= 1.6;
      ids.push(id);
      ws.push(w);
    }
    return ids.length ? ids[this.rng.weightedIndex(ws)] : car;
  }

  // ───────────── avaliação das decisões do atleta (sem consumir o sorteio) ─────────────

  /** quanto vale ter a bola numa zona, em gols esperados até o fim da jogada */
  private valorPosse(z: number): number {
    const t = clamp((z - 0.3) / 0.7, 0, 1);
    return 0.008 + 0.3 * t * t * Math.sqrt(t);
  }

  /** quanto custa perder a bola numa zona (contra-ataque do adversário) */
  private custoPerda(z: number): number {
    const t = clamp((0.45 - z) / 0.45, 0, 1);
    return 0.015 + 0.1 * t * t;
  }

  private chancePasse(tm: 0 | 1, op: 0 | 1, car: string, longo: boolean, z: number, pressao: number, def: string | null, dDef: number): number {
    const opT = this.teams[op];
    const pas = this.at(tm, car, A.PAS);
    const dec = this.at(tm, car, A.DEC);
    const vis = this.at(tm, car, A.VIS);
    const interQ = def ? (this.at(op, def, A.POS) + this.at(op, def, A.DES)) / 2 : 55;
    const alvo = Math.min(1, z + (longo ? 0.22 : 0.05));
    let p = longo ? 0.78 : 0.99;
    p += ((pas + dec * 0.5 + (longo ? vis * 0.5 : 0)) / (longo ? 2 : 1.5) - 62) / 160;
    p -= pressao * 0.1;
    p -= (interQ - 60) / 300;
    p -= clamp((6 - Math.max(dDef, 3)) / 30, 0, 0.18);
    p -= (opT.tatica.pressao - 2) * 0.025;
    if (alvo > 0.82) p -= longo ? 0.12 : 0.08;
    if (alvo > 0.64) p -= (3 - opT.tatica.mentalidade) * 0.03 + (2 - opT.tatica.linha) * 0.025;
    p -= (longo ? 30 : 13) / 260;
    if (longo && alvo > 0.7) p -= 0.07 + (opT.tatica.linha - 2) * 0.04;
    return clamp(p, 0.2, 0.97);
  }

  private chanceDrible(tm: 0 | 1, op: 0 | 1, car: string, pressao: number, def: string | null): number {
    if (!def) return 0.95;
    const opT = this.teams[op];
    const att = this.at(tm, car, A.DRI) * 0.42 + this.at(tm, car, A.AGI) * 0.28 + this.at(tm, car, A.VEL) * 0.3;
    const dfn =
      this.at(op, def, A.DES) * (opT.tatica.marcacao === 'individual' ? 0.55 : 0.45) +
      this.at(op, def, A.POS) * (opT.tatica.marcacao === 'zona' ? 0.35 : 0.25) +
      this.at(op, def, A.VEL) * 0.2;
    const diff = att - (dfn + (opT.tatica.pressao - 2) * 2 + pressao * 3 + 4 - this.exposicao(op) * 4);
    // diferença de duas normais com desvio 13: desvio total ~18,4
    return clamp(1 / (1 + dexp((-1.7 * diff) / 18.4)), 0.05, 0.95);
  }

  private chanceConducao(tm: 0 | 1, car: string, dDef: number): number {
    return 1 - this.riscoConducao(tm, car, dDef);
  }

  private riscoConducao(tm: 0 | 1, car: string, dDef: number): number {
    return clamp((7 - dDef) / 7, 0, 1) * 0.4 * (1.25 - this.at(tm, car, A.DRI) / 160);
  }

  private chanceGolChute(tm: 0 | 1, op: 0 | 1, car: string, pressao: number, def: string | null): number {
    const opT = this.teams[op];
    const gx = tm === 0 ? W : 0;
    const dx = Math.abs(gx - this.bx);
    const dy = Math.abs(this.by - 34);
    const dist = Math.sqrt(dx * dx + dy * dy);
    const ang = 1 - clamp((dy - 5) / 30, 0, 0.75);
    let xg = 1.1 * dexp(-0.13 * dist) * ang;
    const dz = this.desenho(tm);
    xg *= 1 - Math.min(0.45, dz.excessoAtaque * 0.09 + dz.aglomerados * 0.06);
    xg *= 1 - pressao * 0.3;
    xg *= 1 - (3 - opT.tatica.mentalidade) * 0.07 - (2 - opT.tatica.linha) * 0.04 + this.exposicao(op) * 0.06;
    xg = clamp(xg, 0.01, 0.8);
    const fin = this.at(tm, car, A.FIN);
    const cmp = this.at(tm, car, A.CMP);
    const gk = this.goleiro(op);
    const gkQ = gk ? gk.mp.a[A.REF] * 0.5 * gk.f + gk.mp.a[A.POS] * 0.25 * gk.f + gk.mp.a[A.AGI] * 0.25 * gk.f : 20;
    const skill = 0.8 + (fin * 0.75 + cmp * 0.25 - 60) / 100;
    const pGol = clamp(xg * skill * (1.12 - (gkQ - 60) / 230), 0.005, 0.92);
    const pBloq = def && dist > 9 ? clamp(0.16 + (this.at(op, def, A.POS) - 60) / 300 + pressao * 0.1, 0.05, 0.35) : 0;
    return pGol * (1 - pBloq);
  }

  private abrirLance(tm: 0 | 1, op: 0 | 1, car: string, acao: AcaoAtleta, zona: MomentoAtleta['zona'], opcoes: Exclude<AcaoAtleta, 'auto'>[], z: number, pressao: number, def: string | null, dDef: number): void {
    const perda = this.custoPerda(z);
    const avaliadas: OpcaoAvaliada[] = opcoes.map((o) => {
      let chance: number;
      let valor: number;
      switch (o) {
        case 'chutar':
          chance = this.chanceGolChute(tm, op, car, pressao, def);
          valor = chance + 0.01;
          break;
        case 'passar':
          chance = this.chancePasse(tm, op, car, false, z, pressao, def, dDef);
          valor = chance * this.valorPosse(Math.min(1, z + 0.05)) - (1 - chance) * perda;
          break;
        case 'lancar':
          chance = this.chancePasse(tm, op, car, true, z, pressao, def, dDef);
          valor = chance * this.valorPosse(Math.min(1, z + 0.22)) - (1 - chance) * perda;
          break;
        case 'driblar':
          chance = this.chanceDrible(tm, op, car, pressao, def);
          valor = chance * this.valorPosse(Math.min(1, z + 0.1)) - (1 - chance) * perda * 1.1;
          break;
        case 'conduzir':
          chance = this.chanceConducao(tm, car, dDef);
          valor = chance * this.valorPosse(Math.min(1, z + 0.06)) - (1 - chance) * perda;
          break;
        case 'cruzar': {
          chance = clamp(0.32 + (this.at(tm, car, A.CRU) - 60) / 140, 0.12, 0.7);
          valor = chance * 0.45 * 0.11 - (1 - chance) * 0.004;
          break;
        }
        default:
          chance = 0;
          valor = 0;
      }
      return { acao: o, chance: Math.round(chance * 100) / 100, valor: Math.round(valor * 1000) / 1000 };
    });
    const ord = [...avaliadas].sort((a, b) => b.valor - a.valor);
    const melhor = ord[0];
    const pior = ord[ord.length - 1];
    const minha = avaliadas.find((o) => o.acao === acao)!;
    const faixa = melhor.valor - pior.valor;
    const razao = faixa > 0.0005 ? (minha.valor - pior.valor) / faixa : 1;
    let avaliacao: LanceAtleta['avaliacao'];
    if (minha.acao === melhor.acao || melhor.valor - minha.valor < 0.004) avaliacao = 'otima';
    else if (razao >= 0.6) avaliacao = 'boa';
    else if (razao >= 0.3) avaliacao = 'arriscada';
    else avaliacao = 'ruim';
    const pct = (x: number) => `${Math.round(x * 100)}%`;
    const desc = (o: OpcaoAvaliada) => (o.acao === 'chutar' ? `${pct(o.chance)} de chance de gol` : `${pct(o.chance)} de dar certo`);
    let motivo: string;
    if (avaliacao === 'otima') motivo = `${NOME_ACAO[minha.acao]} era a melhor opção (${desc(minha)}).`;
    else {
      motivo = `${NOME_ACAO[minha.acao]}: ${desc(minha)}. ${NOME_ACAO[melhor.acao]} rendia mais (${desc(melhor)}).`;
      if (minha.chance < 0.5 && z < 0.4) motivo += ' Perder a bola no seu campo expõe a defesa.';
    }
    const l: LanceAtleta = { minuto: this.minuto(), acao, zona, opcoes: avaliadas, melhor: melhor.acao, avaliacao, motivo, encerrado: false };
    this.lances.push(l);
    this.lanceAberto = { l, tm, notaAntes: this.notaDe(tm, car), passos: 0 };
  }

  private abrirLancePenalti(tm: 0 | 1, op: 0 | 1, cob: string, canto: AcaoAtleta): void {
    const gk = this.goleiro(op);
    const fin = this.at(tm, cob, A.FIN);
    const cmp = this.at(tm, cob, A.CMP);
    const ref = gk ? gk.mp.a[A.REF] * gk.f : 30;
    const p = clamp(0.77 + (fin + cmp - 130) / 400 - (ref - 70) / 400, 0.55, 0.92);
    const canto2 = 0.4 * clamp(p - 0.42, 0.25, 0.6) + 0.6 * clamp(p + 0.1, 0.7, 0.97);
    const meio = 0.2 * 0.3 + 0.8 * 0.97;
    const opcoes: OpcaoAvaliada[] = [
      { acao: 'canto_esq', chance: Math.round(canto2 * 100) / 100, valor: canto2 },
      { acao: 'meio', chance: Math.round(meio * 100) / 100, valor: meio },
      { acao: 'canto_dir', chance: Math.round(canto2 * 100) / 100, valor: canto2 },
    ];
    const minha = opcoes.find((o) => o.acao === canto) ?? opcoes[0];
    const melhor = [...opcoes].sort((a, b) => b.valor - a.valor)[0];
    const l: LanceAtleta = {
      minuto: this.minuto(),
      acao: canto,
      zona: 'penalti',
      opcoes,
      melhor: melhor.acao,
      avaliacao: 'neutra',
      motivo: `Pênalti é adivinhação com o goleiro: ${NOME_ACAO[minha.acao as Exclude<AcaoAtleta, 'auto'>]} tinha ~${Math.round(minha.chance * 100)}% de chance (goleiros pulam para um canto 80% das vezes).`,
      encerrado: false,
    };
    this.lances.push(l);
    this.lanceAberto = { l, tm, notaAntes: this.notaDe(tm, cob), passos: 0 };
  }

  /** Acompanha a jogada após a decisão até um desfecho claro. */
  private acompanharLance(): void {
    const la = this.lanceAberto;
    if (!la) return;
    la.passos++;
    const tm = la.tm;
    const atl = this.input.ctx.atleta;
    const evs = this.buf;
    const fechar = (resultado: string, efeito: LanceAtleta['efeito']) => {
      la.l.resultado = resultado;
      la.l.efeito = efeito;
      la.l.deltaNota = atl ? Math.round((this.notaDe(tm, atl) - la.notaAntes) * 10) / 10 : 0;
      la.l.encerrado = true;
      this.lanceAberto = null;
    };
    const gol = evs.find((e) => e.k === 'gol' && e.tm === tm);
    if (gol) {
      if (gol.p === atl) return fechar('GOL! Você marcou.', 'gol');
      if (gol.r === atl) return fechar(`Gol! Você deu a assistência para ${this.nomeJ(tm, gol.p)}.`, 'gol');
      return fechar('A jogada terminou em gol do seu time.', 'gol');
    }
    if (la.l.zona === 'penalti') {
      const pulo = this.ultimoPulo === 'canto_esq' ? 'canto esquerdo' : this.ultimoPulo === 'canto_dir' ? 'canto direito' : 'meio';
      if (evs.some((e) => e.k === 'defesa')) return fechar(`O goleiro pulou no ${pulo} e defendeu.`, 'perda');
      if (evs.some((e) => e.k === 'fora' || e.k === 'chute')) return fechar(`Cobrança perdida (o goleiro foi no ${pulo}).`, 'perda');
    }
    if (evs.some((e) => e.k === 'penalti' && e.tm === tm)) return fechar('Você sofreu pênalti!', 'chance');
    if (evs.some((e) => e.k === 'defesa' && e.tm !== tm)) return fechar('Finalização no gol, o goleiro defendeu.', 'chance');
    if (evs.some((e) => e.k === 'bloqueio' && e.tm !== tm)) return fechar('A defesa bloqueou a finalização.', 'chance');
    if (evs.some((e) => e.k === 'fora' && e.tm === tm)) return fechar('Finalização para fora.', 'chance');
    if (evs.some((e) => e.k === 'falta' && e.tm !== tm)) return fechar('Sofreu falta: bola parada para o seu time.', 'positivo');
    if (evs.some((e) => e.k === 'escanteio' && e.tm === tm)) return fechar('Ganhou escanteio.', 'positivo');
    if (evs.some((e) => e.k === 'impedimento' && e.tm === tm)) return fechar('Impedimento: a bola ficou com o adversário.', 'perda');
    if (this.posse !== tm) return fechar(la.passos === 1 ? 'Você perdeu a bola.' : 'Deu certo, mas o time perdeu a bola logo depois.', la.passos === 1 ? 'perda' : 'neutro');
    if (la.passos >= 6) fechar('Jogada bem-sucedida: o time segue com a bola no ataque.', 'positivo');
  }

  private nomeJ(tm: 0 | 1, id?: string): string {
    if (!id) return 'um companheiro';
    return this.teams[tm].sheet.jogadores[id]?.nome ?? 'um companheiro';
  }

  private dir(tm: 0 | 1): number {
    return tm === 0 ? 1 : -1;
  }

  private passe(tm: 0 | 1, op: 0 | 1, car: string, longo: boolean, pressao: number, _def: string | null): number {
    const T = this.teams[tm];
    const pas = this.at(tm, car, A.PAS);
    const dec = this.at(tm, car, A.DEC);
    const vis = this.at(tm, car, A.VIS);
    const d = this.dir(tm);
    const z = this.prog(tm, this.bx);
    let dx: number;
    let dy: number;
    if (longo) {
      dx = this.rng.range(14, 36) * (0.8 + T.tatica.ritmo * 0.1);
      dy = this.rng.range(-26, 26);
    } else {
      dx = this.rng.range(-7, 13) * (0.85 + T.tatica.ritmo * 0.08);
      dy = this.rng.range(-16, 16);
    }
    if (z > 0.8 && !longo) dx = Math.min(dx, 6);
    let tx = clamp(this.bx + d * dx, 1, W - 1);
    let ty = clamp(this.by + dy, 2, H - 2);
    const rec = this.recebedor(tm, tx, ty, car);
    if (!rec) return 3;
    const [rx, ry] = this.posDin(tm, T.ps[rec].slot);
    // a bola vai na direção do recebedor
    tx = (tx + rx) / 2;
    ty = (ty + ry) / 2;
    const dist = Math.sqrt((tx - this.bx) * (tx - this.bx) + (ty - this.by) * (ty - this.by));
    const opT = this.teams[op];
    // interceptor mais próximo do ponto médio
    const mx = (this.bx + tx) / 2;
    const my = (this.by + ty) / 2;
    const inter = this.nearest(op, mx, my, undefined, false);
    const interQ = inter ? (this.at(op, inter, A.POS) + this.at(op, inter, A.DES)) / 2 : 50;
    const dInter = inter ? this.distTo(op, inter, mx, my) : 20;

    let p = longo ? 0.78 : 0.99;
    p += ((pas + dec * 0.5 + (longo ? vis * 0.5 : 0)) / (longo ? 2 : 1.5) - 62) / 160;
    p -= pressao * 0.1;
    p -= (interQ - 60) / 300;
    p -= clamp((6 - dInter) / 30, 0, 0.18);
    p -= (opT.tatica.pressao - 2) * 0.025;
    if (this.prog(tm, tx) > 0.82) p -= longo ? 0.12 : 0.08;
    // defesa recuada/compacta fecha os espaços no terço final
    if (this.prog(tm, tx) > 0.64) p -= (3 - opT.tatica.mentalidade) * 0.03 + (2 - opT.tatica.linha) * 0.025;
    // espaço nas costas de quem se lança ao ataque
    const expo = this.exposicao(op);
    if (expo > 0 && this.prog(tm, tx) > 0.5) p += expo * (longo ? 0.07 : 0.035);
    p -= dist / 260;
    p = clamp(p, 0.3, 0.97);

    this.stats.passes[tm]++;
    // impedimento: bolas longas para frente e, em qualquer passe, recebedor plantado lá na frente
    const ancoraRec = T.slots[T.ps[rec].slot]?.x ?? 0;
    const plantado = Math.max(0, ancoraRec - 80) * 0.025;
    if ((longo && this.prog(tm, tx) > 0.7) || (plantado > 0 && this.prog(tm, tx) > 0.75)) {
      const pImp = (longo ? 0.07 : 0.02) + (opT.tatica.linha - 2) * 0.04 + plantado;
      if (this.rng.chance(pImp)) {
        this.stats.impedimentos[tm]++;
        this.emit('impedimento', tm, rec, this.bx, this.by, { x2: tx, y2: ty, r: rec });
        this.trocaPosse(op, tx, ty, 'tiro_livre');
        return this.rng.range(18, 30);
      }
    }
    if (this.rng.chance(p)) {
      this.stats.passesCertos[tm]++;
      this.emit(longo ? 'passe_longo' : 'passe', tm, car, this.bx, this.by, { x2: rx, y2: ry, r: rec });
      T.ps[car].e.pc++;
      if (longo) T.ps[car].e.pl++;
      this.ultimoPasse = car;
      this.portador = rec;
      this.bx = rx;
      this.by = ry;
      return longo ? this.rng.range(3.5, 6) : this.rng.range(2.4, 4.6) - (T.tatica.ritmo - 2) * 0.5;
    }
    // falhou
    T.ps[car].e.pe++;
    this.emit('interceptacao', op, inter ?? undefined, this.bx, this.by, { x2: tx, y2: ty });
    if (inter) opT.ps[inter].e.int++;
    // pode sair pela lateral
    if (this.rng.chance(0.18)) {
      this.emit('lateral', op, undefined, tx, ty < 34 ? 0 : H);
      this.trocaPosse(op, tx, ty < 34 ? 1 : H - 1, 'lateral');
      return this.rng.range(8, 16);
    }
    this.trocaPosse(op, tx, ty, 'recuperacao', inter ?? undefined);
    return this.rng.range(2.5, 4.5);
  }

  private trocaPosse(tm: 0 | 1, x: number, y: number, motivo: string, quem?: string): void {
    this.posse = tm;
    this.bx = clamp(x, 0.5, W - 0.5);
    this.by = clamp(y, 0.5, H - 0.5);
    this.portador = quem ?? this.nearest(tm, this.bx, this.by, undefined, motivo === 'tiro_meta') ?? this.kickoffPlayer(tm);
    this.ultimoToque = motivo === 'recuperacao' ? 'recuperacao' : null;
    this.ultimoPasse = null;
  }

  private conducao(tm: 0 | 1, car: string): number {
    // conduzir com o marcador colado tem risco de desarme
    const op = (tm === 0 ? 1 : 0) as 0 | 1;
    const marc = this.nearest(op, this.bx, this.by, undefined, false);
    if (marc) {
      const dM = this.distTo(op, marc, this.bx, this.by);
      if (dM < 7 && this.rng.chance(this.riscoConducao(tm, car, dM))) {
        this.stats.desarmes[op]++;
        this.emit('desarme', op, marc, this.bx, this.by, { r: car });
        this.teams[op].ps[marc].e.dg++;
        this.teams[tm].ps[car].e.dp++;
        this.trocaPosse(op, this.bx, this.by, 'recuperacao', marc);
        return this.rng.range(2, 4);
      }
    }
    const d = this.dir(tm);
    const vel = this.at(tm, car, A.VEL);
    const dx = this.rng.range(4, 9) * (0.7 + vel / 200);
    const nx = clamp(this.bx + d * dx, 1, W - 1);
    let ny = clamp(this.by + this.rng.range(-5, 5), 2, H - 2);
    if (this.prog(tm, nx) > 0.62) ny = ny + (34 - ny) * 0.35;
    this.emit('conducao', tm, car, this.bx, this.by, { x2: nx, y2: ny });
    this.bx = nx;
    this.by = ny;
    return this.rng.range(2.5, 4.5);
  }

  private drible(tm: 0 | 1, op: 0 | 1, car: string, def: string | null, pressao: number): number {
    const T = this.teams[tm];
    const opT = this.teams[op];
    if (!def) return this.conducao(tm, car);
    const att = this.at(tm, car, A.DRI) * 0.42 + this.at(tm, car, A.AGI) * 0.28 + this.at(tm, car, A.VEL) * 0.3;
    const dfn =
      this.at(op, def, A.DES) * (opT.tatica.marcacao === 'individual' ? 0.55 : 0.45) +
      this.at(op, def, A.POS) * (opT.tatica.marcacao === 'zona' ? 0.35 : 0.25) +
      this.at(op, def, A.VEL) * 0.2;
    const a = att + this.rng.gauss(0, 13);
    const b = dfn + this.rng.gauss(0, 13) + (opT.tatica.pressao - 2) * 2 + pressao * 3 + 4 - this.exposicao(op) * 4;
    const d = this.dir(tm);
    if (a > b) {
      const nx = clamp(this.bx + d * this.rng.range(6, 14), 1, W - 1);
      let ny = clamp(this.by + this.rng.range(-7, 7), 2, H - 2);
      if (this.prog(tm, nx) > 0.62) ny = ny + (34 - ny) * 0.4;
      this.emit('drible', tm, car, this.bx, this.by, { x2: nx, y2: ny, r: def });
      T.ps[car].e.dg++;
      opT.ps[def].e.dp++;
      this.bx = nx;
      this.by = ny;
      return this.rng.range(2.5, 4);
    }
    // desarme ou falta
    const temp = opT.ps[def].mp.temp;
    const pFalta = 0.2 + (temp - 10) * 0.012 + (60 - this.at(op, def, A.DES)) / 300 + (opT.tatica.pressao - 2) * 0.04;
    if (this.rng.chance(clamp(pFalta, 0.08, 0.45))) return this.falta(tm, op, car, def);
    this.stats.desarmes[op]++;
    this.emit('desarme', op, def, this.bx, this.by, { r: car });
    opT.ps[def].e.dg++;
    T.ps[car].e.dp++;
    this.trocaPosse(op, this.bx, this.by, 'recuperacao', def);
    return this.rng.range(2, 4);
  }

  private falta(tm: 0 | 1, op: 0 | 1, vitima: string, faltoso: string): number {
    const opT = this.teams[op];
    this.stats.faltas[op]++;
    this.emit('falta', op, faltoso, this.bx, this.by, { r: vitima });
    opT.ps[faltoso].e.ft++;
    // cartões
    const fp = opT.ps[faltoso];
    const z = this.prog(tm, this.bx);
    let pAm = 0.15 + (fp.mp.temp - 10) * 0.012 + (z > 0.7 ? 0.08 : 0);
    if (this.input.ctx.classico) pAm += 0.05;
    const r = this.rng.next();
    if (r < 0.009 + (fp.mp.temp > 16 ? 0.006 : 0)) {
      this.cartao(op, faltoso, true);
    } else if (r < pAm) {
      this.cartao(op, faltoso, false);
    }
    // pênalti?
    const naArea = z > 0.84 && Math.abs(this.by - 34) < 20;
    if (naArea && this.rng.chance(0.55)) {
      // a cobrança acontece no próximo lance (dá tempo de o atleta humano escolher o canto)
      this.penaltiPendente = tm;
      return 25;
    }
    // tiro livre
    if (z > 0.7 && Math.abs(this.by - 34) < 24) {
      const T = this.teams[tm];
      const cob = this.cobrador(tm, 'falta');
      if (cob && this.rng.chance(0.45)) {
        this.portador = cob;
        this.ultimoPasse = null;
        return this.chute(tm, op, cob, 0.35, null, 'falta') + 25;
      }
      if (cob) {
        this.portador = cob;
        return this.cruzamento(tm, op, cob, true) + 25;
      }
      void T;
    }
    this.portador = vitima;
    return this.rng.range(20, 40);
  }

  private cobrador(tm: 0 | 1, tipo: 'falta' | 'penalti' | 'escanteio'): string | null {
    const T = this.teams[tm];
    const esc = T.sheet.escalacao;
    const pref = tipo === 'falta' ? esc.falta : tipo === 'penalti' ? esc.penalti : esc.escanteio;
    if (pref && T.campo.includes(pref)) return pref;
    const ids = this.fieldIds(tm);
    if (!ids.length) return null;
    const attr = tipo === 'escanteio' ? A.CRU : tipo === 'penalti' ? A.FIN : A.FIN;
    let best = ids[0];
    for (const id of ids) if (T.ps[id].mp.a[attr] + T.ps[id].mp.a[A.CMP] * 0.5 > T.ps[best].mp.a[attr] + T.ps[best].mp.a[A.CMP] * 0.5) best = id;
    return best;
  }

  private cartao(tm: 0 | 1, id: string, vermelhoDireto: boolean): void {
    const T = this.teams[tm];
    const p = T.ps[id];
    if (p.expulso) return;
    if (vermelhoDireto || p.amarelos >= 1) {
      if (!vermelhoDireto) {
        p.amarelos++;
        this.res.cartoes.push({ min: this.minuto(), time: tm, jogador: id, vermelho: false });
        this.emit('amarelo', tm, id, this.bx, this.by);
      }
      p.expulso = true;
      this.res.cartoes.push({ min: this.minuto(), time: tm, jogador: id, vermelho: true });
      this.emit('vermelho', tm, id, this.bx, this.by);
      this.remover(tm, id);
    } else {
      p.amarelos++;
      this.res.cartoes.push({ min: this.minuto(), time: tm, jogador: id, vermelho: false });
      this.emit('amarelo', tm, id, this.bx, this.by);
    }
  }

  private remover(tm: 0 | 1, id: string): void {
    const T = this.teams[tm];
    const p = T.ps[id];
    if (p.slot >= 0) T.campo[p.slot] = null;
    p.saiuSeg = this.tAbs();
    // goleiro expulso: tenta colocar goleiro reserva
    if (p.slot >= 0 && T.slots[p.slot].pos === 'GOL') {
      const gkRes = T.banco.find((b) => T.ps[b]?.mp.gk);
      if (gkRes && T.subs < this.input.ctx.maxSubs) {
        // sacrifica um jogador de linha
        const linha = this.fieldIds(tm);
        if (linha.length) {
          const sai = linha[linha.length - 1];
          const slotSai = T.ps[sai].slot;
          T.campo[slotSai] = null;
          T.ps[sai].saiuSeg = this.tAbs();
          T.ps[sai].slot = -1;
          this.entrar(tm, gkRes, p.slot);
          T.subs++;
          this.emit('substituicao', tm, gkRes, this.bx, this.by, { r: sai });
        }
      }
    }
    p.slot = -1;
    if (this.portador === id) {
      const n = this.nearest(tm, this.bx, this.by);
      if (n) this.portador = n;
      else this.trocaPosse(tm === 0 ? 1 : 0, this.bx, this.by, 'x');
    }
  }

  private entrar(tm: 0 | 1, id: string, slot: number): void {
    const T = this.teams[tm];
    T.campo[slot] = id;
    T.banco = T.banco.filter((b) => b !== id);
    let p = T.ps[id];
    if (!p) {
      p = this.mkP(T.sheet.jogadores[id], slot, T.slots[slot].pos, this.tAbs());
      T.ps[id] = p;
    }
    p.slot = slot;
    p.entrouSeg = this.tAbs();
    p.fit = fitFactor(p.mp, T.slots[slot].pos);
    this.refreshF(p, 0);
  }

  private lesao(tm: 0 | 1, id: string): void {
    const T = this.teams[tm];
    const p = T.ps[id];
    if (p.lesionado || p.expulso) return;
    p.lesionado = true;
    this.res.lesoes.push({ min: this.minuto(), time: tm, jogador: id });
    this.emit('lesao', tm, id, this.bx, this.by);
    // substitui se possível
    const slot = p.slot;
    if (slot < 0) return;
    const entra = this.melhorReserva(tm, T.slots[slot].pos);
    if (entra && T.subs < this.input.ctx.maxSubs) {
      this.substituir(tm, id, entra);
    } else {
      T.campo[slot] = null;
      p.slot = -1;
      p.saiuSeg = this.tAbs();
      if (this.portador === id) {
        const n = this.nearest(tm, this.bx, this.by);
        if (n) this.portador = n;
      }
    }
  }

  private melhorReserva(tm: 0 | 1, pos: Pos): string | null {
    const T = this.teams[tm];
    let best: string | null = null;
    let bs = -1;
    for (const id of T.banco) {
      const mp = T.sheet.jogadores[id];
      if (!mp) continue;
      if ((pos === 'GOL') !== mp.gk) continue;
      const s = fitFactor(mp, pos) * (mp.a.reduce((x, y) => x + y, 0) / mp.a.length) * (0.7 + mp.cond / 300);
      if (s > bs) {
        bs = s;
        best = id;
      }
    }
    return best;
  }

  private substituir(tm: 0 | 1, sai: string, entra: string): boolean {
    const T = this.teams[tm];
    const ps = T.ps[sai];
    if (!ps || ps.slot < 0 || !T.banco.includes(entra) || T.subs >= this.input.ctx.maxSubs) return false;
    const seg = this.tAbs();
    if (seg - T.ultimaJanelaSeg > 90) {
      T.janelasSub++;
      T.ultimaJanelaSeg = seg;
    }
    const slot = ps.slot;
    ps.slot = -1;
    ps.saiuSeg = seg;
    T.campo[slot] = null;
    this.entrar(tm, entra, slot);
    T.subs++;
    this.emit('substituicao', tm, entra, this.bx, this.by, { r: sai });
    if (this.portador === sai) this.portador = entra;
    return true;
  }

  private cruzamento(tm: 0 | 1, op: 0 | 1, car: string, bolaParada: boolean): number {
    const T = this.teams[tm];
    const opT = this.teams[op];
    const cru = this.at(tm, car, A.CRU);
    const gx = tm === 0 ? W - 8 : 8;
    const gy = 34 + this.rng.range(-8, 8);
    this.stats.passes[tm]++;
    let pCerto = 0.32 + (cru - 60) / 140 + (bolaParada ? 0.12 : 0);
    if (T.tatica.bolaParada === 'segundo_pau' && bolaParada) pCerto += 0.04;
    pCerto = clamp(pCerto, 0.12, 0.7);
    // alvo: atacante mais forte no jogo aéreo dentro da área
    const alvos = this.fieldIds(tm).filter((id) => id !== car && this.prog(tm, this.posDin(tm, T.ps[id].slot)[0]) > 0.6);
    const alvo = alvos.length
      ? this.rng.weighted(alvos, (id) => 40 + this.at(tm, id, A.CAB) + this.at(tm, id, A.POS) * 0.5)
      : this.nearest(tm, gx, gy, car);
    this.emit('cruzamento', tm, car, this.bx, this.by, { x2: gx, y2: gy, r: alvo ?? undefined });
    if (!alvo || !this.rng.chance(pCerto)) {
      // goleiro sai ou zaga afasta
      const gk = this.goleiro(op);
      const pGk = gk ? 0.25 + (gk.mp.a[A.SAI] - 60) / 200 : 0;
      if (gk && this.rng.chance(pGk)) {
        this.emit('defesa', op, gk.mp.id, gx, gy);
        gk.e.af++;
        this.trocaPosse(op, tm === 0 ? W - 6 : 6, gy, 'tiro_meta', gk.mp.id);
        return this.rng.range(5, 9);
      }
      const zag = this.nearest(op, gx, gy);
      if (zag) opT.ps[zag].e.af++;
      if (this.rng.chance(0.3)) {
        this.stats.escanteios[tm]++;
        this.emit('escanteio', tm, undefined, gx, gy < 34 ? 0 : H);
        return this.escanteio(tm, op) + 10;
      }
      this.emit('afastamento', op, zag ?? undefined, gx, gy, { x2: W / 2 + this.dir(tm) * 10, y2: gy });
      this.trocaPosse(this.rng.chance(0.55) ? op : tm, W / 2 + this.dir(tm) * this.rng.range(5, 25), this.rng.range(10, 58), 'recuperacao');
      return this.rng.range(3, 6);
    }
    this.stats.passesCertos[tm]++;
    // disputa aérea
    const zag = this.nearest(op, gx, gy);
    const att = this.at(tm, alvo, A.CAB) * 0.6 + this.at(tm, alvo, A.FOR) * 0.2 + this.at(tm, alvo, A.POS) * 0.2 + this.rng.gauss(0, 12);
    const dfn = zag
      ? this.at(op, zag, A.CAB) * 0.5 + this.at(op, zag, A.FOR) * 0.3 + this.at(op, zag, A.POS) * 0.2 + this.rng.gauss(0, 12) + 6
      : 0;
    if (att > dfn) {
      this.portador = alvo;
      this.bx = gx;
      this.by = gy;
      this.ultimoPasse = car;
      return this.chute(tm, op, alvo, 0.4, zag, 'cabeca') + 2;
    }
    if (zag) {
      opT.ps[zag].e.af++;
      this.emit('afastamento', op, zag, gx, gy, { x2: W / 2, y2: gy });
    }
    if (this.rng.chance(0.25)) {
      this.stats.escanteios[tm]++;
      this.emit('escanteio', tm, undefined, gx, gy < 34 ? 0 : H);
      return this.escanteio(tm, op) + 10;
    }
    this.trocaPosse(this.rng.chance(0.6) ? op : tm, W / 2 + this.dir(tm) * this.rng.range(8, 30), this.rng.range(8, 60), 'recuperacao');
    return this.rng.range(3, 6);
  }

  private escanteio(tm: 0 | 1, op: 0 | 1): number {
    const cob = this.cobrador(tm, 'escanteio');
    if (!cob) return 5;
    this.bx = tm === 0 ? W - 0.5 : 0.5;
    this.by = this.rng.chance(0.5) ? 0.5 : H - 0.5;
    this.portador = cob;
    if (this.teams[tm].tatica.bolaParada === 'curta' && this.rng.chance(0.6)) {
      return this.passe(tm, op, cob, false, 0, null);
    }
    return this.cruzamento(tm, op, cob, true);
  }

  private chute(tm: 0 | 1, op: 0 | 1, car: string, pressao: number, def: string | null, tipo: 'jogada' | 'falta' | 'cabeca'): number {
    const T = this.teams[tm];
    const opT = this.teams[op];
    const gx = tm === 0 ? W : 0;
    const dx = Math.abs(gx - this.bx);
    const dy = Math.abs(this.by - 34);
    const dist = Math.sqrt(dx * dx + dy * dy);
    const ang = 1 - clamp((dy - 5) / 30, 0, 0.75);
    let xg = 1.1 * dexp(-0.13 * dist) * ang;
    // área congestionada: mais de 4 atacantes se atrapalham
    const dz = this.desenho(tm);
    xg *= 1 - Math.min(0.45, dz.excessoAtaque * 0.09 + dz.aglomerados * 0.06);
    // quem já ganha com folga relaxa na finalização
    const folga = this.placar[tm] - this.placar[op];
    if (folga >= 2) xg *= Math.max(0.6, 1 - (folga - 1) * 0.13);
    if (tipo === 'cabeca') xg *= 0.55;
    if (tipo === 'falta') xg = 0.05 + (dist < 22 ? 0.03 : 0);
    xg *= 1 - pressao * 0.3;
    // bloco baixo: finalizações mais marcadas
    xg *= 1 - (3 - opT.tatica.mentalidade) * 0.07 - (2 - opT.tatica.linha) * 0.04 + this.exposicao(op) * 0.06;
    xg = clamp(xg, 0.01, 0.8);
    this.stats.chutes[tm]++;
    this.stats.xg[tm] += xg;
    const fin = tipo === 'cabeca' ? this.at(tm, car, A.CAB) : this.at(tm, car, A.FIN);
    const cmp = this.at(tm, car, A.CMP);
    const gk = this.goleiro(op);
    const gkQ = gk ? gk.mp.a[A.REF] * 0.5 * gk.f + gk.mp.a[A.POS] * 0.25 * gk.f + gk.mp.a[A.AGI] * 0.25 * gk.f : 20;
    const skill = 0.8 + (fin * 0.75 + cmp * 0.25 - 60) / 100;
    // goleiro comprimido como os outros atributos: o fraco ainda defende, o craque não fecha o gol
    const gkF = 1.12 - (gkQ - 60) / 230;
    const pGol = clamp(xg * skill * gkF, 0.005, 0.92);
    let pAlvo = clamp(0.3 + (fin + cmp - 120) / 300 + xg * 0.5, 0.15, 0.85);
    if (pAlvo < pGol + 0.05) pAlvo = pGol + 0.05;
    // bloqueio
    if (tipo !== 'falta' && def && dist > 9) {
      const pBloq = 0.16 + (this.at(op, def, A.POS) - 60) / 300 + pressao * 0.1;
      if (this.rng.chance(clamp(pBloq, 0.05, 0.35))) {
        this.emit('chute', tm, car, this.bx, this.by, { x2: this.bx + this.dir(tm) * 2, y2: this.by, v: xg });
        this.emit('bloqueio', op, def, this.bx + this.dir(tm) * 2, this.by);
        opT.ps[def].e.bl++;
        T.ps[car].e.ch++;
        if (this.rng.chance(0.35)) {
          this.stats.escanteios[tm]++;
          this.emit('escanteio', tm, undefined, gx, this.by < 34 ? 0 : H);
          return this.escanteio(tm, op) + 12;
        }
        this.trocaPosse(this.rng.chance(0.6) ? op : tm, this.bx + this.dir(tm) * 3, this.by + this.rng.range(-6, 6), 'recuperacao');
        return this.rng.range(3, 5);
      }
    }
    const r = this.rng.next();
    const alvoY = 34 + this.rng.range(-3.2, 3.2);
    if (r < pGol) {
      this.emit('chute', tm, car, this.bx, this.by, { x2: gx, y2: alvoY, v: xg });
      this.gol(tm, car, tipo === 'falta' ? undefined : (this.ultimoPasse ?? undefined), false);
      return this.rng.range(50, 75);
    }
    if (r < pAlvo) {
      this.stats.noAlvo[tm]++;
      this.stats.defesas[op]++;
      this.emit('chute', tm, car, this.bx, this.by, { x2: gx, y2: alvoY, v: xg });
      if (gk) {
        this.emit('defesa', op, gk.mp.id, tm === 0 ? W - 1 : 1, alvoY);
        gk.e.dfs++;
        gk.e.dfx += xg;
      }
      T.ps[car].e.ch++;
      T.ps[car].e.ca++;
      if (this.rng.chance(0.32)) {
        this.stats.escanteios[tm]++;
        this.emit('escanteio', tm, undefined, gx, alvoY < 34 ? 0 : H);
        return this.escanteio(tm, op) + 12;
      }
      if (this.rng.chance(0.18)) {
        // rebote
        const reb = this.nearest(tm, tm === 0 ? W - 9 : 9, 34);
        if (reb && this.rng.chance(0.45)) {
          this.portador = reb;
          this.bx = tm === 0 ? W - 8 : 8;
          this.by = 34 + this.rng.range(-6, 6);
          return 2;
        }
      }
      this.trocaPosse(op, tm === 0 ? W - 6 : 6, 34, 'tiro_meta', gk?.mp.id);
      return this.rng.range(6, 12);
    }
    this.emit('chute', tm, car, this.bx, this.by, { x2: gx, y2: 34 + this.rng.range(4, 12) * (this.rng.chance(0.5) ? 1 : -1), v: xg });
    this.emit('fora', tm, car, gx, alvoY);
    T.ps[car].e.ch++;
    this.emit('tiro_meta', op, gk?.mp.id, tm === 0 ? W - 6 : 6, 34);
    this.trocaPosse(op, tm === 0 ? W - 6 : 6, 34, 'tiro_meta', gk?.mp.id);
    return this.rng.range(14, 26);
  }

  private penalti(tm: 0 | 1, op: 0 | 1, canto: AcaoAtleta | null = null): number {
    const cob = this.cobrador(tm, 'penalti');
    if (!cob) return 10;
    const gk = this.goleiro(op);
    this.bx = tm === 0 ? W - 11 : 11;
    this.by = 34;
    this.emit('penalti', tm, cob, this.bx, this.by);
    const fin = this.at(tm, cob, A.FIN);
    const cmp = this.at(tm, cob, A.CMP);
    const ref = gk ? gk.mp.a[A.REF] * gk.f : 30;
    let p = clamp(0.77 + (fin + cmp - 130) / 400 - (ref - 70) / 400, 0.55, 0.92);
    // o atleta escolheu o canto: o goleiro também escolhe (pula para um lado 80% das vezes)
    if (canto === 'canto_esq' || canto === 'meio' || canto === 'canto_dir') {
      const r = this.rng.next();
      const pulo = r < 0.4 ? 'canto_esq' : r < 0.8 ? 'canto_dir' : 'meio';
      if (canto === pulo) p = canto === 'meio' ? 0.3 : clamp(p - 0.42, 0.25, 0.6);
      else p = canto === 'meio' ? 0.97 : clamp(p + 0.1, 0.7, 0.97);
      this.ultimoPulo = pulo;
    }
    this.stats.chutes[tm]++;
    this.stats.xg[tm] += 0.76;
    if (this.rng.chance(p)) {
      this.stats.noAlvo[tm]++;
      this.emit('chute', tm, cob, this.bx, this.by, { x2: tm === 0 ? W : 0, y2: 34 + this.rng.range(-3, 3), v: 0.76 });
      this.gol(tm, cob, undefined, true);
      return 90;
    }
    if (this.rng.chance(0.6) && gk) {
      this.stats.noAlvo[tm]++;
      this.stats.defesas[op]++;
      this.emit('chute', tm, cob, this.bx, this.by, { x2: tm === 0 ? W : 0, y2: 34 + this.rng.range(-3, 3), v: 0.76 });
      this.emit('defesa', op, gk.mp.id, tm === 0 ? W - 1 : 1, 34);
      gk.e.dfs++;
      gk.e.dfx += 0.76;
      gk.e.dpen++;
      this.teams[tm].ps[cob].e.ca++;
    } else {
      this.emit('chute', tm, cob, this.bx, this.by, { x2: tm === 0 ? W : 0, y2: 34 + 6, v: 0.76 });
      this.emit('fora', tm, cob, tm === 0 ? W : 0, 40);
    }
    this.teams[tm].ps[cob].e.pp++;
    this.teams[tm].ps[cob].e.ch++;
    this.trocaPosse(op, tm === 0 ? W - 6 : 6, 34, 'tiro_meta', gk?.mp.id);
    return 40;
  }

  private gol(tm: 0 | 1, autor: string, assist: string | undefined, penalti: boolean): void {
    const T = this.teams[tm];
    const op = (tm === 0 ? 1 : 0) as 0 | 1;
    this.placar[tm]++;
    const p = T.ps[autor];
    p.gols++;
    p.e.g++;
    p.e.ch++;
    p.e.ca++;
    if (assist && assist !== autor && T.ps[assist]) T.ps[assist].e.a++;
    for (const id of this.fieldIds(op, true)) this.teams[op].ps[id].e.gs++;
    this.res.gols.push({ min: this.minuto(), time: tm, jogador: autor, assist: assist && assist !== autor ? assist : undefined, penalti });
    this.emit('gol', tm, autor, tm === 0 ? W - 0.5 : 0.5, 34, { r: assist });
    // saída de bola do adversário
    this.posse = op;
    this.bx = W / 2;
    this.by = H / 2;
    this.portador = this.kickoffPlayer(op);
    this.ultimoPasse = null;
    this.emit('saida_bola', op, this.portador, W / 2, H / 2);
  }

  private afastamento(tm: 0 | 1, op: 0 | 1, car: string): number {
    const nx = W / 2 + this.dir(tm) * this.rng.range(0, 25);
    const ny = this.rng.range(5, 63);
    this.emit('afastamento', tm, car, this.bx, this.by, { x2: nx, y2: ny });
    if (this.rng.chance(0.25)) {
      this.emit('lateral', op, undefined, nx, ny < 34 ? 0 : H);
      this.trocaPosse(op, nx, ny < 34 ? 1 : H - 1, 'lateral');
      return this.rng.range(8, 14);
    }
    this.trocaPosse(this.rng.chance(0.5) ? op : tm, nx, ny, 'recuperacao');
    return this.rng.range(3, 5);
  }

  // ───────────── técnico IA ─────────────

  private iaTecnico(tm: 0 | 1, intervalo = false): void {
    this.versao++;
    const T = this.teams[tm];
    if (!T.sheet.ia && !T.tatica.subsAuto) return;
    const ctx = this.input.ctx;
    const min = this.periodo === 1 ? this.t / 60 : this.periodo === 2 ? 45 + this.t / 60 : 90 + this.t / 60;
    const diff = this.placar[tm] - this.placar[tm === 0 ? 1 : 0] + (ctx.agregado ? (tm === 0 ? ctx.agregado[0] - ctx.agregado[1] : ctx.agregado[1] - ctx.agregado[0]) : 0);
    // ajuste de mentalidade (só IA plena)
    if (T.sheet.ia && min > 65) {
      const base = T.sheet.tatica.mentalidade;
      if (diff < 0) T.tatica.mentalidade = Math.min(5, base + (min > 80 ? 2 : 1)) as Tatica['mentalidade'];
      else if (diff > 0 && min > 78) T.tatica.mentalidade = Math.max(1, base - 1) as Tatica['mentalidade'];
      else T.tatica.mentalidade = base;
    }
    if (min < 55 && !intervalo) return;
    if (T.subs >= ctx.maxSubs) return;
    if (!intervalo && T.janelasSub >= 3 && this.tAbs() - T.ultimaJanelaSeg > 90) return;
    // candidatos a sair
    const cands = this.fieldIds(tm, true)
      .map((id) => T.ps[id])
      .filter((p) => T.slots[p.slot].pos !== 'GOL' || p.lesionado)
      .map((p) => ({ p, score: p.cond + (this.notaDe(tm, p.mp.id) - 6) * 12 + (p.amarelos ? -6 : 0) }))
      .sort((a, b) => a.score - b.score);
    let feitas = 0;
    const limite = intervalo ? 1 : min > 75 ? 2 : 1;
    for (const c of cands) {
      if (feitas >= limite || T.subs >= ctx.maxSubs) break;
      const precisa = intervalo ? c.score < 45 : c.score < 72 || (min > 70 && c.p.cond < 78);
      if (!precisa) continue;
      let pos = T.slots[c.p.slot].pos;
      // perdendo no fim: troca defensor por atacante
      if (diff < 0 && min > 70 && (pos === 'VOL' || pos === 'ZAG') && T.banco.some((b) => T.sheet.jogadores[b]?.pos === 'ATA')) pos = 'ATA';
      const entra = this.melhorReserva(tm, pos);
      if (!entra) continue;
      if (this.substituir(tm, c.p.mp.id, entra)) feitas++;
    }
  }

  // ───────────── comandos ─────────────

  private aplicar(cmd: MatchCommand): void {
    this.versao++;
    const T = this.teams[cmd.time];
    if (cmd.tipo === 'decisao') {
      this.decisao = cmd.acao;
      return;
    }
    if (cmd.tipo === 'sub') {
      this.substituir(cmd.time, cmd.sai, cmd.entra);
    } else if (cmd.tipo === 'tatica') {
      const nova = { ...T.tatica, ...cmd.tatica };
      // desenho sem a bola (só muda onde cada vaga defende)
      if ('posicoesSem' in cmd.tatica) {
        nova.posicoesSem = normalizarSemBola(cmd.tatica.posicoesSem);
        if (!nova.posicoesSem) delete nova.posicoesSem;
      }
      if (cmd.tatica.formacao && cmd.tatica.formacao !== T.tatica.formacao) {
        // formação nova sem posições próprias: valem as âncoras da formação
        if (!cmd.tatica.posicoes) delete nova.posicoes;
        if (!cmd.tatica.posicoesSem) delete nova.posicoesSem;
        this.mudarFormacao(cmd.time, slotsDe(nova));
        nova.papeis = cmd.tatica.papeis ?? FORMACOES[cmd.tatica.formacao].map(() => 'padrao');
      } else if (cmd.tatica.posicoes) {
        // jogadores arrastados no campinho: cada um segue na sua vaga, com a nova âncora e função
        nova.posicoes = normalizarPosicoes(cmd.tatica.posicoes);
        const novos = slotsDe(nova);
        T.slots = novos;
        T.campo.forEach((id, i) => {
          if (!id) return;
          const p = T.ps[id];
          p.fit = fitFactor(p.mp, novos[i].pos);
          this.refreshF(p, 0);
        });
      }
      T.tatica = nova;
      this.emit('tatica', cmd.time, undefined, this.bx, this.by);
    } else if (cmd.tipo === 'troca_posicao') {
      const a = T.ps[cmd.a];
      const b = T.ps[cmd.b];
      if (a && b && a.slot >= 0 && b.slot >= 0) {
        const sa = a.slot;
        a.slot = b.slot;
        b.slot = sa;
        T.campo[a.slot] = cmd.a;
        T.campo[b.slot] = cmd.b;
        a.fit = fitFactor(a.mp, T.slots[a.slot].pos);
        b.fit = fitFactor(b.mp, T.slots[b.slot].pos);
        this.refreshF(a, 0);
        this.refreshF(b, 0);
      }
    }
  }

  private mudarFormacao(tm: 0 | 1, novos: Slot[]): void {
    const T = this.teams[tm];
    const ids = T.campo.filter((x): x is string => !!x);
    const campo: (string | null)[] = novos.map(() => null);
    const livres = new Set(ids);
    // goleiro primeiro, depois por melhor encaixe
    for (let i = 0; i < novos.length; i++) {
      let best: string | null = null;
      let bs = -1;
      for (const id of livres) {
        const s = fitFactor(T.ps[id].mp, novos[i].pos) + (novos[i].pos === 'GOL' && T.ps[id].mp.gk ? 2 : 0);
        if (s > bs) {
          bs = s;
          best = id;
        }
      }
      if (best && (novos[i].pos !== 'GOL' || T.ps[best].mp.gk || livres.size <= 1)) {
        campo[i] = best;
        livres.delete(best);
      }
    }
    // jogadores restantes (time com menos de 11): mantém vagas nulas
    T.slots = novos;
    T.campo = campo;
    campo.forEach((id, i) => {
      if (!id) return;
      const p = T.ps[id];
      p.slot = i;
      p.fit = fitFactor(p.mp, novos[i].pos);
      this.refreshF(p, 0);
    });
  }

  // ───────────── pênaltis ─────────────

  private disputaPenaltis(): void {
    const pen: [number, number] = [0, 0];
    const ordem: [string[], string[]] = [this.ordemCobradores(0), this.ordemCobradores(1)];
    const idx: [number, number] = [0, 0];
    let rodada = 0;
    const cobrar = (tm: 0 | 1) => {
      const op = (tm === 0 ? 1 : 0) as 0 | 1;
      const lista = ordem[tm];
      const cob = lista[idx[tm] % lista.length];
      if (!cob || !this.teams[tm].ps[cob]) {
        idx[tm]++;
        return;
      }
      idx[tm]++;
      const gk = this.goleiro(op);
      const fin = this.teams[tm].ps[cob].mp.a[A.FIN];
      const cmp = this.teams[tm].ps[cob].mp.a[A.CMP];
      const ref = gk ? gk.mp.a[A.REF] : 30;
      const p = clamp(0.75 + (fin + cmp - 130) / 450 - (ref - 70) / 450, 0.5, 0.9);
      const ok = this.rng.chance(p);
      if (ok) pen[tm]++;
      this.emit('penalti_disputa', tm, cob, tm === 0 ? W - 11 : 11, 34, { v: ok ? 1 : 0 });
    };
    while (rodada < 5) {
      cobrar(0);
      if (this.decidido(pen, rodada, 0)) break;
      cobrar(1);
      if (this.decidido(pen, rodada, 1)) break;
      rodada++;
    }
    let guard = 0;
    while (pen[0] === pen[1] && guard < 30) {
      cobrar(0);
      cobrar(1);
      guard++;
    }
    if (pen[0] === pen[1]) pen[this.rng.chance(0.5) ? 0 : 1]++;
    this.pen = pen;
  }

  private decidido(pen: [number, number], rodada: number, ultimo: 0 | 1): boolean {
    const restA = 5 - (rodada + 1);
    const restB = 5 - (ultimo === 1 ? rodada + 1 : rodada);
    return pen[0] + restA < pen[1] || pen[1] + restB < pen[0];
  }

  private ordemCobradores(tm: 0 | 1): string[] {
    const T = this.teams[tm];
    const ids = this.fieldIds(tm, true);
    if (!ids.length) return Object.keys(T.ps).slice(0, 1);
    return [...ids].sort((a, b) => T.ps[b].mp.a[A.FIN] + T.ps[b].mp.a[A.CMP] - (T.ps[a].mp.a[A.FIN] + T.ps[a].mp.a[A.CMP]));
  }

  // ───────────── finalização ─────────────

  private finalizar(): void {
    if (this.terminado) return;
    this.terminado = true;
    this.emit('fim', 0, undefined, W / 2, H / 2);
    const tot = this.tempoPosse[0] + this.tempoPosse[1] || 1;
    const p0 = Math.round((this.tempoPosse[0] / tot) * 100);
    this.stats.posse = [p0, 100 - p0];
    this.stats.xg = [Math.round(this.stats.xg[0] * 100) / 100, Math.round(this.stats.xg[1] * 100) / 100];
    this.res.gc = this.placar[0];
    this.res.gf = this.placar[1];
    if (this.periodo >= 3) this.res.prorrogacao = true;
    if (this.pen) {
      this.res.pc = this.pen[0];
      this.res.pf = this.pen[1];
    }
    // notas
    const venc = this.placar[0] === this.placar[1] ? -1 : this.placar[0] > this.placar[1] ? 0 : 1;
    let mvp: string | undefined;
    let mvpPontos = -99;
    const estat: Record<string, EstJogo & { t: 0 | 1; pos: Pos }> = {};
    for (const tm of [0, 1] as const) {
      const T = this.teams[tm];
      for (const id of Object.keys(T.ps)) {
        const p = T.ps[id];
        if (p.entrouSeg < 0) continue;
        const n = this.notaDe(tm, id);
        this.res.notas[id] = n;
        estat[id] = { ...p.e, dfx: Math.round(p.e.dfx * 100) / 100, t: tm, pos: p.slot >= 0 ? T.slots[p.slot].pos : p.mp.pos };
        // craque do jogo: maior nota; em caso de nota parecida, vale quem venceu
        const pontos = n + (venc === tm ? 0.35 : 0);
        if (pontos > mvpPontos) {
          mvpPontos = pontos;
          mvp = id;
        }
      }
    }
    this.res.mvp = mvp;
    this.res.estat = estat;
  }

  output(): MatchOutput {
    const minutos: Record<string, number> = {};
    const condFinal: Record<string, number> = {};
    const participantes: [string[], string[]] = [[], []];
    const expulsos: string[] = [];
    const fim = this.tAbs();
    for (const tm of [0, 1] as const) {
      const T = this.teams[tm];
      for (const id of Object.keys(T.ps)) {
        const p = T.ps[id];
        if (p.entrouSeg < 0) continue;
        const saiu = p.saiuSeg >= 0 ? p.saiuSeg : fim;
        minutos[id] = Math.max(1, Math.round((saiu - p.entrouSeg) / 60));
        condFinal[id] = Math.round(p.cond);
        participantes[tm].push(id);
        if (p.expulso) expulsos.push(id);
      }
    }
    return { res: this.res, eventos: this.eventos, minutos, condFinal, participantes, expulsos };
  }

  /** Estado visual atual (para a UI ao vivo). */
  snapshotVisual() {
    return {
      t: this.tAbs(),
      minuto: this.minuto(),
      periodo: this.periodo,
      placar: [...this.placar] as [number, number],
      posse: this.posse,
      bola: [this.bx, this.by] as [number, number],
      portador: this.portador,
      campo: [this.teams[0].campo.slice(), this.teams[1].campo.slice()],
      subs: [this.teams[0].subs, this.teams[1].subs],
      banco: [this.teams[0].banco.slice(), this.teams[1].banco.slice()],
      tatica: [{ ...this.teams[0].tatica }, { ...this.teams[1].tatica }],
      cond: [
        Object.fromEntries(Object.entries(this.teams[0].ps).map(([k, v]) => [k, Math.round(v.cond)])),
        Object.fromEntries(Object.entries(this.teams[1].ps).map(([k, v]) => [k, Math.round(v.cond)])),
      ],
      notas: [
        Object.fromEntries(Object.keys(this.teams[0].ps).map((k) => [k, this.notaDe(0, k)])),
        Object.fromEntries(Object.keys(this.teams[1].ps).map((k) => [k, this.notaDe(1, k)])),
      ],
      amarelos: [
        Object.fromEntries(Object.entries(this.teams[0].ps).map(([k, v]) => [k, v.amarelos])),
        Object.fromEntries(Object.entries(this.teams[1].ps).map(([k, v]) => [k, v.amarelos])),
      ],
      stats: this.stats,
    };
  }
}

export function simularPartida(input: MatchInput, comandos: TimedCommand[] = []): MatchOutput {
  return new MatchSim(input, comandos).runToEnd();
}
