// Cadastro de treinadores: cria a conta já confirmada (o SMTP padrão do plano gratuito
// tem limite de poucos e-mails por hora), depois o cliente faz login com e-mail e senha.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function resposta(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido.' });
  let dados: { email?: string; senha?: string; nome?: string };
  try {
    dados = await req.json();
  } catch {
    return resposta(400, { erro: 'JSON inválido.' });
  }
  const email = String(dados.email ?? '').trim().toLowerCase();
  const senha = String(dados.senha ?? '');
  const nome = String(dados.nome ?? '').trim().slice(0, 40);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return resposta(400, { erro: 'E-mail inválido.' });
  if (senha.length < 6) return resposta(400, { erro: 'A senha precisa ter ao menos 6 caracteres.' });
  if (!nome) return resposta(400, { erro: 'Informe seu nome de treinador.' });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { nome } });
  if (error) {
    const msg = /already|registered|exists/i.test(error.message) ? 'Este e-mail já tem conta. Faça login.' : error.message;
    return resposta(400, { erro: msg });
  }
  await admin.from('profiles').upsert({ id: data.user.id, nome });
  return resposta(200, { ok: true });
});
