import { FORMACOES, slotsDe, type MatchEvent, type MatchInput, type Formacao, type Slot } from '@prancheta/engine';

const W = 105;
const H = 68;

export interface JogVisual {
  id: string;
  num: number;
  nome: string;
  tm: 0 | 1;
  slot: number;
  x: number;
  y: number;
  gk: boolean;
}

export interface Quadro {
  bola: [number, number, number]; // x, y, altura
  jogadores: JogVisual[];
  portador?: string;
  evento?: MatchEvent;
  idx: number;
  placar: [number, number];
  minuto: number;
}

/** Converte eventos num relógio monotônico (segundos) — períodos não se sobrepõem. */
export function relogio(eventos: MatchEvent[], inicio: number[] = []): number[] {
  const ts = inicio.slice();
  let off = ts.length ? ts[ts.length - 1] - eventos[ts.length - 1].t : 0;
  for (let i = ts.length; i < eventos.length; i++) {
    const e = eventos[i];
    let t = e.t + off;
    if (i > 0 && t < ts[i - 1] - 30) {
      off += ts[i - 1] - e.t + 20;
      t = e.t + off;
    }
    ts.push(Math.max(t, (ts[i - 1] ?? 0) + 0.25));
  }
  return ts;
}

const ACOES = new Set(['passe', 'passe_longo', 'conducao', 'drible', 'chute', 'cruzamento', 'afastamento', 'penalti', 'saida_bola', 'inicio', 'reinicio']);

export class Coreografia {
  input: MatchInput;
  eventos: MatchEvent[] = [];
  ts: number[] = [];
  private campo: [(string | null)[], (string | null)[]];
  private formacao: [Formacao, Formacao];
  /** âncoras de cada time (posições livres da tática ou a formação) */
  private ancoras: [Slot[], Slot[]];
  private aplicadosAte = -1;
  private pos = new Map<string, { x: number; y: number }>();
  private placar: [number, number] = [0, 0];

  constructor(input: MatchInput) {
    this.input = input;
    this.campo = [[...input.casa.escalacao.titulares], [...input.fora.escalacao.titulares]];
    this.formacao = [input.casa.tatica.formacao, input.fora.tatica.formacao];
    this.ancoras = [slotsDe(input.casa.tatica), slotsDe(input.fora.tatica)];
  }

  adicionar(evs: MatchEvent[]): void {
    if (!evs.length) return;
    this.eventos.push(...evs);
    this.ts = relogio(this.eventos, this.ts);
  }

  duracao(): number {
    return this.ts.length ? this.ts[this.ts.length - 1] : 0;
  }

  private reiniciar(): void {
    this.campo = [[...this.input.casa.escalacao.titulares], [...this.input.fora.escalacao.titulares]];
    this.formacao = [this.input.casa.tatica.formacao, this.input.fora.tatica.formacao];
    this.aplicadosAte = -1;
    this.placar = [0, 0];
  }

  /** Aplica substituições, expulsões e gols até o evento k. */
  private aplicarAte(k: number): void {
    if (k < this.aplicadosAte) this.reiniciar();
    for (let i = this.aplicadosAte + 1; i <= k; i++) {
      const e = this.eventos[i];
      if (e.k === 'substituicao' && e.p && e.r) {
        const c = this.campo[e.tm];
        const idx = c.indexOf(e.r);
        if (idx >= 0) c[idx] = e.p;
        const p = this.pos.get(e.r);
        if (p) this.pos.set(e.p, { ...p });
      } else if (e.k === 'vermelho' && e.p) {
        const c = this.campo[e.tm];
        const idx = c.indexOf(e.p);
        if (idx >= 0) c[idx] = null;
      } else if (e.k === 'gol') {
        this.placar[e.tm]++;
      }
    }
    this.aplicadosAte = Math.max(this.aplicadosAte, k);
  }

