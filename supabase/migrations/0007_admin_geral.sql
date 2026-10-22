-- Admin geral (dono do jogo): presença, acessos por dia, usuários, ligas e exclusão de ligas.

create table if not exists public.super_admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.super_admins enable row level security;
revoke all on public.super_admins from anon, authenticated;
insert into public.super_admins (user_id)
select id from auth.users where email = 'ramalmaestrechristopher@gmail.com'
on conflict do nothing;

create or replace function public.eh_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from super_admins where user_id = auth.uid());
$$;
revoke execute on function public.eh_superadmin() from public, anon;
grant execute on function public.eh_superadmin() to authenticated;

-- Presença: um registro por navegador (visitante = id aleatório guardado no aparelho), atualizado a cada minuto.
create table if not exists public.presenca (
  visitante text primary key check (char_length(visitante) between 8 and 64),
  user_id uuid references auth.users on delete set null,
  ip text,
  agente text,
  pagina text,
  liga uuid,
  ultimo timestamptz not null default now()
);
create index if not exists presenca_ultimo on public.presenca (ultimo desc);
create index if not exists presenca_user on public.presenca (user_id);

-- Acessos por dia (1 linha por navegador por dia).
create table if not exists public.acessos (
  visitante text not null,
  dia date not null,
  user_id uuid references auth.users on delete set null,
  ip text,
  primeiro timestamptz not null default now(),
  ultimo timestamptz not null default now(),
  primary key (visitante, dia)
);
create index if not exists acessos_dia on public.acessos (dia);
alter table public.presenca enable row level security;
alter table public.acessos enable row level security;
revoke all on public.presenca, public.acessos from anon, authenticated;

-- IP de quem chama (a API repassa o cliente em x-forwarded-for).
create or replace function public._ip() returns text
language sql stable as $$
  select nullif(trim(split_part(coalesce(
    current_setting('request.headers', true)::json ->> 'x-forwarded-for',
    current_setting('request.headers', true)::json ->> 'x-real-ip', ''), ',', 1)), '');
$$;

