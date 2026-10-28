-- Apoiadores: quem ajuda a pagar a infraestrutura do jogo (hospedagem, banco de dados, dados de futebol).
-- Sem apoio, a carreira solo vai até 3 temporadas e o aparelho guarda 1 carreira; apoiador não tem esses limites.
-- O apoio é liberado pelo admin geral (por e-mail da conta), com ou sem data de validade.

create table if not exists public.apoiadores (
  user_id uuid primary key references auth.users on delete cascade,
  desde timestamptz not null default now(),
  -- null = sem validade
  ate timestamptz,
  obs text check (char_length(obs) <= 200),
  atualizado timestamptz not null default now()
);
alter table public.apoiadores enable row level security;
revoke all on public.apoiadores from anon, authenticated;

-- a própria conta: é apoiadora? até quando?
create or replace function public.meu_apoio()
returns json
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select json_build_object('apoiador', a.ate is null or a.ate > now(), 'desde', a.desde, 'ate', a.ate)
     from apoiadores a where a.user_id = auth.uid()),
    json_build_object('apoiador', false, 'desde', null, 'ate', null)
  )
$$;
revoke execute on function public.meu_apoio() from public, anon;
grant execute on function public.meu_apoio() to authenticated;

-- admin geral: libera (ou renova) o apoio de uma conta pelo e-mail; p_meses null = sem validade
create or replace function public.admin_apoiador(p_email text, p_meses integer default null, p_obs text default null)
returns json
language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
  base timestamptz;
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'Nenhuma conta com o e-mail %.', p_email; end if;
  if p_meses is not null and (p_meses < 1 or p_meses > 120) then raise exception 'Meses entre 1 e 120.'; end if;
  -- renovação soma a partir do fim do apoio atual (se ainda valer)
  select greatest(coalesce(ate, now()), now()) into base from apoiadores where user_id = uid;
  insert into apoiadores as a (user_id, ate, obs)
  values (uid, case when p_meses is null then null else coalesce(base, now()) + make_interval(months => p_meses) end, left(p_obs, 200))
  on conflict (user_id) do update set
    ate = case when p_meses is null then null else coalesce(base, now()) + make_interval(months => p_meses) end,
    obs = coalesce(left(p_obs, 200), a.obs),
    atualizado = now();
  return (select json_build_object('email', p_email, 'ate', ate) from apoiadores where user_id = uid);
end;
$$;
revoke execute on function public.admin_apoiador(text, integer, text) from public, anon;
grant execute on function public.admin_apoiador(text, integer, text) to authenticated;

create or replace function public.admin_remover_apoiador(p_email text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  delete from apoiadores where user_id = (select id from auth.users where lower(email) = lower(trim(p_email)));
end;
$$;
revoke execute on function public.admin_remover_apoiador(text) from public, anon;
grant execute on function public.admin_remover_apoiador(text) to authenticated;

create or replace function public.admin_apoiadores()
returns json
language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  select coalesce(json_agg(json_build_object(
    'email', u.email, 'nome', p.nome, 'desde', a.desde, 'ate', a.ate, 'ativo', a.ate is null or a.ate > now(), 'obs', a.obs
  ) order by a.atualizado desc), '[]') into r
  from apoiadores a join auth.users u on u.id = a.user_id left join profiles p on p.id = a.user_id;
  return r;
end;
$$;
revoke execute on function public.admin_apoiadores() from public, anon;
grant execute on function public.admin_apoiadores() to authenticated;
