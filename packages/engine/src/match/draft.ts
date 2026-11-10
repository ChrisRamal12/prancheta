import type { Formacao, Pos, Tatica, WorldState } from '../types';
import type { MatchPlayer, TeamSheet } from './types';
import { FORMACOES, taticaPadrao } from './formations';
import { fatorPosicao, ratingAt } from '../player/attributes';
import { ageAt } from '../core/date';
import { rngFor, type Rng } from '../core/rng';

/**
 * Draft do X1: os dois técnicos montam o time escolhendo jogadores de um banco comum, um de cada vez
 * (ordem serpente: A, B, B, A, A, B…). Na vez de cada um abre um pacote de figurinhas com 5 cartas
 * das posições que ele ainda precisa; ele pega uma, e as outras voltam para o banco.
 * Quem conduz é o aparelho do anfitrião (o convidado só vê o estado e manda a escolha).
 */
export type ModoDraft = 'mundial' | 'brasileirao';

/** Carta de um jogador (o necessário para mostrar e para jogar a partida). */
export interface CartaDraft {
  id: string;
  nome: string;
  pos: Pos;
  posSec: Pos[];
  ovr: number;
  nac: string;
  clube: string;
  idade: number;
  asset: string;
  a: number[];
  temp: number;
  pres: number;
}

export type Raridade = 'lenda' | 'ouro' | 'prata' | 'bronze';

export interface EscolhaDraft {
  carta: CartaDraft;
  /** índice da vaga na formação (titular) ou -1 (reserva) */
  vaga: number;
}

export interface EstadoDraft {
  modo: ModoDraft;
  formacoes: [Formacao, Formacao];
  /** escolha atual (0-based) */
  rodada: number;
  total: number;
  /** de quem é a vez */
  vez: 0 | 1;
  pacote: (CartaDraft & { raridade: Raridade })[];
  escolhas: [EscolhaDraft[], EscolhaDraft[]];
  fim: boolean;
}

export const DRAFT_TITULARES = 11;
export const DRAFT_RESERVAS = 2;
export const DRAFT_POR_TIME = DRAFT_TITULARES + DRAFT_RESERVAS;
const CARTAS_POR_PACOTE = 5;

/** Banco de jogadores reais do modo (sem base e aposentados; os gerados só entram se faltar jogador real). */
/** `divisoes`: no Brasileirão, de quais séries vêm os jogadores (o X1 usa só a A; o leilão, A e B). */
export function poolDraft(w: WorldState, modo: ModoDraft, comGerados = false, divisoes: string[] = ['A']): CartaDraft[] {
  const clubesA = modo === 'brasileirao' ? new Set(Object.values(w.clubs).filter((c) => c.pais === 'BRA' && !!c.divisao && divisoes.includes(c.divisao)).map((c) => c.id)) : null;
  const out: CartaDraft[] = [];
  for (const p of Object.values(w.players)) {
    if (p.aposentado || (p.gerado && !comGerados) || p.base || !p.clube) continue;
    if (clubesA && !clubesA.has(p.clube)) continue;
    const ovr = Math.round(ratingAt(p.a, p.pos));
    if (!clubesA && ovr < 62) continue; // no mundial, só quem tem nível para um X1 de verdade
    out.push({ id: p.id, nome: p.apelido, pos: p.pos, posSec: p.posSec, ovr, nac: p.nac, clube: w.clubs[p.clube]?.curto ?? '', idade: ageAt(p.nasc, w.dia), asset: p.asset, a: p.a.map((x) => Math.round(x * 10) / 10), temp: p.pers.temp, pres: p.pers.pres });
  }
  // mundo sem dados reais (ou modo com poucos): completa com os gerados
  if (out.length < 200 && !comGerados) return poolDraft(w, modo, true, divisoes);
  return out.sort((x, y) => y.ovr - x.ovr || (x.id < y.id ? -1 : 1));
}

/** Ordem serpente: A, B, B, A, A, B, B… */
export function vezDaRodada(r: number): 0 | 1 {
  return ((r + 1) >> 1) % 2 === 0 ? 0 : 1;
}

/** Raridade pela posição da carta no banco (lenda: top 3%, ouro: top 15%, prata: top 45%). */
function cortes(pool: CartaDraft[]): [number, number, number] {
  const n = pool.length;
  const ovrEm = (f: number) => pool[Math.min(n - 1, Math.floor(n * f))]?.ovr ?? 0;
  return [ovrEm(0.03), ovrEm(0.15), ovrEm(0.45)];
}

