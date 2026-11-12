import type { Formacao, Pos, Tatica, WorldState } from '../types';
import type { MatchInput, TeamSheet } from './types';
import { FORMACOES } from './formations';
import { fichaDraft, ovrNaPosicao, poolDraft, raridade, type CartaDraft, type EscolhaDraft, type Raridade } from './draft';
import { inputX1 } from './x1';
import { rngFor, type Rng } from '../core/rng';

/**
 * Leilão de elencos: de 2 a 16 técnicos, R$ 100 para cada um. Os jogadores vão a leilão um de cada vez, com
 * 10 segundos por lote; o relógio corre normal com os lances e só um lance nos 3 últimos segundos soma 3 s; quem dá o maior lance leva. Só vão a leilão
 * jogadores das posições que alguém ainda precisa. Dinheiro que sobra não vale nada e, quem ficar sem dinheiro,
 * completa o time de graça com os piores do banco. Depois os times disputam um campeonato.
 */
export const ORCAMENTO_LEILAO = 100;
export const PRAZO_LANCE_MS = 10_000;
/** um lance nos últimos EXTENSAO_LANCE_MS soma este tanto ao que resta; antes disso o relógio não muda */
export const EXTENSAO_LANCE_MS = 3000;

/**
 * Novo prazo do lote depois de um lance: o relógio continua correndo normal; só um lance nos 3 últimos
 * segundos soma 3 s ao que resta (nunca reinicia os 10 s).
 */
export function prazoAposLance(prazo: number, agora: number): number {
  const resta = Math.max(0, prazo - agora);
  if (resta > EXTENSAO_LANCE_MS) return prazo;
  return agora + resta + EXTENSAO_LANCE_MS;
}
export const MIN_TECNICOS_LEILAO = 2;
export const MAX_TECNICOS_LEILAO = 16;

export type SetorLeilao = 'GOL' | 'DEF' | 'MEI' | 'ATA';
/** vagas de cada setor: os 11 titulares de um 4-3-3, sem banco */
export const COTAS_LEILAO: Record<SetorLeilao, number> = { GOL: 1, DEF: 4, MEI: 3, ATA: 3 };
/** formação de quem não escolheu (e dos bots) */
export const FORMACAO_LEILAO: Formacao = '4-3-3';

/** Vagas de cada setor numa formação (ex.: 3-5-2 = 1 goleiro, 5 defensores, 3 meias e 2 atacantes). */
export function cotasFormacao(f: Formacao): Record<SetorLeilao, number> {
  const c: Record<SetorLeilao, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
  for (const s of FORMACOES[f] ?? FORMACOES[FORMACAO_LEILAO]) c[setorDe(s.pos)]++;
  return c;
}
export const VAGAS_LEILAO = 11;

/** Brasileirão: jogadores das Séries A e B. Mundo: os melhores jogadores do mundo. */
export type ModoLeilao = 'brasileirao' | 'mundo';

/** Banco de jogadores do leilão (vão a leilão os melhores de cada setor, na medida do tamanho da sala). */
export function poolLeilao(w: WorldState, modo: ModoLeilao): CartaDraft[] {
  return modo === 'mundo' ? poolDraft(w, 'mundial') : poolDraft(w, 'brasileirao', false, ['A', 'B']);
}

export function setorDe(pos: Pos): SetorLeilao {
  if (pos === 'GOL') return 'GOL';
  if (pos === 'ZAG' || pos === 'LD' || pos === 'LE') return 'DEF';
  if (pos === 'VOL' || pos === 'MC' || pos === 'MEI') return 'MEI';
  return 'ATA';
}

/** Dados de um jogador para mostrar (leve: o estado do leilão é repetido na rede). */
export interface CartaLeilao {
  id: string;
  nome: string;
  pos: Pos;
  ovr: number;
  nac: string;
  clube: string;
  idade: number;
  asset: string;
  raridade: Raridade;
}

export interface CompraLeilao {
  carta: CartaLeilao;
  /** 0 = veio das sobras, de graça */
  preco: number;
}

