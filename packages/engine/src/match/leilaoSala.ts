import type { Formacao, Tatica } from '../types';
import type { MatchInput } from './types';
import { FORMACOES } from './formations';
import { aplicarAjuste, type CartaDraft, type EscolhaDraft } from './draft';
import { LeilaoElencos, MAX_TECNICOS_LEILAO, PRAZO_LANCE_MS, ofertaSetor, prazoAposLance, setorDe, sobrasSetor, avancarCamp, escalarLeilao, fichaLeilao, iniciarCamp, inputCamp, registrarJogo, type DadosLeilao, type EstadoCamp, type EstadoLeilao, type FormatoCamp, type ModoLeilao, type ParticipanteLeilao, type ResultadoCamp } from './leilao';
import { rngFor } from '../core/rng';

/**
 * Sala do leilão no servidor: todo o estado e todas as regras ficam aqui, com o relógio do servidor.
 * Os aparelhos só mandam ações (lance, passo, ajuste…) e recebem o estado público; ninguém conduz nada.
 * A mesma função roda na função do Supabase (salas online) e no próprio aparelho (treino com bots).
 */
export const PRAZO_AJUSTE_SALA_MS = 60_000;
export const PRAZO_PRE_RODADA_MS = 20_000;
/**
 * sem dar sinal por esse tempo, o técnico conta como fora da sala (desiste dos lotes, não trava os prontos).
 * Folgado de propósito: com a rede lenta ou muita gente na sala, alguns sinais se perdem, e quem está jogando
 * não pode virar "ausente" e passar sozinho em todos os lotes.
 */
export const AUSENTE_MS = 20_000;
/** a presença só é regravada depois desse tempo (cada gravação reescreve a sala inteira e disputa com os lances) */
const RENOVA_VISTO_MS = 5000;
const PAUSA_MARTELO_MS = 900;
/** as partidas de todos começam juntas, um pouco depois de a rodada abrir */
export const ESPERA_INICIO_JOGOS_MS = 4000;
/** tempo máximo da rodada (a partida passa em 4x); quem termina de assistir antes avisa e a rodada fecha mais cedo */
export const DURACAO_JOGOS_MS = 180_000;

const BOTS = ['Professor Bot', 'Mister Robô', 'Seu Algoritmo', 'Bot da Várzea', 'Dona Planilha', 'Tio do Excel', 'Prancheta 3000', 'Capitão Circuito', 'Zé do Chip', 'Vovó Cibernética', 'Doutor Dados', 'Bot Retranqueiro', 'Sargento Silício', 'Mestre Wi-Fi', 'Tia da Torcida', 'Robozão'];

export interface CfgSala {
  modo: ModoLeilao;
  formato: FormatoCamp;
  /** pública: aparece na lista de salas abertas; privada: só entra quem tem o link ou o código */
  publica?: boolean;
}

export interface AjusteSala {
  titulares: string[];
  reservas: string[];
  formacao: Formacao;
  mentalidade: Tatica['mentalidade'];
  pronto: boolean;
}

interface Participante extends ParticipanteLeilao {
  /** segredo do aparelho (nunca vai no estado público) */
  token?: string;
}

interface TimeSala {
  id: string;
  escolhas: EscolhaDraft[];
  ajuste: AjusteSala;
}

export type FaseSala = 'sala' | 'leilao' | 'ajuste' | 'pre' | 'jogo' | 'fim';

/** O que o servidor guarda (JSON). */
export interface SalaLeilao {
  codigo: string;
  fase: FaseSala;
  dono: string;
  cfg: CfgSala;
  bots: number;
  participantes: Participante[];
  /** última vez que cada técnico deu sinal (ms) */
  visto: Record<string, number>;
  seed: string;
  prazo: number;
  proxBot: number;
  decididoEm: number | null;
  leilao?: DadosLeilao;
  times?: TimeSala[];
  camp?: EstadoCamp;
  /** resultados da rodada em jogo: ficam escondidos até a rodada fechar */
  resultados?: Record<string, ResultadoCamp>;
  assistiram?: string[];
  inicioJogos?: number;
}

