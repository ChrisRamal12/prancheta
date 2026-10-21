import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigurado = !!url && !!chave;

export const supabase: SupabaseClient | null = supabaseConfigurado ? createClient(url!, chave!, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

export function exigirSupabase(): SupabaseClient {
  if (!supabase) throw new Error('Multiplayer não configurado (defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY).');
  return supabase;
}

export async function cadastrar(nome: string, email: string, senha: string): Promise<void> {
  const sb = exigirSupabase();
  const r = await fetch(`${url}/functions/v1/cadastro`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: chave!, Authorization: `Bearer ${chave}` },
    body: JSON.stringify({ nome, email, senha }),
  });
  const j = (await r.json().catch(() => ({}))) as { erro?: string };
  if (!r.ok) throw new Error(j.erro ?? 'Falha no cadastro.');
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error(error.message);
}

export async function entrar(email: string, senha: string): Promise<void> {
  const { error } = await exigirSupabase().auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message);
}