export interface TecnicoLeilao {
  id: string;
  nome: string;
  bot: boolean;
  saldo: number;
  elenco: CompraLeilao[];
  /** formação escolhida durante o leilão (define as vagas de cada setor); sem ela, 4-3-3 */
  formacao?: Formacao;
}

export interface LoteLeilao {
  carta: CartaLeilao;
  /** maior lance até agora (0 = ninguém deu lance) */
  lance: number;
  lider: string | null;
  /** quem desistiu deste jogador */
  passaram: string[];
}

export interface EventoLeilao {
  carta: CartaLeilao;
  /** id do técnico que levou (null = ninguém quis) */
  para: string | null;
  preco: number;
}

export interface EstadoLeilao {
  modo: ModoLeilao;
  fim: boolean;
  /** número do lote atual (1-based) */
  n: number;
  /** vagas de time ainda abertas (somando todos os técnicos) e o total de vagas do leilão */
  vagasRestam: number;
  vagasTotal: number;
  lote: LoteLeilao | null;
  tecnicos: TecnicoLeilao[];
  /** últimos jogadores que saíram (mais novo primeiro) */
  historico: EventoLeilao[];
}

export interface ParticipanteLeilao {
  id: string;
  nome: string;
  bot: boolean;
}

/** Leilão guardado (JSON): estado público, cartas completas dos lotes e das sobras, e a ordem dos lotes. */
export interface DadosLeilao {
  estado: EstadoLeilao;
  cartas: CartaDraft[];
  fila: Record<SetorLeilao, string[]>;
  resto: Record<SetorLeilao, string[]>;
  cortes: [number, number, number];
  ovrMin: number;
  ovrMax: number;
  seed: string;
  lotesMax: number;
}

