import type { MatchInput } from '@prancheta/engine';
import type { Quadro } from './coreografia';

/** Medidas do campo (metros) e a margem em volta, onde ficam as redes e a pista. */
export const W = 105;
export const H = 68;
export const M = 3.6;
export const ASPECTO = (H + 2 * M) / (W + 2 * M);

export interface Confete {
  x: number;
  y: number;
  vx: number;
  vy: number;
  cor: string;
  rot: number;
  vida: number;
}

/** Efeitos que o player controla: comemoração (confete), rede balançando e rastro da bola. */
export interface Efeitos {
  confete: Confete[];
  /** rede do gol balançando: lado (0 = gol da esquerda) e força 0–1 */
  rede: { lado: 0 | 1; forca: number } | null;
  rastro: [number, number][];
  foco?: string;
}

let cache: { chave: string; img: HTMLCanvasElement } | null = null;

/** Gramado com faixas de corte, linhas oficiais (área, meia-lua, marca do pênalti, escanteios) e pista em volta. */
function gramado(larg: number, dpr: number): HTMLCanvasElement {
  const chave = `${larg}:${dpr}`;
  if (cache?.chave === chave) return cache.img;
  const s = larg / (W + 2 * M);
  const alt = larg * ASPECTO;
  const cv = document.createElement('canvas');
  cv.width = Math.round(larg * dpr);
  cv.height = Math.round(alt * dpr);
  const ctx = cv.getContext('2d')!;
  ctx.scale(dpr, dpr);
  // pista
  ctx.fillStyle = '#14301f';
  ctx.fillRect(0, 0, larg, alt);
  ctx.translate(M * s, M * s);
  const fw = W * s;
  const fh = H * s;
  // faixas de corte (verticais) e um xadrez suave por cima
  const n = 14;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? '#1f7040' : '#237a47';
    ctx.fillRect((i * fw) / n, 0, fw / n + 1, fh);
  }
  ctx.globalAlpha = 0.05;
  for (let j = 0; j < 8; j++) {
    if (j % 2) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, (j * fh) / 8, fw, fh / 8);
  }
  ctx.globalAlpha = 1;
  // vinheta: luz de estádio no centro
  const luz = ctx.createRadialGradient(fw / 2, fh / 2, fh * 0.2, fw / 2, fh / 2, fw * 0.7);
  luz.addColorStop(0, 'rgba(255,255,230,0.07)');
  luz.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = luz;
  ctx.fillRect(0, 0, fw, fh);
  // linhas
  ctx.strokeStyle = 'rgba(255,255,255,.82)';
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = Math.max(1, s * 0.22);
  ctx.strokeRect(0, 0, fw, fh);
  ctx.beginPath();
  ctx.moveTo(fw / 2, 0);
  ctx.lineTo(fw / 2, fh);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(fw / 2, fh / 2, 9.15 * s, 0, Math.PI * 2);
  ctx.stroke();
  const ponto = (x: number, y: number, r = 0.35) => {
    ctx.beginPath();
    ctx.arc(x * s, y * s, Math.max(1.4, r * s), 0, Math.PI * 2);
    ctx.fill();
  };
  ponto(W / 2, H / 2);
  for (const lado of [0, 1] as const) {
    const x0 = lado ? W : 0;
    const d = lado ? -1 : 1;
    // grande área, pequena área, marca do pênalti e meia-lua
    ctx.strokeRect(Math.min(x0, x0 + d * 16.5) * s, (34 - 20.16) * s, 16.5 * s, 40.32 * s);
    ctx.strokeRect(Math.min(x0, x0 + d * 5.5) * s, (34 - 9.16) * s, 5.5 * s, 18.32 * s);
    ponto(x0 + d * 11, 34);
    ctx.beginPath();
    const ang = Math.acos(5.5 / 9.15);
    if (lado === 0) ctx.arc((x0 + 11) * s, 34 * s, 9.15 * s, -ang, ang);
    else ctx.arc((x0 - 11) * s, 34 * s, 9.15 * s, Math.PI - ang, Math.PI + ang);
    ctx.stroke();
    // escanteios
    for (const y of [0, H]) {
      ctx.beginPath();
      const a0 = lado === 0 ? (y === 0 ? 0 : -Math.PI / 2) : y === 0 ? Math.PI / 2 : Math.PI;
      ctx.arc(x0 * s, y * s, 1 * s, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }
  cache = { chave, img: cv };
  return cv;
}

/** Rede do gol (fora do campo), balançando depois de um gol. */
function rede(ctx: CanvasRenderingContext2D, s: number, lado: 0 | 1, forca: number) {
  const prof = 2.4;
  const x0 = lado ? W : 0;
  const d = lado ? 1 : -1;
  const y1 = 34 - 3.66;
  const y2 = 34 + 3.66;
  const onda = forca * 0.9;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,.08)';
  ctx.fillRect(Math.min(x0, x0 + d * prof) * s, y1 * s, prof * s, (y2 - y1) * s);
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 0.8;
  for (let k = 0; k <= 6; k++) {
    const xx = x0 + d * ((prof * k) / 6) + d * Math.sin(k + forca * 10) * onda;
    ctx.beginPath();
    ctx.moveTo(xx * s, y1 * s);
    ctx.lineTo(xx * s, y2 * s);
    ctx.stroke();
  }
  for (let k = 0; k <= 8; k++) {
    const yy = y1 + ((y2 - y1) * k) / 8;
    ctx.beginPath();
    ctx.moveTo(x0 * s, yy * s);
    ctx.lineTo((x0 + d * (prof + Math.sin(k * 1.7) * onda)) * s, yy * s);
    ctx.stroke();
  }
  // traves
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, s * 0.35);
  ctx.beginPath();
  ctx.moveTo(x0 * s, y1 * s);
  ctx.lineTo((x0 + d * prof) * s, y1 * s);
  ctx.lineTo((x0 + d * prof) * s, y2 * s);
  ctx.lineTo(x0 * s, y2 * s);
  ctx.stroke();
  ctx.restore();
}

