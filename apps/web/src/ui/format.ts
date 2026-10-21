export function dinheiro(v: number | undefined | null, curto = true): string {
  if (v === undefined || v === null || Number.isNaN(v)) return '—';
  const neg = v < 0;
  const a = Math.abs(v);
  let s: string;
  if (!curto) s = 'R$ ' + Math.round(a).toLocaleString('pt-BR');
  else if (a >= 1e9) s = `R$ ${(a / 1e9).toFixed(2).replace('.', ',')} bi`;
  else if (a >= 1e6) s = `R$ ${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace('.', ',')} mi`;
  else if (a >= 1e3) s = `R$ ${Math.round(a / 1e3)} mil`;
  else s = `R$ ${Math.round(a)}`;
  return neg ? `−${s}` : s;
}

export function inteiro(v: number): string {
  return Math.round(v).toLocaleString('pt-BR');
}

export function pct(v: number): string {
  return `${Math.round(v)}%`;
}

export const NOME_POS: Record<string, string> = {
  GOL: 'Goleiro',
  ZAG: 'Zagueiro',
  LD: 'Lateral-direito',
  LE: 'Lateral-esquerdo',
  VOL: 'Volante',
  MC: 'Meio-campista',
  MEI: 'Meia',
  PD: 'Ponta-direita',
  PE: 'Ponta-esquerda',
  ATA: 'Atacante',
};

export const COR_POS: Record<string, string> = {
  GOL: '#ffd400',
  ZAG: '#7cc6ff',
  LD: '#7cc6ff',
  LE: '#7cc6ff',
  VOL: '#4fd18b',
  MC: '#4fd18b',
  MEI: '#4fd18b',
  PD: '#ff8f6b',
  PE: '#ff8f6b',
  ATA: '#ff6b4a',
};

export function corOvr(v: number): string {
  if (v >= 80) return '#ffd400';
  if (v >= 72) return '#4fd18b';
  if (v >= 64) return '#9be3b5';
  if (v >= 56) return '#c9d3c4';
  if (v >= 48) return '#ffb37a';
  return '#ff6b4a';
}

export const NOME_DIV: Record<string, string> = { A: 'Série A', B: 'Série B', C: 'Série C', D: 'Série D' };

export function plural(n: number, s: string, p?: string): string {
  return `${n} ${n === 1 ? s : (p ?? s + 's')}`;
}
