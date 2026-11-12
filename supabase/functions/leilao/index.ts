// Função `leilao`: as salas do Leilão de elencos rodam aqui, com o relógio do servidor. Cada aparelho manda
// ações (entrar, lance, passo, ajuste…) e um sinal a cada segundo; a função aplica as regras, grava a sala na
// tabela leilao_salas e avisa os aparelhos pelo Realtime. Nenhum aparelho conduz o leilão.
// Publicar: npm run build:funcao-leilao && npx supabase functions deploy leilao
import { createClient } from 'npm:@supabase/supabase-js@2';
import { tratar, type Armazem } from './nucleo.ts';

const URL_SB = Deno.env.get('SUPABASE_URL')!;
const CHAVE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(URL_SB, CHAVE, { auth: { persistSession: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const armazem: Armazem = {
  async ler(codigo) {
    const { data, error } = await db.from('leilao_salas').select('estado, versao').eq('codigo', codigo).maybeSingle();
    if (error) throw error;
    return data;
  },
  async gravar(codigo, estado, versao) {
    const { data, error } = await db.from('leilao_salas').update({ estado, versao: versao + 1, atualizado_em: new Date().toISOString() }).eq('codigo', codigo).eq('versao', versao).select('codigo');
    if (error) throw error;
    return (data ?? []).length === 1;
  },
  async publicas() {
    // só salas públicas, ainda na espera, com sinal nos últimos 2 minutos
    const desde = new Date(Date.now() - 2 * 60_000).toISOString();
    const { data, error } = await db.from('leilao_salas').select('codigo, estado').eq('estado->>fase', 'sala').eq('estado->cfg->>publica', 'true').gte('atualizado_em', desde).order('atualizado_em', { ascending: false }).limit(30);
    if (error) throw error;
    return data ?? [];
  },
  async criar(codigo, estado) {
    const { error } = await db.from('leilao_salas').insert({ codigo, estado, versao: 0 });
    if (error?.code === '23505') return false;
    if (error) throw error;
    // limpeza: salas paradas há mais de 2 dias
    void db.from('leilao_salas').delete().lt('atualizado_em', new Date(Date.now() - 2 * 86_400_000).toISOString());
    return true;
  },
};

async function avisar(codigo: string, publico: unknown) {
  await fetch(`${URL_SB}/realtime/v1/api/broadcast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CHAVE, Authorization: `Bearer ${CHAVE}` },
    body: JSON.stringify({ messages: [{ topic: `leilao-${codigo}`, event: 'l', payload: publico }] }),
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return new Response(JSON.stringify({ erro: 'Método não permitido.' }), { status: 405, headers: { ...CORS, 'Content-Type': 'application/json' } });
  let pedido;
  try {
    pedido = await req.json();
  } catch {
    return new Response(JSON.stringify({ erro: 'JSON inválido.' }), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
  try {
    // o aviso em tempo real termina depois da resposta (EdgeRuntime.waitUntil), sem atrasar quem chamou
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
    const r = await tratar(pedido, armazem, () => Date.now(), avisar, runtime ? (t) => runtime.waitUntil(t) : undefined);
    return new Response(JSON.stringify(r.corpo), { status: r.status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ erro: 'Falha no servidor do leilão.' }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
});
