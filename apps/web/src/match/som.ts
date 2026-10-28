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

const CHAVE_VOZ = 'prancheta:narrador-voz';
export function vozLigada(): boolean {
  try {
    return localStorage.getItem(CHAVE_VOZ) !== '0';
  } catch {
    return true;
  }
}
export function gravarVoz(ligada: boolean): void {
  try {
    localStorage.setItem(CHAVE_VOZ, ligada ? '1' : '0');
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
    if (p) {
      void this.ctx.suspend();
      this.hinoAtual?.pause();
    } else {
      void this.ctx.resume();
      void this.hinoAtual?.play().catch(() => {});
    }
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

  /**
   * Marcha do clube na saída de bola. Se existir o arquivo /hinos/<id>.mp3 (você pode colocar um com licença
   * em apps/web/public/hinos), ele toca; senão o jogo gera uma marcha própria, diferente para cada clube.
   */
  hino(clube: string): void {
    if (!this.ctx || !this.mestre || !this.ligado) return;
    if (typeof Audio === 'undefined') return this.marcha(clube);
    const el = new Audio(`${import.meta.env.BASE_URL}hinos/${clube}.mp3`);
    el.volume = 0.55;
    this.hinoAtual?.pause();
    this.hinoAtual = el;
    // sem o arquivo (ou sem permissão de som), toca a marcha gerada
    const gerar = () => {
      if (this.hinoAtual !== el) return;
      this.hinoAtual = null;
      this.marcha(clube);
    };
    el.addEventListener('error', gerar, { once: true });
    el.play().then(
      // arquivo de verdade: toca só o começo, com fade, para não atrapalhar o jogo
      () => void setTimeout(() => void this.sumir(el), 16_000),
      gerar,
    );
  }
  private hinoAtual: HTMLAudioElement | null = null;
  private async sumir(el: HTMLAudioElement): Promise<void> {
    for (let v = el.volume; v > 0.03; v -= 0.05) {
      el.volume = Math.max(0, v);
      await new Promise((r) => setTimeout(r, 120));
    }
    el.pause();
  }

  /** Marcha original (8 compassos) gerada a partir do nome do clube: metais, caixa e bumbo. */
  private marcha(clube: string): void {
    const ctx = this.ctx;
    if (!ctx || !this.mestre) return;
    let h = 2166136261;
    for (const ch of clube) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 1000) / 1000;
    const tom = 196 * Math.pow(2, Math.floor(rnd() * 5) / 12); // de sol a si
    const maior = [0, 2, 4, 5, 7, 9, 11, 12];
    const bpm = 108 + Math.floor(rnd() * 16);
    const q = 60 / bpm;
    const t0 = ctx.currentTime + 0.05;
    // melodia: passeia pelos graus da escala e fecha na tônica
    let grau = 0;
    const notas: [number, number][] = [];
    for (let i = 0; i < 16; i++) {
      grau = i === 15 ? 0 : i % 4 === 3 ? [0, 2, 4][Math.floor(rnd() * 3)] : Math.max(0, Math.min(7, grau + [-2, -1, 1, 2, 2][Math.floor(rnd() * 5)]));
      notas.push([maior[grau], i % 4 === 3 ? 1.6 : 0.9]);
    }
    notas.forEach(([st, dur], i) => {
      const t = t0 + i * q;
      this.metal(tom * 2 * Math.pow(2, st / 12), t, q * dur, 0.11);
      this.metal(tom * Math.pow(2, st / 12), t, q * dur, 0.07);
    });
    // marcha: bumbo nos tempos, caixa nos contratempos
    for (let i = 0; i < 32; i++) {
      const t = t0 + i * (q / 2);
      if (i % 2 === 0) this.bumbo(t);
      else this.caixa(t, 0.35);
    }
    for (const st of [0, 4, 7]) this.metal(tom * 2 * Math.pow(2, st / 12), t0 + 16 * q, q * 2.5, 0.09);
  }

  private metal(freq: number, t: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.mestre) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq * 2, t);
    f.frequency.linearRampToValueAtTime(freq * 5, t + 0.08);
    f.frequency.linearRampToValueAtTime(freq * 2.5, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.04);
    g.gain.setValueAtTime(vol * 0.8, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f).connect(g).connect(this.mestre);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  private bumbo(t: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.mestre) return;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.mestre);
    o.start(t);
    o.stop(t + 0.25);
  }
  private caixa(t: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.ruido || !this.mestre) return;
    const f = ctx.createBufferSource();
    f.buffer = this.ruido;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    f.connect(hp).connect(g).connect(this.mestre);
    f.start(t, Math.random() * 2);
    f.stop(t + 0.12);
  }

  /**
   * Canto da torcida ("olê, olê, olê, olê"): coro de vozes em "ô" (filtros de vogal) sobre palmas e surdo.
   * `tm` só muda o tom, para as duas torcidas não soarem iguais.
   */
  canto(tm: 0 | 1 = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.mestre || !this.ligado) return;
    const q = 0.36;
    const t0 = ctx.currentTime + 0.1;
    const base = tm === 0 ? 220 : 247;
    const melodia = [0, 0, 5, 5, 7, 7, 5, 3, 0, 0, 5, 5, 7, 7, 5, 3];
    melodia.forEach((st, i) => {
      for (const detune of [-14, 0, 12]) this.voz(base * Math.pow(2, st / 12), t0 + i * q, q * 0.9, 0.07, detune);
    });
    for (let i = 0; i < melodia.length * 2; i++) {
      const t = t0 + i * (q / 2);
      if (i % 2 === 0) this.bumbo(t);
      if (i % 4 === 2) this.caixa(t, 0.22); // palma
    }
  }
  private voz(freq: number, t: number, dur: number, vol: number, detune: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.mestre) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    o.detune.value = detune;
    // formantes do "ô"
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = 450;
    f1.Q.value = 5;
    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 900;
    f2.Q.value = 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.05);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f1).connect(g);
    o.connect(f2).connect(g);
    g.connect(this.mestre);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** Voz do narrador no gol ("GOOOOL do Fulano!") pela voz em português do aparelho. */
  grito(texto: string): void {
    if (!this.ligado || typeof speechSynthesis === 'undefined' || !vozLigada()) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto);
      u.lang = 'pt-BR';
      const voz = speechSynthesis.getVoices().find((v) => /pt[-_]BR/i.test(v.lang));
      if (voz) u.voice = voz;
      u.rate = 1.15;
      u.pitch = 1.35;
      // entra um instante depois da explosão da torcida
      setTimeout(() => speechSynthesis.speak(u), 350);
    } catch {
      /* sem voz neste aparelho */
    }
  }

  fechar(): void {
    this.hinoAtual?.pause();
    try {
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    } catch {
      /* sem voz */
    }
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
