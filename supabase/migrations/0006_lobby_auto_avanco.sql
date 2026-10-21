-- Lobby de ligas públicas (com ou sem senha) e avanço automático agendado pelo admin.

-- Visibilidade e agenda ficam na própria liga (os membros leem); a senha fica à parte, sem leitura por ninguém.
alter table public.leagues
  add column if not exists publica boolean not null default false,
  add column if not exists tem_senha boolean not null default false,
  add column if not exists max_membros integer not null default 8 check (max_membros between 2 and 12),
  -- 'off' | 'intervalo' (a cada auto_intervalo minutos) | 'horarios' (nos minutos do dia em auto_horarios, horário de Brasília)
  add column if not exists auto_modo text not null default 'off' check (auto_modo in ('off', 'intervalo', 'horarios')),
  add column if not exists auto_intervalo integer check (auto_intervalo is null or auto_intervalo between 15 and 1440),
  add column if not exists auto_horarios integer[] not null default '{}',
  add column if not exists auto_proximo timestamptz;

create table if not exists public.league_secrets (
  league_id uuid primary key references public.leagues on delete cascade,
  senha_hash text not null
);
alter table public.league_secrets enable row level security;
-- sem políticas: só as funções security definer abaixo tocam nesta tabela
revoke all on public.league_secrets from anon, authenticated;

-- Próximo avanço automático a partir de agora, conforme a agenda da liga.
create or replace function public._proximo_auto(p_modo text, p_intervalo integer, p_horarios integer[]) returns timestamptz
language plpgsql stable set search_path = public as $$
declare
  v_agora timestamp := now() at time zone 'America/Sao_Paulo';
  v_min integer := extract(hour from v_agora)::integer * 60 + extract(minute from v_agora)::integer;
  v_prox integer;
begin
  if p_modo = 'intervalo' and p_intervalo is not null then
    return now() + make_interval(mins => p_intervalo);
  elsif p_modo = 'horarios' and coalesce(array_length(p_horarios, 1), 0) > 0 then
    select min(h) into v_prox from unnest(p_horarios) h where h > v_min;
    if v_prox is not null then
      return (date_trunc('day', v_agora) + make_interval(mins => v_prox)) at time zone 'America/Sao_Paulo';
    end if;
    select min(h) into v_prox from unnest(p_horarios) h;
    return (date_trunc('day', v_agora) + interval '1 day' + make_interval(mins => v_prox)) at time zone 'America/Sao_Paulo';
  end if;
  return null;
end;
$$;
revoke all on function public._proximo_auto(text, integer, integer[]) from public, anon, authenticated;