function embaralhar<T>(l: T[], rng: Rng): T[] {
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

const SETORES = Object.keys(COTAS_LEILAO) as SetorLeilao[];

/** Quantos jogadores de cada setor vão a leilão: bem mais que as vagas, para sempre haver escolha. */
export function ofertaSetor(tecnicos: number, s: SetorLeilao): number {
  return Math.ceil(tecnicos * COTAS_LEILAO[s] * 2.5) + 4;
}
/** maior número de vagas de cada setor entre as formações (quem troca de formação pode precisar de mais) */
const COTAS_MAX: Record<SetorLeilao, number> = { GOL: 1, DEF: 5, MEI: 4, ATA: 4 };
/** Quantos ficam guardados para completar de graça no fim (os piores do banco). */
export function sobrasSetor(tecnicos: number, s: SetorLeilao): number {
  return tecnicos * COTAS_MAX[s] + 4;
}
/** cada lote sem comprador volta para o fim da fila do setor; depois disso o leilão fecha mesmo assim */
const VOLTAS_MAX = 4;

export class LeilaoElencos {
  estado: EstadoLeilao;
  private porId = new Map<string, CartaDraft>();
  /** quem ainda vai a leilão em cada setor (embaralhado): os lotes saem daqui, só dos setores que alguém ainda precisa */
  private fila: Record<SetorLeilao, CartaDraft[]> = { GOL: [], DEF: [], MEI: [], ATA: [] };
  /** não leiloados, do melhor para o pior: as sobras saem do fim */
  private resto: Record<SetorLeilao, CartaDraft[]> = { GOL: [], DEF: [], MEI: [], ATA: [] };
  private cortes: [number, number, number];
  private ovrMin: number;
  private ovrMax: number;
  private seed: string;
  private lotesMax: number;

  constructor(pool: CartaDraft[], modo: ModoLeilao, participantes: ParticipanteLeilao[], seed: string) {
    if (participantes.length < MIN_TECNICOS_LEILAO || participantes.length > MAX_TECNICOS_LEILAO) throw new Error(`O leilão aceita de ${MIN_TECNICOS_LEILAO} a ${MAX_TECNICOS_LEILAO} técnicos.`);
    const ordenado = [...pool].sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1));
    const n = ordenado.length;
    const ovrEm = (f: number) => ordenado[Math.min(n - 1, Math.floor(n * f))]?.ovr ?? 0;
    this.cortes = [ovrEm(0.03), ovrEm(0.15), ovrEm(0.45)];
    const t = participantes.length;
    const rng = rngFor('leilao', seed);
    for (const s of SETORES) {
      const doSetor = ordenado.filter((c) => setorDe(c.pos) === s);
      const qtd = Math.min(doSetor.length, ofertaSetor(t, s));
      this.fila[s] = embaralhar(doSetor.slice(0, qtd), rng);
      // as sobras saem do fim (os piores): basta guardar o que pode faltar, e o estado cabe no servidor
      this.resto[s] = doSetor.slice(qtd).slice(-sobrasSetor(t, s));
    }
    this.porId = new Map(SETORES.flatMap((s) => [...this.fila[s], ...this.resto[s]]).map((c) => [c.id, c]));
    const oferta = SETORES.flatMap((s) => this.fila[s]);
    this.ovrMin = Math.min(...oferta.map((c) => c.ovr));
    this.ovrMax = Math.max(...oferta.map((c) => c.ovr));
    this.seed = seed;
    this.lotesMax = t * VAGAS_LEILAO * VOLTAS_MAX + 20;
    this.estado = {
      modo,
      fim: false,
      n: 0,
      vagasRestam: t * VAGAS_LEILAO,
      vagasTotal: t * VAGAS_LEILAO,
      lote: null,
      tecnicos: participantes.map((p) => ({ id: p.id, nome: p.nome, bot: p.bot, saldo: ORCAMENTO_LEILAO, elenco: [] })),
      historico: [],
    };
    this.proximo();
  }

  /** Tudo o que o leilão precisa para continuar depois (o servidor guarda isto entre uma chamada e outra). */
  exportar(): DadosLeilao {
    const ids = (l: CartaDraft[]) => l.map((c) => c.id);
    const por = (m: Record<SetorLeilao, CartaDraft[]>) => ({ GOL: ids(m.GOL), DEF: ids(m.DEF), MEI: ids(m.MEI), ATA: ids(m.ATA) });
    return { estado: this.estado, cartas: [...this.porId.values()], fila: por(this.fila), resto: por(this.resto), cortes: this.cortes, ovrMin: this.ovrMin, ovrMax: this.ovrMax, seed: this.seed, lotesMax: this.lotesMax };
  }

  static importar(d: DadosLeilao): LeilaoElencos {
    const l = Object.create(LeilaoElencos.prototype) as LeilaoElencos;
    const porId = new Map(d.cartas.map((c) => [c.id, c]));
    const cartas = (ids: string[]) => ids.map((id) => porId.get(id)).filter((c): c is CartaDraft => !!c);
    const por = (m: Record<SetorLeilao, string[]>) => ({ GOL: cartas(m.GOL), DEF: cartas(m.DEF), MEI: cartas(m.MEI), ATA: cartas(m.ATA) });
    Object.assign(l, { estado: d.estado, porId, fila: por(d.fila), resto: por(d.resto), cortes: d.cortes, ovrMin: d.ovrMin, ovrMax: d.ovrMax, seed: d.seed, lotesMax: d.lotesMax });
    return l;
  }

  private leve(c: CartaDraft): CartaLeilao {
    return { id: c.id, nome: c.nome, pos: c.pos, ovr: c.ovr, nac: c.nac, clube: c.clube, idade: c.idade, asset: c.asset, raridade: raridade(c.ovr, this.cortes) };
  }

  tecnico(id: string): TecnicoLeilao | undefined {
    return this.estado.tecnicos.find((t) => t.id === id);
  }

  /** Vagas abertas do técnico em cada setor. */
  vagas(t: TecnicoLeilao): Record<SetorLeilao, number> {
    const v = cotasFormacao(t.formacao ?? FORMACAO_LEILAO);
    for (const c of t.elenco) v[setorDe(c.carta.pos)]--;
    return v;
  }

  /**
   * A formação cabe no que o técnico já tem? Conta quem ele comprou e o jogador que está levando agora
   * (se o martelo bater, precisa de vaga para ele).
   */
  cabeFormacao(t: TecnicoLeilao, f: Formacao): boolean {
    if (!FORMACOES[f]) return false;
    const c = cotasFormacao(f);
    const ja: Record<SetorLeilao, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
    for (const x of t.elenco) ja[setorDe(x.carta.pos)]++;
    const l = this.estado.lote;
    if (l && l.lider === t.id) ja[setorDe(l.carta.pos)]++;
    return SETORES.every((s) => ja[s] <= c[s]);
  }

  /** Troca a formação do técnico (as vagas de cada setor mudam). False se não couber no que ele já tem. */
  mudarFormacao(id: string, f: Formacao): boolean {
    const t = this.tecnico(id);
    if (!t || this.estado.fim || !this.cabeFormacao(t, f)) return false;
    t.formacao = f;
    return true;
  }

  /** Este técnico ainda pode cobrir o lance atual? */
  podeCobrir(t: TecnicoLeilao): boolean {
    const l = this.estado.lote;
    return !!l && t.id !== l.lider && t.saldo > l.lance && this.vagas(t)[setorDe(l.carta.pos)] > 0;
  }

  /** Quantos jogadores ainda faltam em cada setor, contando só os técnicos que ainda têm dinheiro para comprar. */
  demanda(): Record<SetorLeilao, number> {
    const d: Record<SetorLeilao, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
    for (const t of this.estado.tecnicos) {
      if (t.saldo < 1) continue;
      const v = this.vagas(t);
      for (const s of SETORES) d[s] += Math.max(0, v[s]);
    }
    return d;
  }

  private registrar(ev: EventoLeilao): void {
    this.estado.historico = [ev, ...this.estado.historico].slice(0, 8);
  }

  /**
   * Próximo jogador: só de um setor que alguém ainda precisa (e na proporção do que falta em cada um), então
   * nunca aparece quem ninguém pode levar. Se só o meu time ainda precisa de goleiro, só vêm goleiros.
   */
  private proximo(): void {
    const e = this.estado;
    e.lote = null;
    e.vagasRestam = e.tecnicos.reduce((s, t) => s + VAGAS_LEILAO - t.elenco.length, 0);
    while (e.n < this.lotesMax) {
      const d = this.demanda();
      const aptos = SETORES.filter((s) => d[s] > 0 && (this.fila[s].length > 0 || this.resto[s].length > 0));
      if (!aptos.length) break;
      const rng = rngFor('lote', this.seed, e.n);
      let r = rng.next() * aptos.reduce((s, x) => s + d[x], 0);
      let setor = aptos[aptos.length - 1];
      for (const s of aptos) {
        r -= d[s];
        if (r < 0) {
          setor = s;
          break;
        }
      }
      const c = this.fila[setor].shift() ?? this.resto[setor].shift()!;
      e.n++;
      e.lote = { carta: this.leve(c), lance: 0, lider: null, passaram: [] };
      return;
    }
    this.encerrar();
  }

  /** Quem ficou sem dinheiro (ou sem jogador para a vaga): de graça, os piores jogadores do banco. */
  private encerrar(): void {
    const e = this.estado;
    for (const t of e.tecnicos) {
      const v = this.vagas(t);
      for (const s of SETORES)
        for (let i = 0; i < v[s]; i++) {
          const c = this.resto[s].pop() ?? this.fila[s].pop();
          if (c) t.elenco.push({ carta: this.leve(c), preco: 0 });
        }
    }
    e.vagasRestam = e.tecnicos.reduce((s, t) => s + VAGAS_LEILAO - t.elenco.length, 0);
    e.fim = true;
  }

  /** Lance de um técnico. Retorna false se não vale (valor baixo, sem dinheiro, sem vaga ou já é o líder). */
  lance(id: string, valor: number): boolean {
    const l = this.estado.lote;
    const t = this.tecnico(id);
    if (!l || !t || !Number.isInteger(valor) || valor <= l.lance || valor > t.saldo || !this.podeCobrir(t)) return false;
    l.lance = valor;
    l.lider = id;
    l.passaram = l.passaram.filter((x) => x !== id);
    return true;
  }

  /** O técnico desiste deste jogador (se todos desistirem, o lote fecha antes do tempo). */
  passar(id: string): boolean {
    const l = this.estado.lote;
    if (!l || !this.tecnico(id) || l.lider === id || l.passaram.includes(id)) return false;
    l.passaram.push(id);
    return true;
  }

  /** Ninguém mais pode ou quer cobrir: dá para fechar sem esperar o tempo. */
  decidido(): boolean {
    const l = this.estado.lote;
    if (!l) return false;
    return this.estado.tecnicos.every((t) => !this.podeCobrir(t) || l.passaram.includes(t.id));
  }

  /** Bate o martelo: quem liderava paga e leva; abre o próximo jogador. */
  fecharLote(): void {
    const l = this.estado.lote;
    if (!l) return;
    const t = l.lider ? this.tecnico(l.lider) : undefined;
    if (t) {
      t.saldo -= l.lance;
      t.elenco.push({ carta: l.carta, preco: l.lance });
    } else {
      // ninguém quis: volta para o fim da fila do setor (pode aparecer de novo mais tarde)
      const c = this.porId.get(l.carta.id)!;
      this.fila[setorDe(c.pos)].push(c);
    }
    this.registrar({ carta: l.carta, para: t?.id ?? null, preco: t ? l.lance : 0 });
    this.proximo();
  }

  /** O que o bot faz neste lote: um valor (lance) ou null (desiste). */
  decisaoBot(id: string, rng: Rng): number | null {
    const l = this.estado.lote;
    const t = this.tecnico(id);
    if (!l || !t || !this.podeCobrir(t)) return null;
    const v = this.vagas(t);
    const abertas = SETORES.reduce((s, x) => s + v[x], 0);
    const q = this.ovrMax > this.ovrMin ? (l.carta.ovr - this.ovrMin) / (this.ovrMax - this.ovrMin) : 0.5;
    // dinheiro que sobra não vale nada: quanto menos vagas, mais agressivo
    const fim = abertas <= 2 ? 1.6 : 1;
    const teto = Math.min(t.saldo, Math.round((t.saldo / abertas) * (0.35 + 3.2 * q * q) * (0.8 + 0.4 * rng.next()) * fim));
    const proximo = l.lance + 1;
    if (proximo > teto) return null;
    return Math.min(teto, proximo + (rng.next() < 0.25 ? 1 + Math.floor(rng.next() * 3) : 0));
  }

  /** Cartas completas do elenco (com atributos) para montar o time. */
  cartasDe(id: string): CartaDraft[] {
    return (this.tecnico(id)?.elenco ?? []).map((c) => this.porId.get(c.carta.id)!);
  }
}

