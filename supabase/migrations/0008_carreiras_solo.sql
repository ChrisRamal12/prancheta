-- Carreiras solo no admin geral: cada jogo solo manda um resumo pequeno ao salvar (o save fica no aparelho).

create table if not exists public.carreiras_solo (
  visitante text not null check (char_length(visitante) between 8 and 64),
  slot text not null check (char_length(slot) between 1 and 64),
  user_id uuid references auth.users on delete set null,
  ip text,
  tecnico text,
  clube text,
  clube_nome text,
  divisao text,
  selecao text,
  dia integer,
  ano integer,
  rep integer,
  titulos integer,
  jogos integer,
  aproveitamento integer,
  caixa bigint,
  apagada boolean not null default false,
  criado timestamptz not null default now(),
  atualizado timestamptz not null default now(),
  primary key (visitante, slot)
);
create index if not exists carreiras_solo_atualizado on public.carreiras_solo (atualizado desc);
alter table public.carreiras_solo enable row level security;
revoke all on public.carreiras_solo from anon, authenticated;

create or replace function public.reportar_solo(p_visitante text, p_slot text, p_dados jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare d jsonb := coalesce(p_dados, '{}');
begin
  if p_visitante is null or char_length(p_visitante) not between 8 and 64 or p_slot is null or char_length(p_slot) not between 1 and 64 then return; end if;
  if pg_column_size(d) > 4000 then return; end if;
  -- limite de carreiras por navegador (evita encher a tabela)
  if not exists (select 1 from carreiras_solo where visitante = p_visitante and slot = p_slot)
     and (select count(*) from carreiras_solo where visitante = p_visitante) >= 50 then return; end if;
  insert into carreiras_solo as c (visitante, slot, user_id, ip, tecnico, clube, clube_nome, divisao, selecao, dia, ano, rep, titulos, jogos, aproveitamento, caixa, apagada, atualizado)
  values (p_visitante, p_slot, auth.uid(), public._ip(), left(d ->> 'tecnico', 60), left(d ->> 'clube', 80), left(d ->> 'clube_nome', 80), left(d ->> 'divisao', 4),
    left(d ->> 'selecao', 60), (d ->> 'dia')::integer, (d ->> 'ano')::integer, (d ->> 'rep')::integer, (d ->> 'titulos')::integer, (d ->> 'jogos')::integer,
    (d ->> 'aproveitamento')::integer, (d ->> 'caixa')::bigint, coalesce((d ->> 'apagada')::boolean, false), now())
  on conflict (visitante, slot) do update set
    user_id = coalesce(excluded.user_id, c.user_id), ip = excluded.ip,
    tecnico = coalesce(excluded.tecnico, c.tecnico), clube = coalesce(excluded.clube, c.clube), clube_nome = coalesce(excluded.clube_nome, c.clube_nome),
    divisao = excluded.divisao, selecao = excluded.selecao, dia = coalesce(excluded.dia, c.dia), ano = coalesce(excluded.ano, c.ano),
    rep = coalesce(excluded.rep, c.rep), titulos = coalesce(excluded.titulos, c.titulos), jogos = coalesce(excluded.jogos, c.jogos),
    aproveitamento = coalesce(excluded.aproveitamento, c.aproveitamento), caixa = coalesce(excluded.caixa, c.caixa),
    apagada = excluded.apagada, atualizado = now();
exception when others then
  return; -- resumo malformado: ignora (nunca atrapalha o jogo)
end;
$$;
revoke execute on function public.reportar_solo(text, text, jsonb) from public;
grant execute on function public.reportar_solo(text, text, jsonb) to anon, authenticated;

create or replace function public.admin_solo()
returns json
language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.eh_superadmin() then raise exception 'Apenas o admin geral.'; end if;
  select coalesce(json_agg(json_build_object(
    'visitante', c.visitante, 'slot', c.slot, 'tecnico', c.tecnico, 'clube', c.clube, 'clube_nome', c.clube_nome, 'divisao', c.divisao, 'selecao', c.selecao,
    'dia', c.dia, 'ano', c.ano, 'rep', c.rep, 'titulos', c.titulos, 'jogos', c.jogos, 'aproveitamento', c.aproveitamento, 'caixa', c.caixa,
    'apagada', c.apagada, 'criado', c.criado, 'atualizado', c.atualizado, 'ip', c.ip, 'email', u.email,
    'online', exists (select 1 from presenca p where p.visitante = c.visitante and p.ultimo > now() - interval '2 minutes')
  ) order by c.atualizado desc), '[]') into r
  from (select * from carreiras_solo order by atualizado desc limit 1000) c left join auth.users u on u.id = c.user_id;
  return r;
end;
$$;
revoke execute on function public.admin_solo() from public, anon;
grant execute on function public.admin_solo() to authenticated;

-- carreiras sem atualização há mais de 1 ano saem da lista
create or replace function public.limpar_presenca() returns void
language sql security definer set search_path = public as $$
  delete from presenca where ultimo < now() - interval '30 days';
  delete from acessos where dia < (now() at time zone 'America/Sao_Paulo')::date - 180;
  delete from carreiras_solo where atualizado < now() - interval '365 days';
$$;
revoke all on function public.limpar_presenca() from public, anon, authenticated;
