/**
 * Sons do leilão sintetizados no navegador (sem arquivos): o tique do relógio (mais agudo nos 3 últimos
 * segundos), o lance de outro técnico, o seu lance e o martelo do "vendido". O navegador só deixa tocar
 * depois de um toque na página; antes disso os sons são ignorados em silêncio.
 */
export class SomLeilao {
  private ctx: AudioContext | null = null;
  private mestre: GainNode | null = null;
  ligado: boolean;

  /** `chave`: onde lembrar se o som está ligado (null = não lembra). */
  constructor(
    private readonly chave: string | null,
    padrao: boolean,
  ) {
    this.ligado = padrao;
    if (chave) {
      try {
        const v = localStorage.getItem(chave);
        if (v !== null) this.ligado = v === '1';
      } catch {
        /* sem armazenamento */
      }
    }
  }

  /** Cria (ou retoma) o áudio. Chame num toque do usuário. */
  destravar(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.mestre = this.ctx.createGain();
      this.mestre.gain.value = 0.5;
      this.mestre.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  alternar(): boolean {
    this.ligado = !this.ligado;
    if (this.ligado) this.destravar();
    if (this.chave) {
      try {
        localStorage.setItem(this.chave, this.ligado ? '1' : '0');
      } catch {
        /* sem armazenamento */
      }
    }
    return this.ligado;
  }

  private pronto(): AudioContext | null {
    if (!this.ligado || !this.ctx || !this.mestre || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /** Um tom curto com envelope (ataque rápido, queda exponencial). */
  private tom(freq: number, inicio: number, dur: number, vol: number, tipo: OscillatorType = 'sine', ate?: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(freq, inicio);
    if (ate) o.frequency.exponentialRampToValueAtTime(ate, inicio + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, inicio);
    g.gain.exponentialRampToValueAtTime(vol, inicio + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, inicio + dur);
    o.connect(g).connect(this.mestre!);
    o.start(inicio);
    o.stop(inicio + dur + 0.02);
  }

  /** Tique do relógio a cada segundo; nos últimos segundos fica mais agudo e mais forte. */
  tique(urgente: boolean): void {
    const ctx = this.pronto();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (urgente) {
      this.tom(1320, t, 0.09, 0.32, 'square');
      this.tom(1320, t + 0.12, 0.06, 0.18, 'square');
    } else this.tom(880, t, 0.05, 0.16, 'triangle');
  }

  /** Lance de outro técnico: dois toques descendo (alerta). */
  lanceOutro(): void {
    const ctx = this.pronto();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tom(784, t, 0.16, 0.35, 'sawtooth');
    this.tom(523, t + 0.13, 0.22, 0.32, 'sawtooth');
  }

  /** O seu lance: arpejo subindo, brilhante (moeda). */
  lanceMeu(): void {
    const ctx = this.pronto();
    if (!ctx) return;
    const t = ctx.currentTime;
    [988, 1319, 1976].forEach((f, i) => this.tom(f, t + i * 0.07, 0.28, 0.3, 'triangle'));
  }

  /** Martelo do "vendido": batida grave e um sino. */
  martelo(meu: boolean): void {
    const ctx = this.pronto();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tom(180, t, 0.25, 0.7, 'sine', 50);
    this.tom(meu ? 1568 : 659, t + 0.05, meu ? 0.9 : 0.5, 0.22, 'triangle');
    if (meu) this.tom(2093, t + 0.18, 0.8, 0.16, 'triangle');
  }
}