/** Uma sala aberta na lista: só o que ajuda a escolher onde entrar (nada de segredos). */
export interface SalaAberta {
  codigo: string;
  dono: string;
  jogadores: number;
  maximo: number;
  modo: ModoLeilao;
  formato: FormatoCamp;
  bots: number;
}

/**
 * A sala aparece na lista só se for pública, ainda não tiver começado e o dono estiver na tela (quem fecha a
 * aba some da lista em poucos segundos). Retorna null quando não deve aparecer.
 */
export function resumoSala(s: SalaLeilao, agora: number): SalaAberta | null {
  if (!s.cfg.publica || s.fase !== 'sala' || !online(s, s.dono, agora)) return null;
  const dono = s.participantes.find((p) => p.id === s.dono);
  return { codigo: s.codigo, dono: dono?.nome ?? 'Técnico', jogadores: humanos(s).filter((p) => online(s, p.id, agora)).length, maximo: MAX_TECNICOS_LEILAO, modo: s.cfg.modo, formato: s.cfg.formato, bots: s.bots };
}

/** O que todos podem ver. */
export interface PublicoSala {
  codigo: string;
  fase: FaseSala;
  dono: string;
  cfg: CfgSala;
  bots: number;
  participantes: (ParticipanteLeilao & { online: boolean })[];
  /** relógio do servidor, para cada aparelho acertar o seu */
  agora: number;
  prazo: number;
  leilao?: EstadoLeilao;
  camp?: EstadoCamp;
  nomes?: string[];
  prontos?: string[];
  inicioJogos?: number;
  /** a rodada ainda não tem os resultados calculados: qualquer aparelho pode calcular e mandar */
  faltamResultados?: boolean;
}

/** O que só o próprio técnico vê: o elenco completo e o ajuste dele. */
export interface PrivadoSala {
  escolhas?: EscolhaDraft[];
  ajuste?: AjusteSala;
}

export type AcaoSala =
  | { t: 'entrar'; nome: string }
  | { t: 'config'; cfg: CfgSala; bots: number }
  | { t: 'comecar'; pool: CartaDraft[] }
  | { t: 'lance'; n: number; valor: number }
  | { t: 'passo'; n: number }
  | { t: 'formacao'; f: Formacao }
  | { t: 'ajuste'; rodada: number; ajuste: AjusteSala }
  | { t: 'resultados'; rodada: number; res: Record<string, ResultadoCamp> }
  | { t: 'assisti'; rodada: number }
  | { t: 'sinal' };

export function novaSala(codigo: string, dono: { id: string; nome: string; token: string }, agora: number, seed: string, publica = false): SalaLeilao {
  return {
    codigo,
    fase: 'sala',
    dono: dono.id,
    cfg: { modo: 'brasileirao', formato: 'mata', publica },
    bots: 0,
    participantes: [{ id: dono.id, nome: limparNome(dono.nome), bot: false, token: dono.token }],
    visto: { [dono.id]: agora },
    seed,
    prazo: 0,
    proxBot: 0,
    decididoEm: null,
  };
}

function limparNome(n: string): string {
  return String(n ?? '').trim().slice(0, 30) || 'Técnico';
}

const humanos = (s: SalaLeilao) => s.participantes.filter((p) => !p.bot);
const online = (s: SalaLeilao, id: string, agora: number) => agora - (s.visto[id] ?? 0) < AUSENTE_MS;

/** Confere o segredo do aparelho. `entrar` com id novo cria o técnico (só antes de começar). */
export function autenticar(s: SalaLeilao, id: string, token: string): boolean {
  const p = s.participantes.find((x) => x.id === id && !x.bot);
  return !!p && !!token && p.token === token;
}

