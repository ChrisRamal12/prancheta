import { visitante } from './telemetria';

/**
 * Ranking público de técnicos (migração 0009): melhor carreira solo de técnico de cada conta.
 * O cliente do Supabase é carregado sob demanda, como na telemetria.
 */
const configurado = !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_ANON_KEY;
const cliente = () => import('./supabase').then((m) => m.supabase);

export interface LinhaRanking {
  pos: number;
  nome: string;
  clube: string;
  clube_nome: string | null;
  divisao: string | null;
  selecao: string | null;
  rep: number | null;
  titulos: number | null;
  jogos: number | null;
  aproveitamento: number | null;
  ano: number | null;
  eu: boolean;
}
export interface Ranking {
  top: LinhaRanking[];
  /** contas no ranking */
  total: number;
  /** técnicos jogando nos últimos 30 dias (com ou sem conta) */
  jogando: number;
  /** posição da conta logada */
  minha: { pos: number; clube_nome: string | null; rep: number | null; titulos: number | null } | null;
  /** sem conta: onde a melhor carreira deste navegador ficaria */
  possivel?: { pos: number; clube_nome: string | null; rep: number | null; titulos: number | null; tecnico: string | null } | null;
}

export const rankingDisponivel = configurado;

export async function buscarRanking(): Promise<Ranking | null> {
  if (!configurado) return null;
  const sb = await cliente();
  if (!sb) return null;
  const { data, error } = await sb.rpc('ranking_tecnicos', { p_visitante: visitante() });
  if (error) return null; // migração ainda não aplicada ou sem rede: a tela segue sem o ranking
  return data as Ranking;
}

// ───────────── ranking por jogo (migração 0010) ─────────────

export type Recorte = 'semana' | 'temporada' | 'carreira';

export interface LinhaPontos {
  pos: number;
  nome: string;
  pontos: number;
  jogos: number;
  v: number;
  e: number;
  d: number;
  titulos: number;
  clube: string | null;
  clube_nome: string | null;
  divisao: string | null;
  ano: number | null;
  eu: boolean;
}
export interface RankingPontos {
  recorte: Recorte;
  top: LinhaPontos[];
  total: number;
  jogando: number;
  minha: { pos: number; pontos: number } | null;
  possivel?: { pos: number; pontos: number } | null;
}

/** Ranking por pontos de jogo; null se a migração 0010 ainda não estiver no servidor (a tela usa o ranking por reputação). */
export async function buscarRankingPontos(recorte: Recorte): Promise<RankingPontos | null> {
  if (!configurado) return null;
  const sb = await cliente();
  if (!sb) return null;
  const { data, error } = await sb.rpc('ranking_pontos', { p_recorte: recorte, p_visitante: visitante() });
  if (error) return null;
  return data as RankingPontos;
}

/** Sessão atual (null sem conta ou sem Supabase). */
export async function sessaoAtual(): Promise<{ id: string; nome: string } | null> {
  if (!configurado) return null;
  const sb = await cliente();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  const s = data.session;
  return s ? { id: s.user.id, nome: (s.user.user_metadata?.nome as string) ?? '' } : null;
}

/** Depois de entrar/criar conta: as carreiras deste navegador passam a ser da conta. */
export async function vincularCarreiras(): Promise<void> {
  const sb = await cliente();
  await sb?.rpc('vincular_visitante', { p_visitante: visitante() }).then(
    () => {},
    () => {},
  );
}

export async function criarContaOuEntrar(modo: 'cadastrar' | 'entrar', nome: string, email: string, senha: string): Promise<void> {
  const m = await import('./supabase');
  if (modo === 'cadastrar') await m.cadastrar(nome, email, senha);
  else await m.entrar(email, senha);
  await vincularCarreiras();
}

// ───────────── quando mostrar o convite para criar conta ─────────────

const CHAVE = 'prancheta-convite-conta';
const INTERVALO = 3 * 24 * 3600 * 1000;

/** Navegador controlado por teste não vê o convite (atrapalharia os E2E), salvo o teste do próprio convite. */
function robo(): boolean {
  try {
    return navigator.webdriver && localStorage.getItem('prancheta-e2e-convite') !== '1';
  } catch {
    return navigator.webdriver;
  }
}

/** Pode mostrar o convite agora? No máximo uma vez a cada 3 dias, e nunca para quem já tem conta. */
export function podeConvidar(): boolean {
  if (!configurado || robo()) return false;
  try {
    return Date.now() - Number(localStorage.getItem(CHAVE) ?? 0) > INTERVALO;
  } catch {
    return false;
  }
}

export function marcarConvite(): void {
  try {
    localStorage.setItem(CHAVE, String(Date.now()));
  } catch {
    /* sem armazenamento: o convite pode voltar, sem problema */
  }
}