/** Melhor encaixe do elenco na formação: as duplas jogador/vaga de maior rendimento primeiro; quem sobra vai para o banco. */
export function escalarLeilao(elenco: CartaDraft[], formacao: Formacao): EscolhaDraft[] {
  const slots = FORMACOES[formacao];
  const pares: { c: CartaDraft; v: number; r: number }[] = [];
  elenco.forEach((c) => slots.forEach((s, v) => pares.push({ c, v, r: ovrNaPosicao(c, s.pos) * (s.pos === 'GOL' || c.pos === 'GOL' ? (s.pos === c.pos ? 2 : 0.1) : 1) })));
  pares.sort((a, b) => b.r - a.r || (a.c.id < b.c.id ? -1 : 1) || a.v - b.v);
  const usados = new Set<string>();
  const vagas = new Set<number>();
  const out: EscolhaDraft[] = [];
  for (const p of pares) {
    if (usados.has(p.c.id) || vagas.has(p.v)) continue;
    usados.add(p.c.id);
    vagas.add(p.v);
    out.push({ carta: p.c, vaga: p.v });
  }
  for (const c of elenco) if (!usados.has(c.id)) out.push({ carta: c, vaga: -1 });
  return out;
}

const CORES_LEILAO: [string, string][] = [
  ['#7c3aed', '#ffffff'],
  ['#a3e635', '#0b0614'],
  ['#ef4444', '#ffffff'],
  ['#0ea5e9', '#ffffff'],
  ['#f59e0b', '#0b0614'],
  ['#ec4899', '#ffffff'],
  ['#14b8a6', '#0b0614'],
  ['#f8fafc', '#0b0614'],
  ['#1d4ed8', '#ffffff'],
  ['#15803d', '#ffffff'],
  ['#b91c1c', '#fde047'],
  ['#0f172a', '#ffffff'],
  ['#c084fc', '#0b0614'],
  ['#fb923c', '#0b0614'],
  ['#84cc16', '#ffffff'],
  ['#64748b', '#ffffff'],
];

