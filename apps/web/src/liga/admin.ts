import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { exigirSupabase, supabase } from './supabase';
import { useLiga } from './ligaStore';

const URL_SB = import.meta.env.VITE_SUPABASE_URL as string | undefined;

/** Id aleatório deste navegador (conta acessos sem precisar de login, inclusive no modo solo). */
export function visitante(): string {
  try {
    let v = localStorage.getItem('prancheta-visitante');
    if (!v) {
      v = crypto.randomUUID();
      localStorage.setItem('prancheta-visitante', v);
    }
    return v;
  } catch {
    return (visitanteSessao ??= crypto.randomUUID());
  }
}
let visitanteSessao: string | undefined;

/** Avisa o servidor, a cada minuto com a aba visível, que este navegador está no jogo (admin geral: online e acessos). */
export function usePresenca(): void {
  const { pathname } = useLocation();
  const liga = useLiga((s) => s.liga?.id ?? null);
  useEffect(() => {
    if (!supabase) return;
    const sb = supabase;
    const enviar = () => {
      if (document.visibilityState !== 'visible') return;
      void sb.rpc('ping', { p_visitante: visitante(), p_pagina: pathname, p_liga: liga }).then(
        () => {},
        () => {},
      );
    };
    enviar();
    const t = setInterval(enviar, 60_000);
    document.addEventListener('visibilitychange', enviar);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', enviar);
    };
  }, [pathname, liga]);
}

export async function souSuperadmin(): Promise<boolean> {
  if (!supabase) return false;
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return false;
  const { data } = await supabase.rpc('eh_superadmin');
  return data === true;
}

export interface Resumo {
  online: number;
  online_logados: number;
  contas: number;
  contas_teste: number;
  ligas: number;
  ligas_online: number;
  por_dia: { dia: string; visitantes: number; logados: number }[];
}

export interface UsuarioAdmin {
  id: string;
  email: string;
  nome: string;
  criado: string;
  ultimo_login: string | null;
  ultimo_visto: string | null;
  ip: string | null;
  online: boolean;
  ligas: number;
  teste: boolean;
}

export interface FichaUsuario {
  ligas: { id: string; nome: string; clube: string | null; selecao: string | null; turno: number; dia: number; admin: boolean; ativo: boolean; publica: boolean; avancado_em: string }[];
  acessos: { dia: string; ip: string | null; ultimo: string }[];
  aparelhos: { agente: string | null; ip: string | null; ultimo: string; pagina: string | null }[];
}

export interface LigaAdmin {
  id: string;
  nome: string;
  codigo: string;
  turno: number;
  dia: number;
  status: string;
  publica: boolean;
  tem_senha: boolean;
  auto_modo: 'off' | 'intervalo' | 'horarios';
  auto_intervalo: number | null;
  auto_horarios: number[];
  criado_em: string;
  avancado_em: string;
  admin: string;
  admin_id: string;
  teste: boolean;
  online: boolean;
  ultimo_acesso: string | null;
  membros: { user_id: string; nome: string; clube: string | null; selecao: string | null; ativo: boolean; online: boolean }[];
}

async function rpc<T>(nome: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await exigirSupabase().rpc(nome, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const adminResumo = () => rpc<Resumo>('admin_resumo');
export const adminUsuarios = () => rpc<UsuarioAdmin[]>('admin_usuarios');
export const adminUsuario = (id: string) => rpc<FichaUsuario>('admin_usuario', { p_user: id });
export const adminLigas = () => rpc<LigaAdmin[]>('admin_ligas');

/** Ações com a chave de serviço (função `admin` no Supabase). */
async function acao<T>(corpo: Record<string, unknown>): Promise<T> {
  const sb = exigirSupabase();
  const { data: s } = await sb.auth.getSession();
  const token = s.session?.access_token;
  if (!token) throw new Error('Faça login.');
  const r = await fetch(`${URL_SB}/functions/v1/admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string },
    body: JSON.stringify(corpo),
  });
  const j = (await r.json().catch(() => ({}))) as T & { erro?: string };
  if (!r.ok) throw new Error(j.erro ?? 'Falha na ação.');
  return j;
}

/** Apaga uma liga (o admin geral apaga qualquer uma; o admin da liga, a própria). Não tem volta. */
export const apagarLiga = (liga: string) => acao<{ ok: true; nome: string }>({ acao: 'apagar_liga', liga });
/** Gera uma senha temporária para o usuário e devolve para o admin repassar. */
export const redefinirSenha = (usuario: string) => acao<{ ok: true; senha: string }>({ acao: 'redefinir_senha', usuario });
export const limparContasTeste = () => acao<{ ok: true; contas: number; ligas: number }>({ acao: 'limpar_testes' });

export interface ResumoSolo {
  tecnico?: string;
  clube?: string;
  clube_nome?: string;
  divisao?: string | null;
  selecao?: string | null;
  dia?: number;
  ano?: number;
  rep?: number;
  titulos?: number;
  jogos?: number;
  aproveitamento?: number;
  caixa?: number;
  apagada?: boolean;
}

const ultimoEnvio = new Map<string, number>();

/**
 * Resumo da carreira solo para o admin geral (o save continua só no aparelho).
 * No máximo um envio a cada 5 minutos por carreira; erros são ignorados (não atrapalham o jogo).
 */
export function reportarSolo(slot: string, dados: ResumoSolo, forcar = false): void {
  if (!supabase) return;
  const agora = Date.now();
  if (!forcar && agora - (ultimoEnvio.get(slot) ?? 0) < 5 * 60_000) return;
  ultimoEnvio.set(slot, agora);
  void supabase.rpc('reportar_solo', { p_visitante: visitante(), p_slot: slot, p_dados: dados }).then(
    () => {},
    () => {},
  );
}

export interface CarreiraSolo extends Required<Omit<ResumoSolo, 'divisao' | 'selecao'>> {
  visitante: string;
  slot: string;
  divisao: string | null;
  selecao: string | null;
  criado: string;
  atualizado: string;
  ip: string | null;
  email: string | null;
  online: boolean;
}
export const adminSolo = () => rpc<CarreiraSolo[]>('admin_solo');
