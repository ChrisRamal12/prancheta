/**
 * Assets procedurais (fallback quando não há imagem real em /assets-local).
 * Escudos e rostos SVG gerados de forma determinística pelo id.
 */

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

function pick<T>(arr: readonly T[], h: number, salt: number): T {
  return arr[((h >>> (salt % 24)) ^ (salt * 2654435761)) % arr.length >>> 0] ?? arr[0];
}

function luminancia(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function corTexto(fundo: string): string {
  return luminancia(fundo) > 0.6 ? '#111111' : '#ffffff';
}

const ESCUDOS = [
  // clássico
  'M50 4 L92 14 L92 52 C92 76 72 92 50 98 C28 92 8 76 8 52 L8 14 Z',
  // redondo
  'M50 4 A46 46 0 1 1 49.9 4 Z',
  // francês
  'M10 6 L90 6 L90 60 C90 82 70 94 50 98 C30 94 10 82 10 60 Z',
  // moderno
  'M14 6 L86 6 L94 20 L86 70 L50 98 L14 70 L6 20 Z',
  // pontudo
  'M8 8 L92 8 L92 40 C92 70 50 98 50 98 C50 98 8 70 8 40 Z',
];

/** Escudo SVG para um clube. */
export function escudoSVG(id: string, cores: string[], sigla: string): string {
  const h = hash(id);
  const c1 = cores[0] ?? '#1d6b3a';
  let c2 = cores[1] ?? '#ffffff';
  if (c2.toLowerCase() === c1.toLowerCase()) c2 = luminancia(c1) > 0.5 ? '#111111' : '#ffffff';
  const c3 = cores[2] ?? c2;
  const forma = pick(ESCUDOS, h, 1);
  const padrao = h % 7;
  const cid = `c${h.toString(36)}`;
  let fundo = '';
  switch (padrao) {
    case 0:
      fundo = `<rect width="100" height="100" fill="${c1}"/>`;
      break;
    case 1: // listras verticais
      fundo = `<rect width="100" height="100" fill="${c1}"/>` + [0, 1, 2, 3, 4].map((i) => (i % 2 ? `<rect x="${i * 20}" width="20" height="100" fill="${c2}"/>` : '')).join('');
      break;
    case 2: // faixa horizontal
      fundo = `<rect width="100" height="100" fill="${c1}"/><rect y="38" width="100" height="24" fill="${c2}"/>`;
      break;
    case 3: // faixa diagonal
      fundo = `<rect width="100" height="100" fill="${c1}"/><path d="M-10 30 L30 -10 L110 70 L70 110 Z" fill="${c2}"/>`;
      break;
    case 4: // esquartelado
      fundo = `<rect width="100" height="100" fill="${c1}"/><rect width="50" height="50" fill="${c2}"/><rect x="50" y="50" width="50" height="50" fill="${c2}"/>`;
      break;
    case 5: // chevron
      fundo = `<rect width="100" height="100" fill="${c1}"/><path d="M0 40 L50 70 L100 40 L100 58 L50 88 L0 58 Z" fill="${c2}"/>`;
      break;
    default: // metade
      fundo = `<rect width="100" height="100" fill="${c1}"/><rect x="50" width="50" height="100" fill="${c2}"/>`;
  }
  const txtCor = padrao === 0 ? corTexto(c1) : corTexto(c1) === corTexto(c2) ? corTexto(c1) : '#ffffff';
  const sombra = txtCor === '#ffffff' ? '#000000' : '#ffffff';
  const estrela = h % 3 === 0 ? `<path d="M50 14 l3 7 7 .5 -5.5 4.5 2 7 -6.5 -4 -6.5 4 2 -7 -5.5 -4.5 7 -.5z" fill="${c3 === c1 ? c2 : c3}" stroke="${sombra}" stroke-width=".6"/>` : '';
  const s = sigla.slice(0, 3).toUpperCase();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="${cid}"><path d="${forma}"/></clipPath></defs><g clip-path="url(#${cid})">${fundo}</g><path d="${forma}" fill="none" stroke="${c2 === '#ffffff' ? '#0a0a0a' : '#ffffff'}" stroke-width="4"/><path d="${forma}" fill="none" stroke="${c1}" stroke-width="1.5" transform="translate(50 50) scale(.9) translate(-50 -50)"/>${estrela}<text x="50" y="${h % 3 === 0 ? 66 : 60}" text-anchor="middle" font-family="'Barlow Condensed','Arial Narrow',sans-serif" font-weight="800" font-size="${s.length > 2 ? 28 : 34}" fill="${txtCor}" stroke="${sombra}" stroke-width="1.2" paint-order="stroke">${s}</text></svg>`;
}

const PELES = ['#f6d3b3', '#eac09a', '#d9a47a', '#c68a5f', '#a86e47', '#8a5634', '#6b3f22', '#4e2c17'];
const CABELOS = ['#1b1b1b', '#2e1d12', '#4a2d17', '#6b4423', '#a0703a', '#d8b06a', '#e8d6a8', '#8c8c8c', '#b23a1e'];

/** Rosto montado no editor (carreira de jogador): pele, cor e estilo do cabelo, barba e boca. */
export interface Face {
  p: number;
  c: number;
  e: number;
  b: number;
  m: number;
}
export const OPCOES_FACE = { p: PELES.length, c: CABELOS.length, e: 6, b: 4, m: 3 } as const;
export const NOMES_ESTILO_CABELO = ['Curto', 'Raspado', 'Topete', 'Cacheado', 'Longo', 'Careca'];
export const NOMES_BARBA = ['Sem barba', 'Barba cheia', 'Cavanhaque', 'Sem barba (2)'];
export const NOMES_BOCA = ['Sorriso', 'Sério', 'Sorrisão'];
export { PELES, CABELOS };

export function faceId(f: Face): string {
  return `face:p${f.p}c${f.c}e${f.e}b${f.b}m${f.m}`;
}
export function lerFace(id: string): Face | null {
  const m = /^face:p(\d)c(\d)e(\d)b(\d)m(\d)$/.exec(id);
  if (!m) return null;
  const [p, c, e, b, mm] = m.slice(1).map(Number);
  return { p: Math.min(p, PELES.length - 1), c: Math.min(c, CABELOS.length - 1), e: Math.min(e, 5), b: Math.min(b, 3), m: Math.min(mm, 2) };
}

/** Rosto SVG para um jogador (estilo ilustrado, determinístico; "face:…" usa o rosto montado no editor). */
export function rostoSVG(id: string, corCamisa = '#1d6b3a', corDetalhe = '#ffffff', nac = 'BRA'): string {
  const h = hash(id);
  const h2 = hash(id + 'b');
  const face = id.startsWith('face:') ? lerFace(id) : null;
  // nacionalidade influencia levemente o tom de pele (distribuição ampla)
  const viesNac: Record<string, number> = { BRA: 3, ARG: 1, URU: 1, ESP: 1, POR: 1, FRA: 3, ENG: 1, GER: 0, SEN: 6, CIV: 6, GHA: 6, NGA: 6, CMR: 6, COD: 6, MAR: 3, JPN: 1, KOR: 1, COL: 3 };
  const base = viesNac[nac] ?? 2;
  const idxPele = face ? face.p : Math.max(0, Math.min(PELES.length - 1, base + ((h % 5) - 2)));
  const pele = PELES[idxPele];
  const cabelo = face ? CABELOS[face.c] : idxPele >= 5 ? pick(CABELOS.slice(0, 3), h2, 3) : pick(CABELOS, h2, 5);
  const estiloCabelo = face ? face.e : h2 % 6;
  const barba = face ? face.b : (h >>> 7) % 4;
  const olhosY = face ? 48 : 47 + ((h >>> 3) % 3);
  const boca = face ? face.m : (h >>> 11) % 3;
  let cab = '';
  switch (estiloCabelo) {
    case 0: // curto
      cab = `<path d="M28 40 C28 22 72 22 72 40 C66 32 34 32 28 40 Z" fill="${cabelo}"/>`;
      break;
    case 1: // raspado
      cab = `<path d="M30 38 C32 26 68 26 70 38 C64 33 36 33 30 38 Z" fill="${cabelo}" opacity=".55"/>`;
      break;
    case 2: // topete
      cab = `<path d="M27 42 C24 18 70 14 74 38 C66 26 52 30 44 26 C40 32 32 34 27 42 Z" fill="${cabelo}"/>`;
      break;
    case 3: // cacheado
      cab = `<g fill="${cabelo}">${[30, 38, 46, 54, 62, 70].map((x, i) => `<circle cx="${x}" cy="${30 - (i % 2) * 3}" r="7"/>`).join('')}<circle cx="27" cy="38" r="6"/><circle cx="73" cy="38" r="6"/></g>`;
      break;
    case 4: // longo
      cab = `<path d="M26 44 C22 18 78 18 74 44 L76 62 C72 50 70 40 66 34 C56 30 44 30 34 34 C30 40 28 50 24 62 Z" fill="${cabelo}"/>`;
      break;
    default: // careca
      cab = '';
  }
  const barbaSvg =
    barba === 1
      ? `<path d="M34 56 C36 74 64 74 66 56 C62 66 38 66 34 56 Z" fill="${cabelo}" opacity=".8"/>`
      : barba === 2
        ? `<path d="M40 63 C44 68 56 68 60 63 C56 65 44 65 40 63 Z" fill="${cabelo}" opacity=".9"/>`
        : '';
  const bocaSvg =
    boca === 0
      ? `<path d="M43 62 Q50 66 57 62" stroke="#5a2a1c" stroke-width="2" fill="none" stroke-linecap="round"/>`
      : boca === 1
        ? `<path d="M44 63 L56 63" stroke="#5a2a1c" stroke-width="2" stroke-linecap="round"/>`
        : `<path d="M43 61 Q50 67 57 61 Q50 64 43 61 Z" fill="#7a2e22"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#0f2a1c"/><path d="M14 100 C16 80 30 74 50 74 C70 74 84 80 86 100 Z" fill="${corCamisa}"/><path d="M40 75 L50 86 L60 75" stroke="${corDetalhe}" stroke-width="3" fill="none"/><rect x="43" y="62" width="14" height="14" rx="5" fill="${pele}"/><ellipse cx="50" cy="48" rx="21" ry="24" fill="${pele}"/><ellipse cx="29" cy="50" rx="3.5" ry="5" fill="${pele}"/><ellipse cx="71" cy="50" rx="3.5" ry="5" fill="${pele}"/>${cab}<ellipse cx="42" cy="${olhosY}" rx="2.6" ry="2.2" fill="#1a1a1a"/><ellipse cx="58" cy="${olhosY}" rx="2.6" ry="2.2" fill="#1a1a1a"/><path d="M37 ${olhosY - 6} L46 ${olhosY - 7}" stroke="${cabelo}" stroke-width="2.4" stroke-linecap="round"/><path d="M54 ${olhosY - 7} L63 ${olhosY - 6}" stroke="${cabelo}" stroke-width="2.4" stroke-linecap="round"/><path d="M50 ${olhosY + 2} L48 ${olhosY + 9} L52 ${olhosY + 9}" stroke="#00000033" stroke-width="1.6" fill="none"/>${barbaSvg}${bocaSvg}</svg>`;
}

/** Bandeira simplificada (duas faixas com as cores da seleção). */
export function bandeiraSVG(cores: [string, string], sigla: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><rect width="60" height="40" fill="${cores[0]}"/><rect y="26" width="60" height="14" fill="${cores[1]}"/><text x="30" y="24" text-anchor="middle" font-family="'Barlow Condensed',sans-serif" font-weight="800" font-size="16" fill="${corTexto(cores[0])}">${sigla}</text></svg>`;
}

export function svgDataUri(svg: string): string {
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
