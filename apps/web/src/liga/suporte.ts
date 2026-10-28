import { useEffect } from 'react';
import { create } from 'zustand';

/**
 * "Fale com a gente" (migração 0013): conversa de suporte entre o jogador (com conta) e o admin geral.
 * O cliente do Supabase é carregado sob demanda, como na telemetria.
 */
const configurado = !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_ANON_KEY;
const cliente = () => import('./supabase').then((m) => m.supabase);

export const suporteDisponivel = configurado;
export const MAX_MENSAGEM = 1000;

export interface Mensagem {
  id: number;
  de: 'usuario' | 'admin';
  texto: string;
  criado: string;
  lida: boolean;
}

export interface ConversaResumo {
  user_id: string;
  email: string;
  nome: string | null;
  ultima: string;
  ultima_de: 'usuario' | 'admin';
  ultima_em: string;
  nao_lidas: number;
  apoiador: boolean;
}

export interface ConversaAberta {
  email: string;
  nome: string | null;
  apoiador: boolean;
  mensagens: Mensagem[];
}

interface Resumo {
  /** respostas do admin que o jogador ainda não leu */
  naoLidas: number;
  /** só para o admin geral: conversas com mensagem nova (null para os demais) */
  admin: number | null;
}

export const useSuporte = create<Resumo>(() => ({ naoLidas: 0, admin: null }));

async function rpc<T>(nome: string, args?: Record<string, unknown>): Promise<T> {
  const sb = await cliente();
  if (!sb) throw new Error('O servidor do jogo não está configurado.');
  const { data, error } = await sb.rpc(nome, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Conta atual (null sem conta). */
export async function emailDaConta(): Promise<string | null> {
  if (!configurado) return null;
  const sb = await cliente();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  return data.session?.user.email ?? null;
}

/** Atualiza o contador de mensagens novas (sem conta ou sem rede, fica como estava). */
export async function atualizarResumo(): Promise<void> {
  if (!configurado) return;
  try {
    const sb = await cliente();
    const { data: s } = (await sb?.auth.getSession()) ?? { data: { session: null } };
    if (!s.session) return useSuporte.setState({ naoLidas: 0, admin: null });
    const { data, error } = (await sb?.rpc('suporte_resumo')) ?? { data: null, error: null };
    if (error || !data) return;
    const r = data as { nao_lidas?: number; admin?: number | null };
    useSuporte.setState({ naoLidas: r.nao_lidas ?? 0, admin: r.admin ?? null });
  } catch {
    /* sem rede ou sem a migração: o jogo segue normal */
  }
}

/** Confere mensagens novas a cada minuto (com a aba visível) e ao voltar para a aba. */
export function useResumoSuporte(): void {
  useEffect(() => {
    if (!configurado) return;
    const agora = () => {
      if (document.visibilityState === 'visible') void atualizarResumo();
    };
    const primeiro = setTimeout(agora, 3000);
    const t = setInterval(agora, 60_000);
    document.addEventListener('visibilitychange', agora);
    return () => {
      clearTimeout(primeiro);
      clearInterval(t);
      document.removeEventListener('visibilitychange', agora);
    };
  }, []);
}

// ───────────── jogador ─────────────

export const minhasMensagens = async () => (await rpc<Mensagem[] | null>('suporte_minhas', { p_depois: 0 })) ?? [];
export const enviarMensagem = (texto: string) => rpc<Mensagem>('suporte_enviar', { p_texto: texto });
export async function marcarLidas(): Promise<void> {
  await rpc('suporte_marcar_lidas');
  await atualizarResumo();
}

// ───────────── admin geral ─────────────

export const adminConversas = async () => (await rpc<ConversaResumo[] | null>('admin_suporte_conversas')) ?? [];
export const adminConversa = async (id: string) => {
  const r = await rpc<ConversaAberta>('admin_suporte_conversa', { p_user: id });
  await atualizarResumo();
  return r;
};
export const adminResponder = (id: string, texto: string) => rpc<Mensagem>('admin_suporte_responder', { p_user: id, p_texto: texto });
/** Começa uma conversa pelo e-mail da conta; devolve o id da conta. */
export const adminIniciar = (email: string, texto: string) => rpc<string>('admin_suporte_iniciar', { p_email: email, p_texto: texto });
export const adminApagarConversa = (id: string) => rpc<null>('admin_suporte_apagar', { p_user: id });