/**
 * Aplica a ação de um técnico. Retorna um erro para mostrar (ou null). A autenticação (id + token) é feita antes,
 * exceto em `entrar`, que cadastra o aparelho.
 */
export function aplicarAcao(s: SalaLeilao, id: string, token: string, a: AcaoSala, agora: number): string | null {
  if (a.t === 'entrar') {
    const ja = s.participantes.find((p) => p.id === id && !p.bot);
    if (ja) {
      if (ja.token !== token) return 'Este aparelho já está na sala com outro acesso.';
      s.visto[id] = agora;
      return null;
    }
    if (s.fase !== 'sala') return 'Este leilão já começou.';
    if (humanos(s).length >= MAX_TECNICOS_LEILAO) return 'A sala está cheia.';
    if (!token) return 'Acesso inválido.';
    s.participantes.push({ id, nome: limparNome(a.nome), bot: false, token });
    s.bots = Math.min(s.bots, MAX_TECNICOS_LEILAO - humanos(s).length);
    s.visto[id] = agora;
    return null;
  }
  if (!autenticar(s, id, token)) return 'Você não está nesta sala.';
  if (agora - (s.visto[id] ?? 0) > RENOVA_VISTO_MS) s.visto[id] = agora;
  switch (a.t) {
    case 'sinal':
      return null;
    case 'config': {
      if (id !== s.dono) return 'Só o dono da sala muda a configuração.';
      if (s.fase !== 'sala') return 'O leilão já começou.';
      if (a.cfg.modo !== 'brasileirao' && a.cfg.modo !== 'mundo') return 'Modo inválido.';
      if (!['mata', 'pontos', 'ambos'].includes(a.cfg.formato)) return 'Formato inválido.';
      // quem não manda "publica" mantém o que a sala já tinha
      s.cfg = { modo: a.cfg.modo, formato: a.cfg.formato, publica: typeof a.cfg.publica === 'boolean' ? a.cfg.publica : !!s.cfg.publica };
      s.bots = Math.max(0, Math.min(Math.floor(a.bots) || 0, MAX_TECNICOS_LEILAO - humanos(s).length));
      return null;
    }
    case 'comecar': {
      if (id !== s.dono) return 'Só o dono da sala começa o leilão.';
      if (s.fase !== 'sala') return null;
      // quem não está mais na sala não entra no leilão
      s.participantes = s.participantes.filter((p) => p.id === s.dono || online(s, p.id, agora));
      const total = humanos(s).length + s.bots;
      if (total < 2) return 'Precisa de pelo menos 2 técnicos.';
      if (!Array.isArray(a.pool) || a.pool.length < 40) return 'Banco de jogadores inválido.';
      for (let i = 0; i < Math.min(s.bots, MAX_TECNICOS_LEILAO - humanos(s).length); i++) s.participantes.push({ id: `bot-${i}`, nome: BOTS[i % BOTS.length], bot: true });
      const l = new LeilaoElencos(a.pool, s.cfg.modo, s.participantes.map((p) => ({ id: p.id, nome: p.nome, bot: p.bot })), s.seed);
      s.leilao = l.exportar();
      s.fase = 'leilao';
      reiniciarLote(s, agora);
      return null;
    }
    case 'lance': {
      if (s.fase !== 'leilao' || !s.leilao) return null;
      const l = LeilaoElencos.importar(s.leilao);
      if (a.n !== l.estado.n) return null;
      if (!l.lance(id, a.valor)) return null;
      s.leilao = l.exportar();
      s.prazo = prazoAposLance(s.prazo, agora);
      s.decididoEm = null;
      // os bots não respondem no mesmo instante: dá tempo de quem deu o lance ver que está levando
      s.proxBot = Math.max(s.proxBot, agora + 700 + rngFor(s.seed, 'ritmo', agora).next() * 900);
      return null;
    }
    case 'formacao': {
      if (s.fase !== 'leilao' || !s.leilao) return null;
      if (typeof a.f !== 'string' || !FORMACOES[a.f]) return 'Formação inválida.';
      const l = LeilaoElencos.importar(s.leilao);
      if (!l.mudarFormacao(id, a.f)) return 'Essa formação não cabe nos jogadores que você já tem.';
      s.leilao = l.exportar();
      return null;
    }
    case 'passo': {
      if (s.fase !== 'leilao' || !s.leilao) return null;
      const l = LeilaoElencos.importar(s.leilao);
      if (a.n === l.estado.n && l.passar(id)) s.leilao = l.exportar();
      return null;
    }
    case 'ajuste': {
      const t = s.times?.find((x) => x.id === id);
      const rodada = s.fase === 'ajuste' ? -1 : s.fase === 'pre' ? s.camp!.atual : null;
      if (!t || rodada === null || a.rodada !== rodada) return null;
      const aj = a.ajuste;
      if (!aj || !FORMACOES[aj.formacao] || ![1, 2, 3, 4, 5].includes(aj.mentalidade)) return 'Tática inválida.';
      if (!aplicarAjuste(t.escolhas, aj.titulares, aj.reservas ?? [])) return 'Escalação inválida.';
      t.ajuste = { titulares: aj.titulares, reservas: aj.reservas ?? [], formacao: aj.formacao, mentalidade: aj.mentalidade, pronto: !!aj.pronto };
      return null;
    }
    case 'resultados': {
      if (s.fase !== 'jogo' || !s.camp || a.rodada !== s.camp.atual) return null;
      const r = s.camp.rodadas[s.camp.atual];
      s.resultados ??= {};
      for (const j of r.jogos) {
        const res = a.res?.[j.id];
        if (!s.resultados[j.id] && res && Number.isInteger(res.gc) && Number.isInteger(res.gf)) s.resultados[j.id] = res;
      }
      return null;
    }
    case 'assisti': {
      if (s.fase === 'jogo' && s.camp && a.rodada === s.camp.atual && !s.assistiram!.includes(id)) s.assistiram!.push(id);
      return null;
    }
  }
}

