-- Prancheta: ligas multiplayer em lockstep determinístico.
-- O servidor guarda turnos, comandos ordenados, prontos, trava, chat e snapshots;
-- o estado do mundo é recalculado de forma idêntica em cada cliente.

create extension if not exists pgcrypto;

-- ───────────── tabelas ─────────────

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nome text not null check (char_length(nome) between 1 and 40),
  criado_em timestamptz not null default now()
);

create table if not exists public.leagues (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 60),
  admin_id uuid not null references auth.users on delete cascade,
  codigo text not null unique,
  seed integer not null,
  modo text not null default 'acumula' check (modo in ('acumula', 'exclusivo')),
  turno integer not null default 0,
  trava boolean not null default false,
  status text not null default 'ativa' check (status in ('ativa', 'encerrada')),
  versao_dados text,
  dia integer not null default 0,
  criado_em timestamptz not null default now(),
  avancado_em timestamptz not null default now()
);

create table if not exists public.league_members (
  league_id uuid not null references public.leagues on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  nome text not null,
  clube text,
  selecao text,
  pronto boolean not null default false,
  ativo boolean not null default true,
  entrou_em timestamptz not null default now(),
  primary key (league_id, user_id)
);

create table if not exists public.turn_commands (
  id bigserial primary key,
  league_id uuid not null references public.leagues on delete cascade,
  turno integer not null,
  user_id uuid not null,
  admin boolean not null default false,
  cmd jsonb not null,
  criado_em timestamptz not null default now()
);
create index if not exists turn_commands_liga_turno on public.turn_commands (league_id, turno, id);

create table if not exists public.turn_hashes (
  league_id uuid not null references public.leagues on delete cascade,
  turno integer not null,
  user_id uuid not null,
  hash text not null,
  dia integer,
  criado_em timestamptz not null default now(),
  primary key (league_id, turno, user_id)
);

create table if not exists public.chat_messages (
  id bigserial primary key,
  league_id uuid not null references public.leagues on delete cascade,
  user_id uuid not null,
  nome text not null,
  texto text not null check (char_length(texto) between 1 and 500),
  criado_em timestamptz not null default now()
);
create index if not exists chat_liga on public.chat_messages (league_id, id desc);

create table if not exists public.snapshots (
  league_id uuid not null references public.leagues on delete cascade,
  turno integer not null,
  caminho text not null,
  hash text not null,
  dia integer,
  criado_por uuid,
  criado_em timestamptz not null default now(),
  primary key (league_id, turno)
);

-- ───────────── funções auxiliares ─────────────

create or replace function public.eh_membro(p_league uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from league_members m where m.league_id = p_league and m.user_id = auth.uid() and m.ativo);
$$;

create or replace function public.eh_admin(p_league uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from leagues l where l.id = p_league and l.admin_id = auth.uid());
$$;

-- ───────────── RLS ─────────────

alter table public.profiles enable row level security;
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
alter table public.turn_commands enable row level security;
alter table public.turn_hashes enable row level security;
alter table public.chat_messages enable row level security;
alter table public.snapshots enable row level security;

drop policy if exists perfis_ler on public.profiles;
create policy perfis_ler on public.profiles for select to authenticated using (true);
drop policy if exists perfis_meu on public.profiles;
create policy perfis_meu on public.profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists ligas_ler on public.leagues;
create policy ligas_ler on public.leagues for select to authenticated using (public.eh_membro(id) or admin_id = auth.uid());

drop policy if exists membros_ler on public.league_members;
create policy membros_ler on public.league_members for select to authenticated using (public.eh_membro(league_id) or user_id = auth.uid());

drop policy if exists comandos_ler on public.turn_commands;
create policy comandos_ler on public.turn_commands for select to authenticated using (public.eh_membro(league_id));

drop policy if exists hashes_ler on public.turn_hashes;
create policy hashes_ler on public.turn_hashes for select to authenticated using (public.eh_membro(league_id));

drop policy if exists chat_ler on public.chat_messages;
create policy chat_ler on public.chat_messages for select to authenticated using (public.eh_membro(league_id));
drop policy if exists chat_escrever on public.chat_messages;
create policy chat_escrever on public.chat_messages for insert to authenticated with check (public.eh_membro(league_id) and user_id = auth.uid());

drop policy if exists snaps_ler on public.snapshots;
create policy snaps_ler on public.snapshots for select to authenticated using (public.eh_membro(league_id));
drop policy if exists snaps_escrever on public.snapshots;
create policy snaps_escrever on public.snapshots for insert to authenticated with check (public.eh_membro(league_id));
drop policy if exists snaps_atualizar on public.snapshots;
create policy snaps_atualizar on public.snapshots for update to authenticated using (public.eh_membro(league_id));

-- ───────────── RPCs ─────────────