/** Ficha de um time do leilão para a partida. */
export function fichaLeilao(i: number, nome: string, formacao: Formacao, mentalidade: Tatica['mentalidade'], escolhas: EscolhaDraft[], ia: boolean): TeamSheet {
  const f = fichaDraft(0, nome, formacao, mentalidade, escolhas);
  f.id = `leilao-${i}`;
  f.cores = CORES_LEILAO[i % CORES_LEILAO.length];
  f.ia = ia;
  return f;
}

// ───────────── campeonato ─────────────

/** Pontos corridos, mata-mata ou os dois (os melhores dos pontos corridos vão para o mata-mata). */
export type FormatoCamp = 'pontos' | 'mata' | 'ambos';

export interface ResultadoCamp {
  gc: number;
  gf: number;
  pc?: number;
  pf?: number;
  /** minuto, lado e nome de quem marcou */
  gols: { min: number; time: 0 | 1; nome: string }[];
}

export interface JogoCamp {
  id: string;
  casa: number;
  fora: number;
  res?: ResultadoCamp;
}

export interface RodadaCamp {
  nome: string;
  decisiva: boolean;
  jogos: JogoCamp[];
}

export interface EstadoCamp {
  formato: FormatoCamp;
  n: number;
  rodadas: RodadaCamp[];
  /** índice da rodada em jogo */
  atual: number;
  /** no mata-mata: quem segue vivo, na ordem do chaveamento */
  vivos: number[] | null;
  campeao: number | null;
  vice: number | null;
}