function reiniciarLote(s: SalaLeilao, agora: number): void {
  s.prazo = agora + PRAZO_LANCE_MS;
  s.proxBot = agora + 700 + rngFor(s.seed, 'ritmo', agora).next() * 900;
  s.decididoEm = null;
}

/** Faz o tempo andar: prazos, bots, martelo, rodadas. Chamado a cada ação e a cada sinal dos aparelhos. */
export function avancarTempo(s: SalaLeilao, agora: number): void {
  for (let voltas = 0; voltas < 5; voltas++) {
    const antes = s.fase;
    if (s.fase === 'leilao') tempoLeilao(s, agora);
    else if (s.fase === 'ajuste') {
      if (agora >= s.prazo || todosProntos(s, agora)) {
        s.camp = iniciarCamp(s.participantes.length, s.cfg.formato, s.seed);
        abrirPre(s, agora);
      }
    } else if (s.fase === 'pre') {
      if (agora >= s.prazo || todosProntos(s, agora)) comecarRodada(s, agora);
    } else if (s.fase === 'jogo') tempoJogo(s, agora);
    if (s.fase === antes) return;
  }
}

function tempoLeilao(s: SalaLeilao, agora: number): void {
  const l = LeilaoElencos.importar(s.leilao!);
  if (l.estado.fim) return abrirAjuste(s, l, agora);
  const lote = l.estado.lote!;
  // quem saiu da sala desiste sozinho (para não segurar o lote até o fim do tempo)
  for (const t of l.estado.tecnicos) if (!t.bot && !online(s, t.id, agora) && l.podeCobrir(t) && !lote.passaram.includes(t.id)) l.passar(t.id);
  // prazo vencido: o martelo bate antes de qualquer bot agir (um lance agora renovaria um tempo que já acabou)
  if (agora >= s.prazo) {
    l.fecharLote();
    reiniciarLote(s, agora);
    s.leilao = l.exportar();
    if (l.estado.fim) abrirAjuste(s, l, agora);
    return;
  }
  // só sorteia a vez dos bots se algum bot ainda pode dar lance: sem isso, o estado mudava a cada segundo
  // e todo sinal regravava a sala inteira (disputando a gravação com os lances de verdade)
  const botsNoLote = l.estado.tecnicos.some((t) => t.bot && l.podeCobrir(t) && !lote.passaram.includes(t.id));
  if (botsNoLote && agora >= s.proxBot) {
    const rng = rngFor(s.seed, 'bots', l.estado.n, agora);
    const querem: { id: string; valor: number }[] = [];
    for (const t of l.estado.tecnicos) {
      if (!t.bot || !l.podeCobrir(t) || lote.passaram.includes(t.id)) continue;
      const v = l.decisaoBot(t.id, rng);
      if (v === null) l.passar(t.id);
      else querem.push({ id: t.id, valor: v });
    }
    s.proxBot = agora + 600 + rng.next() * 900;
    if (querem.length) {
      const b = querem[Math.floor(rng.next() * querem.length)];
      if (l.lance(b.id, b.valor)) {
        s.prazo = prazoAposLance(s.prazo, agora);
        s.decididoEm = null;
      }
    }
  }
  let martelo = agora >= s.prazo;
  if (!martelo && l.decidido()) {
    if (s.decididoEm === null) s.decididoEm = agora;
    else if (agora - s.decididoEm >= PAUSA_MARTELO_MS) martelo = true;
  } else if (!l.decidido()) s.decididoEm = null;
  if (martelo) {
    l.fecharLote();
    reiniciarLote(s, agora);
  }
  s.leilao = l.exportar();
  if (l.estado.fim) abrirAjuste(s, l, agora);
}