create or replace function public.criar_liga(p_nome text, p_seed integer, p_modo text, p_nome_tecnico text, p_versao text)
returns public.leagues
language plpgsql security definer set search_path = public as $$
declare
  v public.leagues;
  v_codigo text;
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  v_codigo := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  insert into leagues (nome, admin_id, codigo, seed, modo, versao_dados)
  values (p_nome, auth.uid(), v_codigo, p_seed, coalesce(p_modo, 'acumula'), p_versao)
  returning * into v;
  insert into league_members (league_id, user_id, nome) values (v.id, auth.uid(), p_nome_tecnico);
  insert into profiles (id, nome) values (auth.uid(), p_nome_tecnico) on conflict (id) do update set nome = excluded.nome;
  return v;
end;
$$;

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
  if n >= 12 and not exists (select 1 from league_members where league_id = v.id and user_id = auth.uid()) then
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

-- Registra um comando no turno aberto (validações de servidor).
create or replace function public.enviar_comando(p_league uuid, p_turno integer, p_cmd jsonb)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v public.leagues;
  v_id bigint;
  v_tipo text := p_cmd ->> 'tipo';
  v_admin boolean;
  v_clube text;
  v_selecao text;
begin
  select * into v from leagues where id = p_league for update;
  if v.id is null then raise exception 'Liga inexistente.'; end if;
  if not public.eh_membro(p_league) then raise exception 'Você não participa desta liga.'; end if;
  if v.status <> 'ativa' then raise exception 'Liga encerrada.'; end if;
  if p_turno <> v.turno then raise exception 'Turno encerrado (atual: %).', v.turno; end if;
  v_admin := v.admin_id = auth.uid();
  if v_tipo like 'admin_%' and not v_admin then raise exception 'Apenas o administrador.'; end if;
  if v_tipo = 'assumir' then
    v_clube := nullif(p_cmd ->> 'clube', '');
    v_selecao := nullif(p_cmd ->> 'selecao', '');
    if v.modo = 'exclusivo' and v_clube is not null and v_selecao is not null then
      raise exception 'Modo exclusivo: escolha clube OU seleção.';
    end if;
    if v_clube is not null and exists (select 1 from league_members where league_id = p_league and clube = v_clube and user_id <> auth.uid() and ativo) then
      raise exception 'Clube já escolhido por outro treinador.';
    end if;
    if v_selecao is not null and exists (select 1 from league_members where league_id = p_league and selecao = v_selecao and user_id <> auth.uid() and ativo) then
      raise exception 'Seleção já escolhida por outro treinador.';
    end if;
    update league_members set clube = coalesce(v_clube, clube), selecao = coalesce(v_selecao, selecao)
    where league_id = p_league and user_id = auth.uid();
  elsif v_tipo = 'emprego' and (p_cmd ->> 'aceitar')::boolean then
    -- a troca de time é validada pelo motor; o servidor só registra
    null;
  end if;
  insert into turn_commands (league_id, turno, user_id, admin, cmd)
  values (p_league, v.turno, auth.uid(), v_admin and v_tipo like 'admin_%', p_cmd)
  returning id into v_id;
  return v_id;
end;
$$;

