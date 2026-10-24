import type { Formacao, Papel, Pos, Tatica } from '../types';

export interface Slot {
  pos: Pos;
  /** âncora no referencial do time: x 0 (própria meta) → 105 (meta adversária); y 0 (esquerda) → 68 (direita) */
  x: number;
  y: number;
}

/**
 * Função pela zona do campo (referencial do time: x 0 = própria meta → 105; y 0 = esquerda → 68).
 * Faixas de profundidade: defesa, volância, meio, meia e ataque; pelos lados viram laterais e pontas.
 */
export function posDaZona(x: number, y: number): Pos {
  const lado = y < 15 ? 'E' : y > 53 ? 'D' : null;
  if (x < 33) return lado === 'E' ? 'LE' : lado === 'D' ? 'LD' : 'ZAG';
  if (x < 46) return lado === 'E' ? 'LE' : lado === 'D' ? 'LD' : 'VOL';
  if (x < 62) return lado === 'E' ? 'PE' : lado === 'D' ? 'PD' : 'MC';
  if (x < 77) return lado === 'E' ? 'PE' : lado === 'D' ? 'PD' : 'MEI';
  return y < 17 ? 'PE' : y > 51 ? 'PD' : 'ATA';
}

/** Âncoras do time: as posições livres da tática ou as da formação. */
export function slotsDe(t: Pick<Tatica, 'formacao' | 'posicoes'>): Slot[] {
  // normaliza também o que já estava salvo (limites de campo mudaram depois de algumas táticas serem gravadas)
  return (t.posicoes && t.posicoes.length === FORMACOES[t.formacao].length && normalizarPosicoes(t.posicoes)) || FORMACOES[t.formacao];
}

/** Profundidade máxima das posições livres: a do centroavante das formações (ninguém mora na pequena área). */
export const X_MAX_POSICAO = 86;

/** Valida posições vindas da interface: 11 vagas, goleiro fixo no gol, dentro do campo e função pela zona. */
export function normalizarPosicoes(lista: unknown): Slot[] | undefined {
  if (!Array.isArray(lista) || lista.length !== 11) return undefined;
  return lista.map((p, i) => {
    if (i === 0) return { pos: 'GOL' as Pos, x: 4, y: 34 };
    const x = Math.min(X_MAX_POSICAO, Math.max(14, Number((p as Slot)?.x) || 50));
    const y = Math.min(65, Math.max(3, Number((p as Slot)?.y) || 34));
    const xr = Math.round(x * 10) / 10;
    const yr = Math.round(y * 10) / 10;
    return { pos: posDaZona(xr, yr), x: xr, y: yr };
  });
}

/** Desenho sem a bola vindo da interface: 11 pontos, goleiro no gol, dentro do campo. */
export function normalizarSemBola(lista: unknown): { x: number; y: number }[] | undefined {
  if (!Array.isArray(lista) || lista.length !== 11) return undefined;
  return lista.map((p, i) => {
    if (i === 0) return { x: 4, y: 34 };
    const x = Math.min(80, Math.max(8, Number((p as Slot)?.x) || 30));
    const y = Math.min(65, Math.max(3, Number((p as Slot)?.y) || 34));
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  });
}

const B4: Slot[] = [
  { pos: 'GOL', x: 4, y: 34 },
  { pos: 'LE', x: 28, y: 9 },
  { pos: 'ZAG', x: 21, y: 26 },
  { pos: 'ZAG', x: 21, y: 42 },
  { pos: 'LD', x: 28, y: 59 },
];