function abrirAjuste(s: SalaLeilao, l: LeilaoElencos, agora: number): void {
  s.times = s.participantes.map((p) => {
    // o time já sai escalado na formação que o técnico escolheu durante o leilão
    const formacao: Formacao = l.tecnico(p.id)?.formacao ?? '4-3-3';
    const escolhas = escalarLeilao(l.cartasDe(p.id), formacao);
    const tit = escolhas.filter((x) => x.vaga >= 0).sort((a, b) => a.vaga - b.vaga).map((x) => x.carta.id);
    return { id: p.id, escolhas, ajuste: { titulares: tit, reservas: escolhas.filter((x) => x.vaga < 0).map((x) => x.carta.id), formacao, mentalidade: 3 as Tatica['mentalidade'], pronto: p.bot } };
  });
  s.fase = 'ajuste';
  s.prazo = agora + PRAZO_AJUSTE_SALA_MS;
}

function todosProntos(s: SalaLeilao, agora: number): boolean {
  return (s.times ?? []).every((t) => {
    const p = s.participantes.find((x) => x.id === t.id)!;
    return p.bot || !online(s, p.id, agora) || t.ajuste.pronto;
  });
}

function abrirPre(s: SalaLeilao, agora: number): void {
  s.fase = 'pre';
  s.prazo = agora + PRAZO_PRE_RODADA_MS;
  for (const t of s.times!) if (!s.participantes.find((p) => p.id === t.id)!.bot) t.ajuste = { ...t.ajuste, pronto: false };
}

function comecarRodada(s: SalaLeilao, agora: number): void {
  s.fase = 'jogo';
  s.resultados = {};
  s.assistiram = [];
  s.inicioJogos = agora + ESPERA_INICIO_JOGOS_MS;
  s.prazo = s.inicioJogos + DURACAO_JOGOS_MS;
}

