-- Fale com a gente: conversa de suporte entre cada jogador (com conta) e o admin geral.
-- Uma conversa por conta (user_id); cada mensagem é do jogador ('usuario') ou do admin ('admin').
-- `lida` vale para quem recebe: mensagem do admin lida pelo jogador, mensagem do jogador lida pelo admin.

create table if not exists public.suporte_mensagens (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  de text not null check (de in ('usuario', 'admin')),
  texto text not null check (char_length(texto) between 1 and 1000),
  criado timestamptz not null default now(),
  lida boolean not null default false
);
create index if not exists suporte_user on public.suporte_mensagens (user_id, id);
create index if not exists suporte_pendentes on public.suporte_mensagens (de) where not lida;
alter table public.suporte_mensagens enable row level security;
revoke all on public.suporte_mensagens from anon, authenticated;

-- ───────────── jogador ─────────────

create or replace function public.suporte_enviar(p_texto text)
returns json
language plpgsql security definer set search_path = public as $$
declare
  t text := btrim(coalesce(p_texto, ''));
  n integer;
  m public.suporte_mensagens;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para falar com a gente.'; end if;
  if char_length(t) = 0 then raise exception 'Escreva uma mensagem.'; end if;
  if char_length(t) > 1000 then raise exception 'Mensagem muito longa (máximo de 1000 caracteres).'; end if;
  select count(*) into n from suporte_mensagens where user_id = auth.uid() and de = 'usuario' and criado > now() - interval '1 hour';
  if n >= 20 then raise exception 'Muitas mensagens seguidas. Tente de novo daqui a pouco.'; end if;
  insert into suporte_mensagens (user_id, de, texto) values (auth.uid(), 'usuario', t) returning * into m;
  return json_build_object('id', m.id, 'de', m.de, 'texto', m.texto, 'criado', m.criado, 'lida', m.lida);
end;
$$;
revoke execute on function public.suporte_enviar(text) from public, anon;
grant execute on function public.suporte_enviar(text) to authenticated;

-- as últimas 200 mensagens da conversa (p_depois: só as mais novas que esse id)
create or replace function public.suporte_minhas(p_depois bigint default 0)
returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', x.id, 'de', x.de, 'texto', x.texto, 'criado', x.criado, 'lida', x.lida) order by x.id), '[]')
  from (select * from suporte_mensagens where user_id = auth.uid() and id > coalesce(p_depois, 0) order by id desc limit 200) x
$$;
revoke execute on function public.suporte_minhas(bigint) from public, anon;
grant execute on function public.suporte_minhas(bigint) to authenticated;

create or replace function public.suporte_marcar_lidas()
returns void
language sql security definer set search_path = public as $$
  update suporte_mensagens set lida = true where user_id = auth.uid() and de = 'admin' and not lida
$$;
revoke execute on function public.suporte_marcar_lidas() from public, anon;
grant execute on function public.suporte_marcar_lidas() to authenticated;

-- respostas novas para o jogador; para o admin, quantas conversas têm mensagem nova (null para os demais)
create or replace function public.suporte_resumo()
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'nao_lidas', (select count(*) from suporte_mensagens where user_id = auth.uid() and de = 'admin' and not lida),
    'admin', case when public.eh_superadmin() then (select count(distinct user_id) from suporte_mensagens where de = 'usuario' and not lida) end
  )
$$;
revoke execute on function public.suporte_resumo() from public, anon;
grant execute on function public.suporte_resumo() to authenticated;

-- ───────────── admin geral ─────────────

create or replace function public.admin_suporte_conversas()
returns json
language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  select coalesce(json_agg(c order by c.ultima_em desc), '[]') into r from (
    select m.user_id, u.email, p.nome,
      (array_agg(m.texto order by m.id desc))[1] as ultima,
      (array_agg(m.de order by m.id desc))[1] as ultima_de,
      max(m.criado) as ultima_em,
      count(*) filter (where m.de = 'usuario' and not m.lida) as nao_lidas,
      exists (select 1 from apoiadores a where a.user_id = m.user_id and (a.ate is null or a.ate > now())) as apoiador
    from suporte_mensagens m
    join auth.users u on u.id = m.user_id
    left join profiles p on p.id = m.user_id
    group by m.user_id, u.email, p.nome
    order by max(m.criado) desc
    limit 200
  ) c;
  return r;
end;
$$;
revoke execute on function public.admin_suporte_conversas() from public, anon;
grant execute on function public.admin_suporte_conversas() to authenticated;

-- abre a conversa (e marca as mensagens do jogador como lidas)
create or replace function public.admin_suporte_conversa(p_user uuid)
returns json
language plpgsql security definer set search_path = public as $$
declare r json;
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  update suporte_mensagens set lida = true where user_id = p_user and de = 'usuario' and not lida;
  select json_build_object(
    'email', u.email,
    'nome', p.nome,
    'apoiador', exists (select 1 from apoiadores a where a.user_id = p_user and (a.ate is null or a.ate > now())),
    'mensagens', coalesce((select json_agg(json_build_object('id', x.id, 'de', x.de, 'texto', x.texto, 'criado', x.criado, 'lida', x.lida) order by x.id)
      from (select * from suporte_mensagens where user_id = p_user order by id desc limit 200) x), '[]')
  ) into r
  from auth.users u left join profiles p on p.id = u.id where u.id = p_user;
  return r;
end;
$$;
revoke execute on function public.admin_suporte_conversa(uuid) from public, anon;
grant execute on function public.admin_suporte_conversa(uuid) to authenticated;

create or replace function public.admin_suporte_responder(p_user uuid, p_texto text)
returns json
language plpgsql security definer set search_path = public as $$
declare
  t text := btrim(coalesce(p_texto, ''));
  m public.suporte_mensagens;
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  if char_length(t) = 0 or char_length(t) > 1000 then raise exception 'A mensagem precisa ter de 1 a 1000 caracteres.'; end if;
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'Conta não encontrada.'; end if;
  insert into suporte_mensagens (user_id, de, texto) values (p_user, 'admin', t) returning * into m;
  return json_build_object('id', m.id, 'de', m.de, 'texto', m.texto, 'criado', m.criado, 'lida', m.lida);
end;
$$;
revoke execute on function public.admin_suporte_responder(uuid, text) from public, anon;
grant execute on function public.admin_suporte_responder(uuid, text) to authenticated;

-- começa uma conversa com uma conta pelo e-mail (devolve o id da conta)
create or replace function public.admin_suporte_iniciar(p_email text, p_texto text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
  t text := btrim(coalesce(p_texto, ''));
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  select id into uid from auth.users where lower(email) = lower(btrim(p_email));
  if uid is null then raise exception 'Nenhuma conta com o e-mail %.', p_email; end if;
  if char_length(t) = 0 or char_length(t) > 1000 then raise exception 'A mensagem precisa ter de 1 a 1000 caracteres.'; end if;
  insert into suporte_mensagens (user_id, de, texto) values (uid, 'admin', t);
  return uid;
end;
$$;
revoke execute on function public.admin_suporte_iniciar(text, text) from public, anon;
grant execute on function public.admin_suporte_iniciar(text, text) to authenticated;

create or replace function public.admin_suporte_apagar(p_user uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  delete from suporte_mensagens where user_id = p_user;
end;
$$;
revoke execute on function public.admin_suporte_apagar(uuid) from public, anon;
grant execute on function public.admin_suporte_apagar(uuid) to authenticated;