-- Avanço interno (não exposto): fecha o turno e zera os prontos.
create or replace function public._avancar(p_league uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_turno integer;
begin
  update leagues set turno = turno + 1, avancado_em = now() where id = p_league returning turno into v_turno;
  update league_members set pronto = false where league_id = p_league;
  return v_turno;
end;
$$;
revoke all on function public._avancar(uuid) from public, anon, authenticated;

-- Pronto / não pronto. Avança sozinho quando a maioria (> 50%) dos ativos está pronta e não há trava.
create or replace function public.marcar_pronto(p_league uuid, p_turno integer, p_pronto boolean)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v public.leagues;
  v_prontos integer;
  v_ativos integer;
  v_avancou boolean := false;
begin
  select * into v from leagues where id = p_league for update;
  if not public.eh_membro(p_league) then raise exception 'Você não participa desta liga.'; end if;
  if p_turno <> v.turno then raise exception 'Turno encerrado (atual: %).', v.turno; end if;
  update league_members set pronto = p_pronto where league_id = p_league and user_id = auth.uid();
  select count(*) filter (where pronto), count(*) into v_prontos, v_ativos from league_members where league_id = p_league and ativo;
  if not v.trava and v_prontos * 2 > v_ativos then
    perform public._avancar(p_league);
    v_avancou := true;
  end if;
  return json_build_object('prontos', v_prontos, 'ativos', v_ativos, 'avancou', v_avancou);
end;
$$;

create or replace function public.forcar_avanco(p_league uuid, p_turno integer)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v public.leagues;
begin
  select * into v from leagues where id = p_league for update;
  if v.admin_id <> auth.uid() then raise exception 'Apenas o administrador pode forçar o avanço.'; end if;
  if p_turno <> v.turno then raise exception 'Turno já avançou.'; end if;
  return public._avancar(p_league);
end;
$$;

create or replace function public.definir_trava(p_league uuid, p_trava boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin(p_league) then raise exception 'Apenas o administrador.'; end if;
  update leagues set trava = p_trava where id = p_league;
end;
$$;

create or replace function public.definir_modo(p_league uuid, p_modo text)
returns void
language plpgsql security definer set search_path = public as $$
declare v public.leagues;
begin
  select * into v from leagues where id = p_league for update;
  if v.admin_id <> auth.uid() then raise exception 'Apenas o administrador.'; end if;
  update leagues set modo = p_modo where id = p_league;
  insert into turn_commands (league_id, turno, user_id, admin, cmd)
  values (p_league, v.turno, auth.uid(), true, jsonb_build_object('tipo', 'admin_config', 'modo', p_modo));
end;
$$;

create or replace function public.expulsar(p_league uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare v public.leagues;
begin
  select * into v from leagues where id = p_league for update;
  if v.admin_id <> auth.uid() then raise exception 'Apenas o administrador.'; end if;
  if p_user = v.admin_id then raise exception 'O administrador não pode se expulsar.'; end if;
  update league_members set ativo = false, pronto = false, clube = null, selecao = null where league_id = p_league and user_id = p_user;
  insert into turn_commands (league_id, turno, user_id, admin, cmd)
  values (p_league, v.turno, auth.uid(), true, jsonb_build_object('tipo', 'admin_remover_humano', 'humano', p_user::text));
end;
$$;

create or replace function public.publicar_hash(p_league uuid, p_turno integer, p_hash text, p_dia integer)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_iguais integer;
  v_total integer;
begin
  if not public.eh_membro(p_league) then raise exception 'Você não participa desta liga.'; end if;
  insert into turn_hashes (league_id, turno, user_id, hash, dia) values (p_league, p_turno, auth.uid(), p_hash, p_dia)
  on conflict (league_id, turno, user_id) do update set hash = excluded.hash, dia = excluded.dia;
  update leagues set dia = greatest(dia, p_dia) where id = p_league;
  select count(*) filter (where hash = p_hash), count(*) into v_iguais, v_total from turn_hashes where league_id = p_league and turno = p_turno;
  return json_build_object('iguais', v_iguais, 'total', v_total);
end;
$$;

grant execute on function public.criar_liga(text, integer, text, text, text) to authenticated;
grant execute on function public.entrar_liga(text, text) to authenticated;
grant execute on function public.enviar_comando(uuid, integer, jsonb) to authenticated;
grant execute on function public.marcar_pronto(uuid, integer, boolean) to authenticated;
grant execute on function public.forcar_avanco(uuid, integer) to authenticated;
grant execute on function public.definir_trava(uuid, boolean) to authenticated;
grant execute on function public.definir_modo(uuid, text) to authenticated;
grant execute on function public.expulsar(uuid, uuid) to authenticated;
grant execute on function public.publicar_hash(uuid, integer, text, integer) to authenticated;

-- ───────────── realtime ─────────────

do $$
begin
  begin alter publication supabase_realtime add table public.leagues; exception when others then null; end;
  begin alter publication supabase_realtime add table public.league_members; exception when others then null; end;
  begin alter publication supabase_realtime add table public.chat_messages; exception when others then null; end;
end $$;

-- ───────────── storage (snapshots comprimidos) ─────────────

insert into storage.buckets (id, name, public) values ('snapshots', 'snapshots', false) on conflict (id) do nothing;

drop policy if exists snap_obj_ler on storage.objects;
create policy snap_obj_ler on storage.objects for select to authenticated
  using (bucket_id = 'snapshots' and public.eh_membro((storage.foldername(name))[1]::uuid));
drop policy if exists snap_obj_criar on storage.objects;
create policy snap_obj_criar on storage.objects for insert to authenticated
  with check (bucket_id = 'snapshots' and public.eh_membro((storage.foldername(name))[1]::uuid));
drop policy if exists snap_obj_atualizar on storage.objects;
create policy snap_obj_atualizar on storage.objects for update to authenticated
  using (bucket_id = 'snapshots' and public.eh_membro((storage.foldername(name))[1]::uuid));

-- Restauração de backup: só numa liga recém-criada (turno 0, sem comandos), pelo admin.
create or replace function public.restaurar_comandos(p_league uuid, p_comandos jsonb, p_turno integer)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v public.leagues;
  n integer;
begin
  select * into v from leagues where id = p_league for update;
  if v.admin_id <> auth.uid() then raise exception 'Apenas o administrador.'; end if;
  if v.turno <> 0 or exists (select 1 from turn_commands where league_id = p_league) then
    raise exception 'A restauração só é permitida numa liga nova.';
  end if;
  insert into turn_commands (league_id, turno, user_id, admin, cmd)
  select p_league, (c ->> 'turno')::integer, (c ->> 'humano')::uuid, coalesce((c ->> 'admin')::boolean, false), c -> 'cmd'
  from jsonb_array_elements(p_comandos) c
  order by (c ->> 'turno')::integer, (c ->> 'seq')::bigint;
  get diagnostics n = row_count;
  update leagues set turno = p_turno where id = p_league;
  return n;
end;
$$;
grant execute on function public.restaurar_comandos(uuid, jsonb, integer) to authenticated;