/** Tabela de turno único (método do círculo; com número ímpar, um time folga em cada rodada). */
function pontosCorridos(n: number): RodadaCamp[] {
  const lista: (number | null)[] = Array.from({ length: n }, (_, i) => i);
  if (n % 2) lista.push(null);
  const m = lista.length;
  const rodadas: RodadaCamp[] = [];
  for (let r = 0; r < m - 1; r++) {
    const jogos: JogoCamp[] = [];
    for (let i = 0; i < m / 2; i++) {
      const a = lista[i];
      const b = lista[m - 1 - i];
      if (a === null || b === null) continue;
      const [casa, fora] = r % 2 ? [b, a] : [a, b];
      jogos.push({ id: `p${r}-${i}`, casa, fora });
    }
    rodadas.push({ nome: `Rodada ${r + 1}`, decisiva: false, jogos });
    lista.splice(1, 0, lista.pop()!);
  }
  return rodadas;
}

function nomeFase(vivos: number): string {
  return vivos <= 2 ? 'Final' : vivos <= 4 ? 'Semifinal' : vivos <= 8 ? 'Quartas de final' : vivos <= 16 ? 'Oitavas de final' : 'Fase preliminar';
}

/** Próxima fase do mata-mata: com número de times que não é potência de 2, os primeiros folgam. */
function faseMata(e: EstadoCamp): void {
  const v = e.vivos!;
  let pot = 1;
  while (pot * 2 <= v.length) pot *= 2;
  const extras = v.length - pot;
  const jogam = extras ? v.slice(v.length - 2 * extras) : v;
  const jogos: JogoCamp[] = [];
  for (let i = 0; i < jogam.length / 2; i++) jogos.push({ id: `m${e.rodadas.length}-${i}`, casa: jogam[i], fora: jogam[jogam.length - 1 - i] });
  e.rodadas.push({ nome: nomeFase(extras ? v.length * 2 : v.length), decisiva: true, jogos });
}

export function iniciarCamp(n: number, formato: FormatoCamp, seed: string): EstadoCamp {
  const e: EstadoCamp = { formato, n, rodadas: [], atual: 0, vivos: null, campeao: null, vice: null };
  if (formato === 'mata') {
    e.vivos = embaralhar(Array.from({ length: n }, (_, i) => i), rngFor('camp', seed));
    faseMata(e);
  } else e.rodadas = pontosCorridos(n);
  return e;
}