export const FORMACOES: Record<Formacao, Slot[]> = {
  '4-4-2': [
    ...B4,
    { pos: 'PE', x: 56, y: 10 },
    { pos: 'MC', x: 49, y: 27 },
    { pos: 'MC', x: 49, y: 41 },
    { pos: 'PD', x: 56, y: 58 },
    { pos: 'ATA', x: 78, y: 28 },
    { pos: 'ATA', x: 78, y: 40 },
  ],
  '4-3-3': [
    ...B4,
    { pos: 'MC', x: 52, y: 22 },
    { pos: 'VOL', x: 40, y: 34 },
    { pos: 'MC', x: 52, y: 46 },
    { pos: 'PE', x: 78, y: 11 },
    { pos: 'ATA', x: 84, y: 34 },
    { pos: 'PD', x: 78, y: 57 },
  ],
  '4-2-3-1': [
    ...B4,
    { pos: 'VOL', x: 42, y: 26 },
    { pos: 'VOL', x: 42, y: 42 },
    { pos: 'PE', x: 68, y: 12 },
    { pos: 'MEI', x: 66, y: 34 },
    { pos: 'PD', x: 68, y: 56 },
    { pos: 'ATA', x: 85, y: 34 },
  ],
  '3-5-2': [
    { pos: 'GOL', x: 4, y: 34 },
    { pos: 'ZAG', x: 22, y: 18 },
    { pos: 'ZAG', x: 19, y: 34 },
    { pos: 'ZAG', x: 22, y: 50 },
    { pos: 'LE', x: 52, y: 7 },
    { pos: 'MC', x: 55, y: 24 },
    { pos: 'VOL', x: 42, y: 34 },
    { pos: 'MC', x: 55, y: 44 },
    { pos: 'LD', x: 52, y: 61 },
    { pos: 'ATA', x: 80, y: 27 },
    { pos: 'ATA', x: 80, y: 41 },
  ],
  '5-3-2': [
    { pos: 'GOL', x: 4, y: 34 },
    { pos: 'LE', x: 32, y: 7 },
    { pos: 'ZAG', x: 20, y: 20 },
    { pos: 'ZAG', x: 18, y: 34 },
    { pos: 'ZAG', x: 20, y: 48 },
    { pos: 'LD', x: 32, y: 61 },
    { pos: 'MC', x: 48, y: 22 },
    { pos: 'VOL', x: 44, y: 34 },
    { pos: 'MC', x: 48, y: 46 },
    { pos: 'ATA', x: 78, y: 28 },
    { pos: 'ATA', x: 78, y: 40 },
  ],
  '4-1-4-1': [
    ...B4,
    { pos: 'VOL', x: 38, y: 34 },
    { pos: 'PE', x: 62, y: 10 },
    { pos: 'MC', x: 56, y: 26 },
    { pos: 'MC', x: 56, y: 42 },
    { pos: 'PD', x: 62, y: 58 },
    { pos: 'ATA', x: 84, y: 34 },
  ],
  '3-4-3': [
    { pos: 'GOL', x: 4, y: 34 },
    { pos: 'ZAG', x: 22, y: 18 },
    { pos: 'ZAG', x: 19, y: 34 },
    { pos: 'ZAG', x: 22, y: 50 },
    { pos: 'LE', x: 50, y: 8 },
    { pos: 'MC', x: 48, y: 28 },
    { pos: 'MC', x: 48, y: 40 },
    { pos: 'LD', x: 50, y: 60 },
    { pos: 'PE', x: 78, y: 14 },
    { pos: 'ATA', x: 84, y: 34 },
    { pos: 'PD', x: 78, y: 54 },
  ],
  '4-5-1': [
    ...B4,
    { pos: 'PE', x: 58, y: 10 },
    { pos: 'MC', x: 50, y: 24 },
    { pos: 'VOL', x: 44, y: 34 },
    { pos: 'MC', x: 50, y: 44 },
    { pos: 'PD', x: 58, y: 58 },
    { pos: 'ATA', x: 80, y: 34 },
  ],
  '4-4-2L': [
    ...B4,
    { pos: 'VOL', x: 40, y: 34 },
    { pos: 'MC', x: 52, y: 20 },
    { pos: 'MC', x: 52, y: 48 },
    { pos: 'MEI', x: 64, y: 34 },
    { pos: 'ATA', x: 80, y: 27 },
    { pos: 'ATA', x: 80, y: 41 },
  ],
};

export const NOMES_FORMACAO: Record<Formacao, string> = {
  '4-4-2': '4-4-2',
  '4-3-3': '4-3-3',
  '4-2-3-1': '4-2-3-1',
  '3-5-2': '3-5-2',
  '5-3-2': '5-3-2',
  '4-1-4-1': '4-1-4-1',
  '3-4-3': '3-4-3',
  '4-5-1': '4-5-1',
  '4-4-2L': '4-4-2 losango',
};

export const PAPEIS_POR_POS: Record<Pos, Papel[]> = {
  GOL: ['padrao', 'goleiro_libero'],
  ZAG: ['padrao', 'zagueiro_saida'],
  LD: ['padrao', 'lateral_apoio', 'lateral_defensivo'],
  LE: ['padrao', 'lateral_apoio', 'lateral_defensivo'],
  VOL: ['padrao', 'volante_destruidor', 'volante_armador', 'box_to_box'],
  MC: ['padrao', 'box_to_box', 'meia_armador', 'volante_armador'],
  MEI: ['padrao', 'meia_armador', 'meia_atacante', 'falso_9'],
  PD: ['padrao', 'ponta_aberto', 'ponta_invertido'],
  PE: ['padrao', 'ponta_aberto', 'ponta_invertido'],
  ATA: ['padrao', 'centroavante_area', 'falso_9', 'pivo'],
};

export const NOMES_PAPEL: Record<Papel, string> = {
  padrao: 'Padrão',
  goleiro_libero: 'Goleiro-líbero',
  zagueiro_saida: 'Zagueiro construtor',
  lateral_apoio: 'Lateral de apoio',
  lateral_defensivo: 'Lateral defensivo',
  volante_destruidor: 'Volante marcador',
  volante_armador: 'Volante armador',
  box_to_box: 'Box-to-box',
  meia_armador: 'Armador',
  meia_atacante: 'Meia atacante',
  ponta_aberto: 'Ponta aberto',
  ponta_invertido: 'Ponta invertido',
  centroavante_area: 'Centroavante de área',
  falso_9: 'Falso 9',
  pivo: 'Pivô',
};

export function taticaPadrao(formacao: Formacao = '4-3-3', mentalidade: Tatica['mentalidade'] = 3): Tatica {
  return {
    formacao,
    mentalidade,
    linha: 2,
    pressao: 2,
    ritmo: 2,
    largura: 2,
    passe: 2,
    contraAtaque: false,
    bolaParada: 'area',
    marcacao: 'zona',
    papeis: FORMACOES[formacao].map(() => 'padrao'),
    subsAuto: true,
  };
}