-- Todo avanço (maioria, admin ou agenda) reinicia a contagem do intervalo.
create or replace function public._avancar(p_league uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_turno integer;
begin
  update leagues set turno = turno + 1, avancado_em = now(),
    auto_proximo = public._proximo_auto(auto_modo, auto_intervalo, auto_horarios)
  where id = p_league returning turno into v_turno;
  update league_members set pronto = false where league_id = p_league;
  return v_turno;
end;
$$;
revoke all on function public._avancar(uuid) from public, anon, authenticated;

-- Admin: visibilidade, senha e agenda. p_senha null = mantém; '' = remove.
create or replace function public.configurar_liga(p_league uuid, p_publica boolean, p_senha text, p_max integer, p_auto_modo text, p_auto_intervalo integer, p_auto_horarios integer[])
returns public.leagues
language plpgsql security definer set search_path = public, extensions as $$
declare
  v public.leagues;
begin
  select * into v from leagues where id = p_league for update;
  if v.id is null or v.admin_id <> auth.uid() then raise exception 'Apenas o administrador.'; end if;
  if p_auto_modo = 'intervalo' and (p_auto_intervalo is null or p_auto_intervalo < 15) then raise exception 'Intervalo mínimo: 15 minutos.'; end if;
  if p_auto_modo = 'horarios' and coalesce(array_length(p_auto_horarios, 1), 0) = 0 then raise exception 'Escolha pelo menos um horário.'; end if;
  if exists (select 1 from unnest(coalesce(p_auto_horarios, '{}')) h where h < 0 or h >= 1440) then raise exception 'Horário inválido.'; end if;
  if p_senha is not null then
    if p_senha = '' then
      delete from league_secrets where league_id = p_league;
    else
      if char_length(p_senha) < 3 then raise exception 'A senha precisa de pelo menos 3 caracteres.'; end if;
      insert into league_secrets (league_id, senha_hash) values (p_league, crypt(p_senha, gen_salt('bf')))
      on conflict (league_id) do update set senha_hash = excluded.senha_hash;
    end if;
  end if;
  update leagues set
    publica = coalesce(p_publica, publica),
    tem_senha = exists (select 1 from league_secrets where league_id = p_league),
    max_membros = coalesce(p_max, max_membros),
    auto_modo = coalesce(p_auto_modo, auto_modo),
    auto_intervalo = case when coalesce(p_auto_modo, auto_modo) = 'intervalo' then p_auto_intervalo else null end,
    auto_horarios = case when coalesce(p_auto_modo, auto_modo) = 'horarios' then (select coalesce(array_agg(distinct h order by h), '{}') from unnest(p_auto_horarios) h) else '{}' end
  where id = p_league;
  update leagues set auto_proximo = public._proximo_auto(auto_modo, auto_intervalo, auto_horarios) where id = p_league returning * into v;
  return v;
end;
$$;
revoke execute on function public.configurar_liga(uuid, boolean, text, integer, text, integer, integer[]) from public, anon;
grant execute on function public.configurar_liga(uuid, boolean, text, integer, text, integer, integer[]) to authenticated;

-- Lobby: ligas públicas ativas (sem código de convite nem dados internos).
create or replace function public.listar_lobby()
returns table (id uuid, nome text, admin text, membros integer, max_membros integer, turno integer, dia integer, tem_senha boolean, modo text, auto_modo text, auto_intervalo integer, auto_horarios integer[], sou_membro boolean, criado_em timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.nome, coalesce(p.nome, 'Admin'),
    (select count(*)::integer from league_members m where m.league_id = l.id and m.ativo),
    l.max_membros, l.turno, l.dia, l.tem_senha, l.modo, l.auto_modo, l.auto_intervalo, l.auto_horarios,
    exists (select 1 from league_members m where m.league_id = l.id and m.user_id = auth.uid() and m.ativo),
    l.criado_em
  from leagues l left join profiles p on p.id = l.admin_id
  where l.publica and l.status = 'ativa'
  order by l.avancado_em desc
  limit 100;
$$;
revoke execute on function public.listar_lobby() from public, anon;
grant execute on function public.listar_lobby() to authenticated;

-- Entrar pelo lobby (liga pública; senha se houver). Convite por código continua dispensando a senha.
create or replace function public.entrar_liga_publica(p_league uuid, p_senha text, p_nome_tecnico text)
returns public.leagues
language plpgsql security definer set search_path = public, extensions as $$
declare
  v public.leagues;
  v_hash text;
  n integer;
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  select * into v from leagues where id = p_league;
  if v.id is null or not v.publica or v.status <> 'ativa' then raise exception 'Liga não está aberta no lobby.'; end if;
  if not exists (select 1 from league_members where league_id = v.id and user_id = auth.uid() and ativo) then
    select senha_hash into v_hash from league_secrets where league_id = v.id;
    if v_hash is not null and (p_senha is null or crypt(p_senha, v_hash) <> v_hash) then raise exception 'Senha incorreta.'; end if;
    select count(*) into n from league_members where league_id = v.id and ativo;
    if n >= v.max_membros then raise exception 'Liga cheia.'; end if;
  end if;
  insert into league_members (league_id, user_id, nome) values (v.id, auth.uid(), p_nome_tecnico)
  on conflict (league_id, user_id) do update set nome = excluded.nome
  where league_members.ativo;
  if not exists (select 1 from league_members where league_id = v.id and user_id = auth.uid() and ativo) then
    raise exception 'Você foi removido desta liga.';
  end if;
  insert into profiles (id, nome) values (auth.uid(), p_nome_tecnico) on conflict (id) do update set nome = excluded.nome;
  return v;
end;
$$;
revoke execute on function public.entrar_liga_publica(uuid, text, text) from public, anon;
grant execute on function public.entrar_liga_publica(uuid, text, text) to authenticated;

-- Agenda: avança as ligas cujo horário chegou (rodado pelo pg_cron a cada minuto).
create or replace function public.auto_avancar() returns integer
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n integer := 0;
begin
  for r in select id from leagues where status = 'ativa' and auto_modo <> 'off' and auto_proximo is not null and auto_proximo <= now() for update skip locked loop
    perform public._avancar(r.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.auto_avancar() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.unschedule('prancheta-auto-avanco') where exists (select 1 from cron.job where jobname = 'prancheta-auto-avanco');
select cron.schedule('prancheta-auto-avanco', '* * * * *', 'select public.auto_avancar()');

-- Convite por código: respeita o limite de treinadores definido pelo admin.
create or replace function public.entrar_liga(p_codigo text, p_nome_tecnico text)
returns public.leagues
language plpgsql security definer set search_path = public as $$
declare
  v public.leagues;
  n integer;
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  select * into v from leagues where codigo = upper(trim(p_codigo));
  if v.id is null then raise exception 'Convite inválido.'; end if;
  select count(*) into n from league_members where league_id = v.id and ativo;
  if n >= v.max_membros and not exists (select 1 from league_members where league_id = v.id and user_id = auth.uid()) then
    raise exception 'Liga cheia.';
  end if;
  insert into league_members (league_id, user_id, nome) values (v.id, auth.uid(), p_nome_tecnico)
  on conflict (league_id, user_id) do update set nome = excluded.nome
  where league_members.ativo;
  if not exists (select 1 from league_members where league_id = v.id and user_id = auth.uid() and ativo) then
    raise exception 'Você foi removido desta liga.';
  end if;
  insert into profiles (id, nome) values (auth.uid(), p_nome_tecnico) on conflict (id) do update set nome = excluded.nome;
  return v;
end;
$$;