create or replace function public.ping(p_visitante text, p_pagina text, p_liga uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_ip text := public._ip();
  v_agente text := left(coalesce(current_setting('request.headers', true)::json ->> 'user-agent', ''), 200);
  v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_visitante is null or char_length(p_visitante) not between 8 and 64 then return; end if;
  insert into presenca (visitante, user_id, ip, agente, pagina, liga, ultimo)
  values (p_visitante, auth.uid(), v_ip, v_agente, left(p_pagina, 80), p_liga, now())
  on conflict (visitante) do update set user_id = coalesce(excluded.user_id, presenca.user_id), ip = excluded.ip,
    agente = excluded.agente, pagina = excluded.pagina, liga = excluded.liga, ultimo = now();
  insert into acessos (visitante, dia, user_id, ip) values (p_visitante, v_dia, auth.uid(), v_ip)
  on conflict (visitante, dia) do update set ultimo = now(), ip = excluded.ip, user_id = coalesce(excluded.user_id, acessos.user_id);
end;
$$;
revoke execute on function public.ping(text, text, uuid) from public;
grant execute on function public.ping(text, text, uuid) to anon, authenticated;

-- Visão geral: online agora, acessos dos últimos 30 dias, totais.
create or replace function public.admin_resumo()
returns json
language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  select json_build_object(
    'online', (select count(*) from presenca where ultimo > now() - interval '2 minutes'),
    'online_logados', (select count(distinct user_id) from presenca where ultimo > now() - interval '2 minutes' and user_id is not null),
    'contas', (select count(*) from auth.users where email not like 'e2e-%@prancheta.test'),
    'contas_teste', (select count(*) from auth.users where email like 'e2e-%@prancheta.test'),
    'ligas', (select count(*) from leagues where status = 'ativa'),
    'ligas_online', (select count(distinct l.id) from leagues l join presenca p on p.liga = l.id where p.ultimo > now() - interval '5 minutes'),
    'por_dia', (select coalesce(json_agg(x order by x.dia), '[]') from (
      select d::date as dia,
        (select count(*) from acessos a where a.dia = d::date) as visitantes,
        (select count(distinct a.user_id) from acessos a where a.dia = d::date and a.user_id is not null) as logados
      from generate_series((now() at time zone 'America/Sao_Paulo')::date - 29, (now() at time zone 'America/Sao_Paulo')::date, interval '1 day') d) x)
  ) into r;
  return r;
end;
$$;

-- Usuários (com último acesso, IP e ligas).
create or replace function public.admin_usuarios()
returns table (id uuid, email text, nome text, criado timestamptz, ultimo_login timestamptz, ultimo_visto timestamptz, ip text, online boolean, ligas integer, teste boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  return query
  select u.id, u.email::text, coalesce(p.nome, u.raw_user_meta_data ->> 'nome', '—'), u.created_at, u.last_sign_in_at,
    pr.ultimo, pr.ip, coalesce(pr.ultimo > now() - interval '2 minutes', false),
    (select count(*)::integer from league_members m where m.user_id = u.id and m.ativo),
    u.email like 'e2e-%@prancheta.test'
  from auth.users u
  left join profiles p on p.id = u.id
  left join lateral (select x.ultimo, x.ip from presenca x where x.user_id = u.id order by x.ultimo desc limit 1) pr on true
  order by pr.ultimo desc nulls last, u.created_at desc;
end;
$$;

-- Ficha de um usuário: ligas (clube, seleção, turno, dia do mundo) e IPs recentes.
create or replace function public.admin_usuario(p_user uuid)
returns json
language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  select json_build_object(
    'ligas', (select coalesce(json_agg(json_build_object('id', l.id, 'nome', l.nome, 'clube', m.clube, 'selecao', m.selecao, 'turno', l.turno, 'dia', l.dia,
        'admin', l.admin_id = p_user, 'ativo', m.ativo, 'publica', l.publica, 'avancado_em', l.avancado_em) order by l.avancado_em desc), '[]')
      from league_members m join leagues l on l.id = m.league_id where m.user_id = p_user),
    'acessos', (select coalesce(json_agg(json_build_object('dia', a.dia, 'ip', a.ip, 'ultimo', a.ultimo) order by a.ultimo desc), '[]')
      from (select * from acessos where user_id = p_user order by ultimo desc limit 30) a),
    'aparelhos', (select coalesce(json_agg(json_build_object('agente', x.agente, 'ip', x.ip, 'ultimo', x.ultimo, 'pagina', x.pagina) order by x.ultimo desc), '[]')
      from presenca x where x.user_id = p_user)
  ) into r;
  return r;
end;
$$;

-- Todas as ligas: membros (com clube/seleção), situação e se há alguém jogando agora.
create or replace function public.admin_ligas()
returns json
language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  select coalesce(json_agg(json_build_object(
    'id', l.id, 'nome', l.nome, 'codigo', l.codigo, 'turno', l.turno, 'dia', l.dia, 'status', l.status, 'publica', l.publica, 'tem_senha', l.tem_senha,
    'auto_modo', l.auto_modo, 'auto_intervalo', l.auto_intervalo, 'auto_horarios', l.auto_horarios, 'criado_em', l.criado_em, 'avancado_em', l.avancado_em,
    'admin', coalesce(pa.nome, 'Admin'), 'admin_id', l.admin_id, 'teste', ua.email like 'e2e-%@prancheta.test',
    'online', exists (select 1 from presenca p where p.liga = l.id and p.ultimo > now() - interval '5 minutes'),
    'ultimo_acesso', (select max(p.ultimo) from presenca p where p.liga = l.id),
    'membros', (select coalesce(json_agg(json_build_object('user_id', m.user_id, 'nome', m.nome, 'clube', m.clube, 'selecao', m.selecao, 'ativo', m.ativo,
        'online', exists (select 1 from presenca p where p.user_id = m.user_id and p.ultimo > now() - interval '2 minutes')) order by m.entrou_em), '[]')
      from league_members m where m.league_id = l.id)
  ) order by l.avancado_em desc), '[]') into r
  from leagues l left join profiles pa on pa.id = l.admin_id left join auth.users ua on ua.id = l.admin_id;
  return r;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['admin_resumo()', 'admin_usuarios()', 'admin_usuario(uuid)', 'admin_ligas()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Presença antiga não serve para nada: limpa diariamente (acessos ficam 180 dias).
create or replace function public.limpar_presenca() returns void
language sql security definer set search_path = public as $$
  delete from presenca where ultimo < now() - interval '30 days';
  delete from acessos where dia < (now() at time zone 'America/Sao_Paulo')::date - 180;
$$;
revoke all on function public.limpar_presenca() from public, anon, authenticated;
select cron.unschedule('prancheta-limpar-presenca') where exists (select 1 from cron.job where jobname = 'prancheta-limpar-presenca');
select cron.schedule('prancheta-limpar-presenca', '17 4 * * *', 'select public.limpar_presenca()');