export function raridade(ovr: number, c: [number, number, number]): Raridade {
  return ovr >= c[0] ? 'lenda' : ovr >= c[1] ? 'ouro' : ovr >= c[2] ? 'prata' : 'bronze';
}

/** Vagas de titular ainda abertas de um time (índices da formação). */
function vagasAbertas(e: EstadoDraft, lado: 0 | 1): number[] {
  const slots = FORMACOES[e.formacoes[lado]];
  const ocupadas = new Set(e.escolhas[lado].map((x) => x.vaga));
  return slots.map((_, i) => i).filter((i) => !ocupadas.has(i));
}

export class DraftX1 {
  estado: EstadoDraft;
  private usados = new Set<string>();
  private cortes: [number, number, number];

  constructor(
    private pool: CartaDraft[],
    modo: ModoDraft,
    formacoes: [Formacao, Formacao],
    private seed: string,
  ) {
    this.cortes = cortes(pool);
    this.estado = { modo, formacoes, rodada: 0, total: DRAFT_POR_TIME * 2, vez: 0, pacote: [], escolhas: [[], []], fim: false };
    this.abrir();
  }

  /** Abre o pacote da rodada atual: cartas das posições que quem escolhe ainda precisa. */
  private abrir(): void {
    const e = this.estado;
    const lado = e.vez;
    const rng = rngFor('draft', this.seed, e.rodada);
    const titulares = e.escolhas[lado].filter((x) => x.vaga >= 0).length < DRAFT_TITULARES;
    const slots = FORMACOES[e.formacoes[lado]];
    const precisa = titulares ? new Set(vagasAbertas(e, lado).map((i) => slots[i].pos)) : null;
    // reserva: pelo menos um goleiro no banco se ainda não houver
    const temGolReserva = e.escolhas[lado].some((x) => x.vaga < 0 && x.carta.pos === 'GOL');
    const reservasFeitas = e.escolhas[lado].filter((x) => x.vaga < 0).length;
    const soGoleiro = !titulares && !temGolReserva && reservasFeitas === DRAFT_RESERVAS - 1;
    const livres = this.pool.filter((c) => !this.usados.has(c.id) && (soGoleiro ? c.pos === 'GOL' : !precisa || precisa.has(c.pos)));
    const pacote: CartaDraft[] = [];
    for (let i = 0; i < CARTAS_POR_PACOTE && pacote.length < livres.length; i++) {
      // a primeira carta é pelo menos ouro; as outras: 8% lenda, 27% ouro, 45% prata, 20% bronze
      const sorteio = rng.next();
      const alvo: Raridade = i === 0 ? (sorteio < 0.2 ? 'lenda' : 'ouro') : sorteio < 0.08 ? 'lenda' : sorteio < 0.35 ? 'ouro' : sorteio < 0.8 ? 'prata' : 'bronze';
      const ordem: Raridade[] = ['lenda', 'ouro', 'prata', 'bronze'];
      // sem carta da raridade sorteada para essa posição: tenta as vizinhas (primeiro as mais fracas)
      const tentativas = [alvo, ...ordem.slice(ordem.indexOf(alvo) + 1), ...ordem.slice(0, ordem.indexOf(alvo)).reverse()];
      for (const r of tentativas) {
        const cand = livres.filter((c) => raridade(c.ovr, this.cortes) === r && !pacote.includes(c));
        if (cand.length) {
          pacote.push(cand[pick(rng, cand.length)]);
          break;
        }
      }
    }
    e.pacote = pacote.sort((a, b) => b.ovr - a.ovr).map((c) => ({ ...c, raridade: raridade(c.ovr, this.cortes) }));
  }

  /** Escolha de quem está na vez. Retorna false se não é a vez dele ou a carta não está no pacote. */
  escolher(lado: 0 | 1, id: string): boolean {
    const e = this.estado;
    if (e.fim || lado !== e.vez) return false;
    const carta = e.pacote.find((c) => c.id === id);
    if (!carta) return false;
    const { raridade: _r, ...limpa } = carta;
    void _r;
    const slots = FORMACOES[e.formacoes[lado]];
    const titulares = e.escolhas[lado].filter((x) => x.vaga >= 0).length < DRAFT_TITULARES;
    const vaga = titulares ? (vagasAbertas(e, lado).find((i) => slots[i].pos === carta.pos) ?? -1) : -1;
    e.escolhas[lado].push({ carta: limpa, vaga });
    this.usados.add(id);
    e.rodada++;
    if (e.rodada >= e.total) {
      e.fim = true;
      e.pacote = [];
      return true;
    }
    e.vez = vezDaRodada(e.rodada);
    this.abrir();
    return true;
  }