function tempoJogo(s: SalaLeilao, agora: number): void {
  const camp = s.camp!;
  const r = camp.rodadas[camp.atual];
  const completos = r.jogos.every((j) => s.resultados?.[j.id]);
  if (!completos) return;
  // fecha quando todos que estão na sala terminaram de assistir (ou o tempo da rodada acabou)
  const assistiram = humanos(s).every((p) => !online(s, p.id, agora) || s.assistiram!.includes(p.id));
  if (agora < s.prazo && !assistiram) return;
  for (const j of r.jogos) registrarJogo(camp, j.id, s.resultados![j.id]);
  s.resultados = undefined;
  s.assistiram = undefined;
  s.inicioJogos = undefined;
  avancarCamp(camp);
  if (camp.campeao !== null) s.fase = 'fim';
  else abrirPre(s, agora);
}

/** Entradas das partidas da rodada em jogo (iguais em qualquer aparelho: todos chegam ao mesmo resultado). */
export function inputsDaRodada(s: SalaLeilao): { jogo: string; input: MatchInput }[] {
  if (!s.camp || !s.times || (s.fase !== 'jogo' && s.fase !== 'pre')) return [];
  const r = s.camp.rodadas[s.camp.atual];
  const ficha = (i: number) => {
    const t = s.times![i];
    const esc = aplicarAjuste(t.escolhas, t.ajuste.titulares, t.ajuste.reservas) ?? t.escolhas;
    // todos os times escalados pela IA nas trocas durante o jogo (os técnicos assistem)
    return fichaLeilao(i, s.participantes[i].nome, t.ajuste.formacao, t.ajuste.mentalidade, esc, true);
  };
  return r.jogos.map((j) => ({ jogo: j.id, input: JSON.parse(JSON.stringify(inputCamp(ficha(j.casa), ficha(j.fora), `${s.seed}:${j.id}`, r.decisiva))) as MatchInput }));
}

/**
 * Só os jogadores que o leilão pode usar (os lotes e as sobras), para mandar ao servidor um pacote pequeno:
 * o banco do Mundo inteiro tem milhares de cartas.
 */
export function recortarPool(pool: CartaDraft[], tecnicos: number): CartaDraft[] {
  const ordenado = [...pool].sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1));
  const out: CartaDraft[] = [];
  for (const s of ['GOL', 'DEF', 'MEI', 'ATA'] as const) {
    const doSetor = ordenado.filter((c) => setorDe(c.pos) === s);
    const lotes = ofertaSetor(tecnicos, s);
    out.push(...doSetor.slice(0, lotes), ...doSetor.slice(lotes).slice(-sobrasSetor(tecnicos, s)));
  }
  // os cortes de raridade usam o banco inteiro: guarda uma carta de cada corte para que fiquem iguais
  const n = ordenado.length;
  for (const f of [0.03, 0.15, 0.45]) {
    const c = ordenado[Math.min(n - 1, Math.floor(n * f))];
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}

export function publico(s: SalaLeilao, agora: number): PublicoSala {
  const camp = s.camp ? (JSON.parse(JSON.stringify(s.camp)) as EstadoCamp) : undefined;
  return {
    codigo: s.codigo,
    fase: s.fase,
    dono: s.dono,
    cfg: s.cfg,
    bots: s.bots,
    participantes: s.participantes.map((p) => ({ id: p.id, nome: p.nome, bot: p.bot, online: p.bot || online(s, p.id, agora) })),
    agora,
    prazo: s.prazo,
    ...(s.leilao ? { leilao: s.leilao.estado } : {}),
    ...(camp ? { camp, nomes: s.participantes.map((p) => p.nome) } : {}),
    ...(s.times ? { prontos: s.times.filter((t) => t.ajuste.pronto).map((t) => t.id) } : {}),
    ...(s.inicioJogos ? { inicioJogos: s.inicioJogos } : {}),
    ...(s.fase === 'jogo' && s.camp ? { faltamResultados: !s.camp.rodadas[s.camp.atual].jogos.every((j) => s.resultados?.[j.id]) } : {}),
  };
}

export function privado(s: SalaLeilao, id: string): PrivadoSala {
  const t = s.times?.find((x) => x.id === id);
  return t ? { escolhas: t.escolhas, ajuste: t.ajuste } : {};
}
