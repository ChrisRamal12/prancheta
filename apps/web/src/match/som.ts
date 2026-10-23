/**
 * Som da partida sintetizado no navegador (sem arquivos): murmúrio da torcida, explosão no gol,
 * "uuuh" nas chances e apito. Começa só depois de um toque (regra dos navegadores) e dá para desligar.
 */
const CHAVE = 'prancheta:som-partida';

export function somLigado(): boolean {
  try {
    return localStorage.getItem(CHAVE) !== '0';
  } catch {
    return true;
  }
}
export function gravarSom(ligado: boolean): void {
  try {
    localStorage.setItem(CHAVE, ligado ? '1' : '0');
  } catch {
    /* sem armazenamento */
  }
}

export class SomPartida {
  private ctx: AudioContext | null = null;
  private mestre: GainNode | null = null;
  private ambiente: GainNode | null = null;
  private ruido: AudioBuffer | null = null;
  ligado = somLigado();

  /** Precisa ser chamado num toque do usuário (botão Jogar). */
  iniciar(): void {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.mestre = ctx.createGain();
    this.mestre.gain.value = this.ligado ? 0.6 : 0;
    this.mestre.connect(ctx.destination);
    // ruído marrom (soa como multidão ao longe)
    const n = ctx.sampleRate * 3;
    this.ruido = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.ruido.getChannelData(0);
    let ult = 0;
    for (let i = 0; i < n; i++) {
      ult = (ult + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = ult * 3.5;
    }
    const fonte = ctx.createBufferSource();
    fonte.buffer = this.ruido;
    fonte.loop = true;
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.frequency.value = 520;
    filtro.Q.value = 0.6;
    this.ambiente = ctx.createGain();
    this.ambiente.gain.value = 0.22;
    fonte.connect(filtro).connect(this.ambiente).connect(this.mestre);
    fonte.start();
  }

  alternar(): boolean {
    this.ligado = !this.ligado;
    gravarSom(this.ligado);
    if (this.mestre && this.ctx) this.mestre.gain.setTargetAtTime(this.ligado ? 0.6 : 0, this.ctx.currentTime, 0.05);
    return this.ligado;
  }

  pausar(p: boolean): void {
    if (!this.ctx) return;
    if (p) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  private explosao(volume: number, duracao: number, freq: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.ruido || !this.mestre) return;
    const f = ctx.createBufferSource();
    f.buffer = this.ruido;
    f.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 0.5;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.25);
    g.gain.setTargetAtTime(volume * 0.6, t + 0.6, 0.5);
    g.gain.linearRampToValueAtTime(0, t + duracao);
    f.connect(bp).connect(g).connect(this.mestre);
    f.start(t);
    f.stop(t + duracao + 0.1);
  }

  gol(): void {
    this.explosao(1.6, 4.2, 700);
    this.explosao(0.8, 3.6, 1400);
  }
  chance(): void {
    this.explosao(0.55, 1.4, 420);
  }

  apito(longo = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.mestre) return;
    const t = ctx.currentTime;
    const toques = longo ? [0, 0.35, 0.7] : [0];
    for (const off of toques) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = 2900;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 38;
      const lg = ctx.createGain();
      lg.gain.value = 120;
      lfo.connect(lg).connect(o.frequency);
      const g = ctx.createGain();
      const dur = off === toques[toques.length - 1] && longo ? 0.7 : 0.28;
      g.gain.setValueAtTime(0, t + off);
      g.gain.linearRampToValueAtTime(0.18, t + off + 0.02);
      g.gain.setValueAtTime(0.18, t + off + dur - 0.05);
      g.gain.linearRampToValueAtTime(0, t + off + dur);
      o.connect(g).connect(this.mestre);
      o.start(t + off);
      lfo.start(t + off);
      o.stop(t + off + dur + 0.05);
      lfo.stop(t + off + dur + 0.05);
    }
  }

  fechar(): void {
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