  indiceEm(t: number): number {
    const ts = this.ts;
    if (!ts.length || t < ts[0]) return -1;
    let lo = 0;
    let hi = ts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ts[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /** Estado visual em t (segundos do relógio monotônico). dt = passo de suavização. */
  quadro(t: number, dt: number): Quadro {
    const k = Math.max(0, this.indiceEm(t));
    this.aplicarAte(k);
    const e = this.eventos[k];
    const prox = this.eventos[k + 1];
    const t0 = this.ts[k] ?? 0;
    const t1 = this.ts[k + 1] ?? t0 + 3;
    const dur = Math.max(0.3, t1 - t0);
    const prog = Math.min(1, (t - t0) / Math.min(dur, 2.2));
    const ease = prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;
    let bx = e?.x ?? W / 2;
    let by = e?.y ?? H / 2;
    // no gol a bola fica na rede durante a comemoração
    const golAgora = e?.k === 'gol';
    const tx = golAgora ? bx : (e?.x2 ?? prox?.x ?? bx);
    const ty = golAgora ? by : (e?.y2 ?? prox?.y ?? by);
    bx = bx + (tx - bx) * ease;
    by = by + (ty - by) * ease;
    const alto = e && (e.k === 'passe_longo' || e.k === 'cruzamento' || e.k === 'afastamento') ? Math.sin(prog * Math.PI) * 3 : 0;
    const posse: 0 | 1 = e?.tm ?? 0;
    const portador = e && ACOES.has(e.k) ? (prog < 0.6 ? e.p : e.r ?? e.p) : undefined;
    const jogadores: JogVisual[] = [];
    // comemoração: o autor corre para a bandeirinha e os companheiros vão abraçar
    const festa = golAgora && e?.p ? { tm: e.tm, autor: e.p, cx: e.tm === 0 ? W - 3 : 3, cy: (e.p.charCodeAt(e.p.length - 1) % 2 ? 5 : H - 5) } : null;
    // quem marca: os dois mais perto da bola (posições do quadro anterior) saem para pressionar
    const marcadores = new Set<string>();
    if (!golAgora) {
      const def = (posse === 0 ? 1 : 0) as 0 | 1;
      const perto = this.campo[def]
        .filter((id, i): id is string => !!id && i > 0)
        .map((id) => {
          const q = this.pos.get(id);
          return { id, d: q ? Math.hypot(q.x - bx, q.y - by) : 99 };
        })
        .sort((a, b) => a.d - b.d);
      const sheetDef = def === 0 ? this.input.casa : this.input.fora;
      perto.slice(0, sheetDef.tatica.pressao >= 3 ? 3 : 2).forEach((x) => marcadores.add(x.id));
    }
    for (const tm of [0, 1] as const) {
      const sheet = tm === 0 ? this.input.casa : this.input.fora;
      const slots = this.formacao[tm] === sheet.tatica.formacao ? this.ancoras[tm] : FORMACOES[this.formacao[tm]];
      const ballF = tm === 0 ? bx : W - bx;
      const ballFy = tm === 0 ? by : H - by;
      const tat = sheet.tatica;
      this.campo[tm].forEach((id, i) => {
        if (!id) return;
        const s = slots[i];
        if (!s) return;
        let fx: number;
        let fy: number;
        if (s.pos === 'GOL') {
          fx = 4 + Math.max(0, ballF - 52) * 0.12;
          fy = 34 + (ballFy - 34) * 0.18;
        } else if (posse === tm) {
          const push = (tat.mentalidade - 3) * 3 + (tat.linha - 2) * 2;
          fx = s.x * 0.68 + ballF * 0.34 + push + 4;
          fy = 34 + (s.y - 34) * (0.7 + tat.largura * 0.12) + (ballFy - 34) * 0.3;
          // ataques ao espaço em ciclos: centroavante, pontas e meias puxam a marcação
          const fase = (id.charCodeAt(id.length - 1) * 7 + i * 13) % 31;
          const ciclo = Math.max(0, Math.sin(t * 0.32 + fase));
          const corrida = s.pos === 'ATA' ? 8 : s.pos === 'PD' || s.pos === 'PE' ? 7 : s.pos === 'MEI' ? 6 : s.pos === 'MC' ? 3.5 : 0;
          if (ballF > 32) fx += corrida * ciclo;
          // laterais apoiando quando a bola está do seu lado no ataque
          if ((s.pos === 'LD' || s.pos === 'LE') && ballF > 52 && Math.sign(s.y - 34) === Math.sign(ballFy - 34)) fx += 14 * (0.5 + ciclo * 0.5);
          // pontas abrem o campo, meias se aproximam de quem tem a bola
          if (s.pos === 'MEI' || s.pos === 'MC') fy += (ballFy - fy) * 0.15;
        } else if (tat.posicoesSem?.[i]) {
          // desenho sem a bola feito pelo técnico, deslizando para o lado da bola
          const sem = tat.posicoesSem[i];
          fx = sem.x * 0.8 + ballF * 0.22 - 2;
          fy = 34 + (sem.y - 34) * 0.86 + (ballFy - 34) * 0.3;
        } else {
          const drop = (2 - tat.linha) * 5 + (3 - tat.mentalidade) * 2;
          fx = s.x * 0.64 + ballF * 0.34 - drop - 4;
          // bloco compacto: o time inteiro desliza para o lado da bola
          fy = 34 + (s.y - 34) * 0.72 + (ballFy - 34) * 0.42;
        }
        // movimento vivo
        const fase = (id.charCodeAt(id.length - 1) + i * 13) % 31;
        fx += Math.sin(t * 0.7 + fase) * 1.4;
        fy += Math.cos(t * 0.55 + fase) * 1.6;
        let x = tm === 0 ? fx : W - fx;
        let y = tm === 0 ? fy : H - fy;
        if (festa) {
          if (tm === festa.tm && s.pos !== 'GOL') {
            const ang = (i * 2.399) % (Math.PI * 2);
            const raio = id === festa.autor ? 0 : 1.6 + (i % 3) * 1.1;
            x = festa.cx + Math.cos(ang) * raio * (festa.tm === 0 ? -1 : 1) * 0.9;
            y = festa.cy + Math.sin(ang) * raio;
          } else if (tm !== festa.tm && s.pos !== 'GOL') {
            // quem levou o gol volta devagar para o meio-campo
            x = tm === 0 ? Math.min(x, W / 2 - 3) : Math.max(x, W / 2 + 3);
          }
        } else if (id === portador) {
          x = bx - (tm === 0 ? 0.9 : -0.9);
          y = by;
        } else if (marcadores.has(id)) {
          // pressão: chega perto de quem tem a bola, pelo lado do próprio gol
          const lado = tm === 0 ? -1 : 1;
          x = bx + lado * 1.8;
          y = by + (y > by ? 1.2 : -1.2);
        } else if (e && id === e.r && (e.k === 'passe' || e.k === 'passe_longo' || e.k === 'cruzamento')) {
          x = x + ((e.x2 ?? x) - x) * 0.85;
          y = y + ((e.y2 ?? y) - y) * 0.85;
        }
        x = Math.max(0.5, Math.min(W - 0.5, x));
        y = Math.max(0.5, Math.min(H - 0.5, y));
        const ant = this.pos.get(id);
        const a = Math.min(1, dt * (id === portador ? 9 : marcadores.has(id) ? 5 : 3.6));
        const nx = ant ? ant.x + (x - ant.x) * a : x;
        const ny = ant ? ant.y + (y - ant.y) * a : y;
        this.pos.set(id, { x: nx, y: ny });
        const mp = sheet.jogadores[id];
        jogadores.push({ id, num: mp?.num ?? 0, nome: mp?.nome ?? '', tm, slot: i, x: nx, y: ny, gk: s.pos === 'GOL' });
      });
    }
    return { bola: [bx, by, alto], jogadores, portador, evento: e, idx: k, placar: [...this.placar] as [number, number], minuto: e?.min ?? 0 };
  }

  /** Janelas dos melhores momentos (segundos do relógio). */
  melhoresMomentos(): [number, number][] {
    const out: [number, number][] = [];
    this.eventos.forEach((e, i) => {
      const chave = e.k === 'gol' || e.k === 'penalti' || e.k === 'vermelho' || (e.k === 'chute' && (e.v ?? 0) >= 0.18) || e.k === 'penalti_disputa';
      if (!chave) return;
      const t = this.ts[i];
      const ini = Math.max(0, t - 9);
      const fim = t + (e.k === 'gol' ? 6 : 3.5);
      const ult = out[out.length - 1];
      if (ult && ini <= ult[1]) ult[1] = Math.max(ult[1], fim);
      else out.push([ini, fim]);
    });
    return out;
  }
}
