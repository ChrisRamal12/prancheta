// Ações que precisam da chave de serviço: apagar liga (com os snapshots no Storage), redefinir senha
// e limpar as contas criadas pelos testes E2E. Quem chama é identificado pelo token do login.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function resposta(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

async function apagarLiga(sb: SupabaseClient, liga: string) {
  // snapshots da liga no Storage (o SQL não apaga arquivos)
  const { data: arqs } = await sb.storage.from('snapshots').list(liga, { limit: 100 });
  if (arqs?.length) await sb.storage.from('snapshots').remove(arqs.map((a) => `${liga}/${a.name}`));
  const { error } = await sb.from('leagues').delete().eq('id', liga);
  if (error) throw new Error(error.message);
}

/** Senha temporária legível (sem caracteres ambíguos). */
function senhaTemporaria(): string {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const b = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(b, (x) => abc[x % abc.length]).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido.' });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: quem } = await sb.auth.getUser(token);
  const eu = quem?.user;
  if (!eu) return resposta(401, { erro: 'Faça login.' });
  let dados: { acao?: string; liga?: string; usuario?: string };
  try {
    dados = await req.json();
  } catch {
    return resposta(400, { erro: 'JSON inválido.' });
  }
  const { data: sa } = await sb.from('super_admins').select('user_id').eq('user_id', eu.id).maybeSingle();
  const superadmin = !!sa;
  try {
    if (dados.acao === 'apagar_liga') {
      const { data: l } = await sb.from('leagues').select('id,admin_id,nome').eq('id', dados.liga ?? '').maybeSingle();
      if (!l) return resposta(404, { erro: 'Liga não encontrada.' });
      // o admin geral apaga qualquer liga; o admin da liga apaga a própria
      if (!superadmin && l.admin_id !== eu.id) return resposta(403, { erro: 'Só o admin da liga pode apagá-la.' });
      await apagarLiga(sb, l.id);
      return resposta(200, { ok: true, nome: l.nome });
    }
    if (!superadmin) return resposta(403, { erro: 'Apenas o admin geral.' });
    if (dados.acao === 'redefinir_senha') {
      const senha = senhaTemporaria();
      const { error } = await sb.auth.admin.updateUserById(dados.usuario ?? '', { password: senha });
      if (error) throw new Error(error.message);
      return resposta(200, { ok: true, senha });
    }
    if (dados.acao === 'limpar_testes') {
      // contas dos testes automáticos (e2e-…@prancheta.test) e as ligas que elas administram
      // primeiro lista tudo (apagar durante a paginação pularia contas)
      const teste: string[] = [];
      for (let pagina = 1; pagina < 50; pagina++) {
        const { data, error } = await sb.auth.admin.listUsers({ page: pagina, perPage: 200 });
        if (error) throw new Error(error.message);
        teste.push(...data.users.filter((u) => /^e2e-.+@prancheta\.test$/.test(u.email ?? '')).map((u) => u.id));
        if (data.users.length < 200) break;
      }
      let ligas = 0;
      for (const id of teste) {
        const { data: suas } = await sb.from('leagues').select('id').eq('admin_id', id);
        for (const l of suas ?? []) {
          await apagarLiga(sb, l.id);
          ligas++;
        }
        await sb.auth.admin.deleteUser(id);
      }
      return resposta(200, { ok: true, contas: teste.length, ligas });
    }
    return resposta(400, { erro: 'Ação desconhecida.' });
  } catch (e) {
    return resposta(500, { erro: e instanceof Error ? e.message : String(e) });
  }
});
