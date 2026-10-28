import { exigirSupabase, supabase } from './supabase';
import type { ResumoSolo } from './telemetria';

const URL_SB = import.meta.env.VITE_SUPABASE_URL as string | undefined;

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

// ───────────── apoiadores (migração 0012) ─────────────

export interface Apoiador {
  email: string;
  nome: string | null;
  desde: string;
  ate: string | null;
  ativo: boolean;
  obs: string | null;
}

export async function adminApoiadores(): Promise<Apoiador[]> {
  const { data, error } = await exigirSupabase().rpc('admin_apoiadores');
  if (error) throw new Error(error.message);
  return data as Apoiador[];
}

/** Libera (ou renova) o apoio de uma conta; `meses` null = sem validade. */
export async function liberarApoiador(email: string, meses: number | null, obs: string): Promise<void> {
  const { error } = await exigirSupabase().rpc('admin_apoiador', { p_email: email, p_meses: meses, p_obs: obs || null });
  if (error) throw new Error(error.message);
}

export async function removerApoiador(email: string): Promise<void> {
  const { error } = await exigirSupabase().rpc('admin_remover_apoiador', { p_email: email });
  if (error) throw new Error(error.message);
}