function contraste(c: string): string {
  const h = c.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (x) => x + x) : h.slice(0, 6), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111111' : '#ffffff';
}

export function desenharCampo(ctx: CanvasRenderingContext2D, q: Quadro, larg: number, input: MatchInput, fx: Efeitos, dpr: number): void {
  const s = larg / (W + 2 * M);
  const alt = larg * ASPECTO;
  ctx.clearRect(0, 0, larg, alt);
  ctx.drawImage(gramado(larg, dpr), 0, 0, larg, alt);
  ctx.save();
  ctx.translate(M * s, M * s);
  rede(ctx, s, 0, fx.rede?.lado === 0 ? fx.rede.forca : 0);
  rede(ctx, s, 1, fx.rede?.lado === 1 ? fx.rede.forca : 0);

  // cores dos uniformes (o visitante troca para a segunda cor se for igual)
  const cores: [string, string][] = [input.casa.cores, input.fora.cores];
  if (cores[0][0].toLowerCase() === cores[1][0].toLowerCase()) cores[1] = [cores[1][1], cores[1][0]];
  const r = Math.max(5, s * 1.5);
  // sombras primeiro (todos), depois os jogadores
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  for (const j of q.jogadores) {
    ctx.beginPath();
    ctx.ellipse(j.x * s + r * 0.25, j.y * s + r * 0.55, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const j of q.jogadores) {
    const [c1, c2] = cores[j.tm];
    const corpo = j.gk ? (j.tm === 0 ? '#2b2b2b' : '#e9e2c8') : c1;
    const borda = j.gk ? '#ffd400' : c2;
    const cx = j.x * s;
    const cy = j.y * s;
    if (j.id === q.portador) {
      // brilho em volta de quem está com a bola
      const g = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 2.1);
      g.addColorStop(0, 'rgba(255,212,0,.45)');
      g.addColorStop(1, 'rgba(255,212,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = corpo;
    ctx.fill();
    // faixa da camisa com a segunda cor
    ctx.save();
    ctx.clip();
    ctx.fillStyle = borda;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(cx - r, cy + r * 0.45, r * 2, r * 0.6);
    ctx.restore();
    ctx.lineWidth = j.id === q.portador ? 2.4 : 1.4;
    ctx.strokeStyle = j.id === q.portador ? '#a3e635' : 'rgba(0,0,0,.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    if (r >= 6.5) {
      ctx.fillStyle = contraste(corpo);
      ctx.font = `800 ${Math.round(r * 1.0)}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(j.num), cx, cy - r * 0.08);
    }
  }
  // atleta da carreira de jogador: anel canário e nome sempre visível
  const fj = fx.foco ? q.jogadores.find((j) => j.id === fx.foco) : undefined;
  if (fj) {
    ctx.beginPath();
    ctx.arc(fj.x * s, fj.y * s, r * 1.7, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2, s * 0.35);
    ctx.strokeStyle = '#a3e635';
    ctx.stroke();
    if (fj.id !== q.portador) etiqueta(ctx, fj.nome, fj.x * s, fj.y * s + r + s * 2.2, s, '#a3e635', '#0b0614');
  }
  // nome de quem está com a bola
  const pj = q.jogadores.find((j) => j.id === q.portador);
  if (pj) etiqueta(ctx, pj.nome, pj.x * s, pj.y * s - r - s * 1.9, s, 'rgba(0,0,0,.7)', '#ffffff');

  // rastro e bola (com altura: sombra afastada e bola maior quando sobe)
  const [bx, by, bz] = q.bola;
  if (fx.rastro.length > 1) {
    ctx.lineCap = 'round';
    for (let k = 1; k < fx.rastro.length; k++) {
      const a = fx.rastro[k - 1];
      const b = fx.rastro[k];
      ctx.strokeStyle = `rgba(255,255,255,${(0.35 * k) / fx.rastro.length})`;
      ctx.lineWidth = Math.max(1, s * 0.5 * (k / fx.rastro.length));
      ctx.beginPath();
      ctx.moveTo(a[0] * s, a[1] * s);
      ctx.lineTo(b[0] * s, b[1] * s);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.ellipse(bx * s + bz * s * 0.35, by * s + bz * s * 0.55, Math.max(2.4, s * 0.6), Math.max(1.6, s * 0.38), 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.fill();
  const rb = Math.max(3, s * (0.62 + bz * 0.06));
  const yb = by * s - bz * s * 0.6;
  ctx.beginPath();
  ctx.arc(bx * s, yb, rb, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#1a1a1a';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bx * s, yb, rb * 0.38, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1a1a';
  ctx.fill();

  // confete da comemoração
  for (const c of fx.confete) {
    ctx.save();
    ctx.translate(c.x * s, c.y * s);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.min(1, c.vida);
    ctx.fillStyle = c.cor;
    ctx.fillRect(-s * 0.45, -s * 0.2, s * 0.9, s * 0.4);
    ctx.restore();
  }
  ctx.restore();
}

function etiqueta(ctx: CanvasRenderingContext2D, txt: string, x: number, y: number, s: number, fundo: string, cor: string) {
  ctx.font = `700 ${Math.max(10, Math.round(s * 1.6))}px Inter, sans-serif`;
  const w = ctx.measureText(txt).width + 10;
  const h = Math.max(14, s * 2.4);
  ctx.fillStyle = fundo;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = cor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, x, y + 0.5);
}

/** Atualiza confete e rede (dt em segundos reais). */
export function animarEfeitos(fx: Efeitos, dt: number): void {
  for (const c of fx.confete) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 6 * dt;
    c.vx *= 0.99;
    c.rot += dt * 6;
    c.vida -= dt * 0.45;
  }
  fx.confete = fx.confete.filter((c) => c.vida > 0 && c.y < H + 6);
  if (fx.rede) {
    fx.rede.forca -= dt * 0.9;
    if (fx.rede.forca <= 0) fx.rede = null;
  }
}

/** Explosão de confete nas cores do time, saindo do gol. */
export function soltarConfete(fx: Efeitos, lado: 0 | 1, cores: [string, string]): void {
  const x0 = lado ? W - 2 : 2;
  for (let i = 0; i < 90; i++) {
    const ang = (lado ? Math.PI : 0) + (Math.random() - 0.5) * 1.8;
    const v = 10 + Math.random() * 22;
    fx.confete.push({ x: x0, y: 34 + (Math.random() - 0.5) * 8, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 8, cor: i % 3 === 2 ? '#a3e635' : cores[i % 2], rot: Math.random() * 6, vida: 1.4 + Math.random() });
  }
  fx.rede = { lado, forca: 1 };
}