export interface LinhaCamp {
  time: number;
  j: number;
  v: number;
  e: number;
  d: number;
  gp: number;
  gc: number;
  pts: number;
}

/** Classificação da fase de pontos corridos: pontos, vitórias, saldo, gols pró e, por fim, a ordem de entrada. */
export function tabelaCamp(e: EstadoCamp): LinhaCamp[] {
  const t: LinhaCamp[] = Array.from({ length: e.n }, (_, i) => ({ time: i, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0 }));
  for (const r of e.rodadas) {
    if (r.decisiva) continue;
    for (const j of r.jogos) {
      if (!j.res) continue;
      const a = t[j.casa];
      const b = t[j.fora];
      a.j++;
      b.j++;
      a.gp += j.res.gc;
      a.gc += j.res.gf;
      b.gp += j.res.gf;
      b.gc += j.res.gc;
      if (j.res.gc > j.res.gf) {
        a.v++;
        a.pts += 3;
        b.d++;
      } else if (j.res.gc < j.res.gf) {
        b.v++;
        b.pts += 3;
        a.d++;
      } else {
        a.e++;
        b.e++;
        a.pts++;
        b.pts++;
      }
    }
  }
  return t.sort((a, b) => b.pts - a.pts || b.v - a.v || b.gp - b.gc - (a.gp - a.gc) || b.gp - a.gp || a.time - b.time);
}

export function vencedorJogo(j: JogoCamp): number | null {
  if (!j.res) return null;
  const { gc, gf, pc, pf } = j.res;
  if (gc !== gf) return gc > gf ? j.casa : j.fora;
  if (pc !== undefined && pf !== undefined && pc !== pf) return pc > pf ? j.casa : j.fora;
  return null;
}

/** Guarda o resultado de um jogo da rodada atual. Retorna false se o jogo não existe ou já tem resultado. */
export function registrarJogo(e: EstadoCamp, id: string, res: ResultadoCamp): boolean {
  const j = e.rodadas[e.atual]?.jogos.find((x) => x.id === id);
  if (!j || j.res) return false;
  j.res = res;
  return true;
}

export function rodadaFechada(e: EstadoCamp): boolean {
  return !!e.rodadas[e.atual]?.jogos.every((j) => j.res);
}

/** Depois de todos os resultados: vai para a próxima rodada, monta o mata-mata ou declara o campeão. */
export function avancarCamp(e: EstadoCamp): void {
  const r = e.rodadas[e.atual];
  if (!r || !rodadaFechada(e) || e.campeao !== null) return;
  if (r.decisiva) {
    const perdedores = new Set(r.jogos.map((j) => (vencedorJogo(j) === j.casa ? j.fora : j.casa)));
    const vivos = e.vivos!.filter((t) => !perdedores.has(t));
    e.vivos = vivos;
    if (vivos.length === 1) {
      e.campeao = vivos[0];
      const f = r.jogos[r.jogos.length - 1];
      e.vice = vencedorJogo(f) === f.casa ? f.fora : f.casa;
      return;
    }
    faseMata(e);
  } else if (e.atual + 1 >= e.rodadas.length) {
    const t = tabelaCamp(e);
    if (e.formato === 'pontos') {
      e.campeao = t[0].time;
      e.vice = t[1]?.time ?? null;
      return;
    }
    // os dois: os melhores vão para o mata-mata (1º pega o último classificado)
    e.vivos = t.slice(0, e.n >= 4 ? 4 : 2).map((x) => x.time);
    faseMata(e);
  }
  e.atual++;
}

/** Entrada da partida do campeonato: campo neutro; no mata-mata, empate vai para os pênaltis. */
export function inputCamp(casa: TeamSheet, fora: TeamSheet, seed: string, decisiva: boolean): MatchInput {
  const b = inputX1(casa, fora, seed);
  return { ...b, ctx: { ...b.ctx, decisivo: decisiva } };
}