  /** Tempo esgotado: pega a melhor carta do pacote. */
  automatico(): void {
    const c = this.estado.pacote[0];
    if (c) this.escolher(this.estado.vez, c.id);
  }
}

function pick(rng: Rng, n: number): number {
  return Math.floor(rng.next() * n);
}

/** Nível da IA no draft contra o computador. */
export type NivelIA = 'facil' | 'normal' | 'dificil';

/**
 * Escolha da IA no pacote (vem ordenado do melhor para o pior): no difícil sempre a melhor carta;
 * no normal quase sempre uma das duas melhores; no fácil qualquer uma das três melhores.
 */
export function escolhaIA(pacote: CartaDraft[], nivel: NivelIA, rng: Rng): string | null {
  if (!pacote.length) return null;
  const r = rng.next();
  const i = nivel === 'dificil' ? 0 : nivel === 'normal' ? (r < 0.7 ? 0 : 1) : pick(rng, 3);
  return pacote[Math.min(i, pacote.length - 1)].id;
}

/**
 * Ajuste final antes do apito: o técnico reordena o próprio time (titulares na ordem das vagas da formação
 * e reservas). Vale qualquer troca entre os jogadores que ele mesmo escolheu; null se a lista não confere.
 */
export function aplicarAjuste(escolhas: EscolhaDraft[], titulares: string[], reservas: string[]): EscolhaDraft[] | null {
  const porId = new Map(escolhas.map((x) => [x.carta.id, x.carta]));
  const todos = [...titulares, ...reservas];
  if (titulares.length !== DRAFT_TITULARES || todos.length !== escolhas.length || new Set(todos).size !== todos.length || !todos.every((id) => porId.has(id))) return null;
  return [...titulares.map((id, vaga) => ({ carta: porId.get(id)!, vaga })), ...reservas.map((id) => ({ carta: porId.get(id)!, vaga: -1 }))];
}

/** Overall de uma carta jogando numa posição (fora de posição rende menos, como na partida). */
export function ovrNaPosicao(c: CartaDraft, pos: Pos): number {
  return Math.round(ratingAt(c.a, pos) * fatorPosicao(c.pos, c.posSec, pos));
}

/** Cores dos times do draft (anfitrião violeta, convidado limão). */
export const CORES_DRAFT: [[string, string], [string, string]] = [
  ['#7c3aed', '#ffffff'],
  ['#a3e635', '#0b0614'],
];

/** Ficha da partida a partir das escolhas do draft: titulares na ordem da formação, todos descansados. */
export function fichaDraft(lado: 0 | 1, nome: string, formacao: Formacao, mentalidade: Tatica['mentalidade'], escolhas: EscolhaDraft[]): TeamSheet {
  const tit = escolhas.filter((x) => x.vaga >= 0).sort((a, b) => a.vaga - b.vaga);
  const res = escolhas.filter((x) => x.vaga < 0);
  const jogadores: Record<string, MatchPlayer> = {};
  [...tit, ...res].forEach(({ carta: c }, i) => {
    jogadores[c.id] = { id: c.id, nome: c.nome, num: i + 1, pos: c.pos, posSec: c.posSec, a: c.a, cond: 100, moral: 70, forma: 50, temp: c.temp, pres: c.pres, gk: c.pos === 'GOL', idade: c.idade };
  });
  const melhor = (f: (c: CartaDraft) => number) => tit.map((x) => x.carta).sort((a, b) => f(b) - f(a))[0]?.id;
  const sigla =
    nome
      .trim()
      .split(/\s+/)
      .map((p) => p[0] ?? '')
      .join('')
      .toUpperCase()
      .slice(0, 3) || (lado === 0 ? 'ANF' : 'CON');
  return {
    id: `x1-draft-${lado}`,
    nome: `Time de ${nome}`.slice(0, 30),
    sigla,
    cores: CORES_DRAFT[lado],
    tatica: taticaPadrao(formacao, mentalidade),
    escalacao: {
      titulares: tit.map((x) => x.carta.id),
      reservas: res.map((x) => x.carta.id),
      capitao: melhor((c) => c.ovr + c.idade / 4),
      penalti: melhor((c) => (c.pos === 'GOL' ? 0 : c.ovr)),
    },
    jogadores,
    ia: false,
    entrosamento: 0.95,
  };
}
