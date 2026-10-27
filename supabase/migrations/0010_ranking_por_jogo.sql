-- Ranking de técnicos por jogo: cada jogo do clube do técnico (e cada título) vira um lançamento com pontos,
-- calculados pelo motor (packages/engine/src/career/ranking.ts). O ranking mostra três recortes:
-- semana (últimos 7 dias reais, todas as carreiras da conta), temporada (temporada atual de cada carreira)
-- e carreira (total de cada carreira). O ranking antigo (ranking_tecnicos, por reputação) continua existindo.

create table if not exists public.ranking_jogos (
  visitante text not null check (char_length(visitante) between 8 and 64),
  slot text not null check (char_length(slot) between 1 and 64),
  jogo text not null check (char_length(jogo) between 1 and 80),
  user_id uuid references auth.users on delete set null,
  ano integer not null,
  dia integer not null,
  comp text,
  adv text,
  gp smallint not null default 0,
  gc smallint not null default 0,
  r char(1) not null check (r in ('V', 'E', 'D', 'T')),
  -- teto por lançamento: jogo vale no máximo 8, título no máximo 30 (o cliente não é confiável)
  pontos smallint not null check (pontos between 0 and 30),
  criado timestamptz not null default now(),
  primary key (visitante, slot, jogo)
);
create index if not exists ranking_jogos_criado on public.ranking_jogos (criado desc);
create index if not exists ranking_jogos_user on public.ranking_jogos (user_id);
alter table public.ranking_jogos enable row level security;
revoke all on public.ranking_jogos from anon, authenticated;

-- recebe até 120 lançamentos de uma carreira; repetidos são ignorados
create or replace function public.reportar_jogos(p_visitante text, p_slot text, p_jogos jsonb)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if p_visitante is null or char_length(p_visitante) not between 8 and 64 or p_slot is null or char_length(p_slot) not between 1 and 64 then return 0; end if;
  if jsonb_typeof(p_jogos) <> 'array' or jsonb_array_length(p_jogos) > 120 or pg_column_size(p_jogos) > 40000 then return 0; end if;
  -- só carreiras de técnico conhecidas (o resumo da carreira chega antes, por reportar_solo)
  if not exists (select 1 from carreiras_solo where visitante = p_visitante and slot = p_slot and not apagada and coalesce(tecnico, '') not like '⚽%') then return 0; end if;
  insert into ranking_jogos (visitante, slot, jogo, user_id, ano, dia, comp, adv, gp, gc, r, pontos)
  select p_visitante, p_slot, left(j ->> 'id', 80), auth.uid(), (j ->> 'ano')::integer, (j ->> 'dia')::integer,
    left(j ->> 'comp', 40), left(j ->> 'adv', 40), least(greatest(coalesce((j ->> 'gp')::integer, 0), 0), 99), least(greatest(coalesce((j ->> 'gc')::integer, 0), 0), 99),
    j ->> 'r',
    case when j ->> 'r' = 'T' then least(greatest((j ->> 'pts')::integer, 0), 30) else least(greatest((j ->> 'pts')::integer, 0), 8) end
  from jsonb_array_elements(p_jogos) j
  where j ->> 'id' is not null and j ->> 'r' in ('V', 'E', 'D', 'T')
  on conflict (visitante, slot, jogo) do nothing;
  get diagnostics n = row_count;
  -- quem entrou numa conta depois: os lançamentos antigos passam para ela
  if auth.uid() is not null then
    update ranking_jogos set user_id = auth.uid() where visitante = p_visitante and user_id is null;
  end if;
  return n;
exception when others then
  return 0; -- lote malformado: ignora (nunca atrapalha o jogo)
end;
$$;
revoke execute on function public.reportar_jogos(text, text, jsonb) from public;
grant execute on function public.reportar_jogos(text, text, jsonb) to anon, authenticated;

-- ao entrar/criar conta: as carreiras e os lançamentos deste navegador passam a ser da conta
create or replace function public.vincular_visitante(p_visitante text)
returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null or p_visitante is null or char_length(p_visitante) not between 8 and 64 then return 0; end if;
  update carreiras_solo set user_id = auth.uid() where visitante = p_visitante and user_id is null;
  get diagnostics n = row_count;
  update ranking_jogos set user_id = auth.uid() where visitante = p_visitante and user_id is null;
  return n;
end;
$$;
revoke execute on function public.vincular_visitante(text) from public, anon;
grant execute on function public.vincular_visitante(text) to authenticated;

-- pontos por carreira (visitante + slot) no recorte pedido; carreiras apagadas ficam de fora
create or replace function public._pontos_recorte(p_recorte text)
returns table (visitante text, slot text, user_id uuid, pontos bigint, jogos bigint, v bigint, e bigint, d bigint, titulos bigint)
language sql stable security definer set search_path = public as $$
  with validos as (
    select j.* from ranking_jogos j
    join carreiras_solo c on c.visitante = j.visitante and c.slot = j.slot and not c.apagada
  ), atual as (
    select visitante, slot, max(ano) as ano from validos group by visitante, slot
  )
  select v.visitante, v.slot, max(v.user_id::text)::uuid, sum(v.pontos), count(*) filter (where v.r <> 'T'),
    count(*) filter (where v.r = 'V'), count(*) filter (where v.r = 'E'), count(*) filter (where v.r = 'D'), count(*) filter (where v.r = 'T')
  from validos v join atual a on a.visitante = v.visitante and a.slot = v.slot
  where case p_recorte
    when 'semana' then v.criado > now() - interval '7 days'
    when 'temporada' then v.ano = a.ano
    else true end
  group by v.visitante, v.slot
$$;
revoke execute on function public._pontos_recorte(text) from public, anon, authenticated;

-- ranking por pontos: na semana soma todas as carreiras da conta; na temporada e na carreira vale a melhor carreira
create or replace function public.ranking_pontos(p_recorte text default 'semana', p_visitante text default null)
returns json
language plpgsql stable security definer set search_path = public as $$
declare
  rec text := case when p_recorte in ('semana', 'temporada', 'carreira') then p_recorte else 'semana' end;
  r json;
  eu json;
  meus bigint;
begin
  with base as (select * from public._pontos_recorte(rec)),
  por_conta as (
    -- semana: soma das carreiras da conta (a exibida é a de mais pontos)
    (select b.user_id, sum(b.pontos)::bigint as pontos, sum(b.jogos)::bigint as jogos, sum(b.v)::bigint as v, sum(b.e)::bigint as e,
       sum(b.d)::bigint as d, sum(b.titulos)::bigint as titulos, (array_agg(b.visitante || '|' || b.slot order by b.pontos desc))[1] as chave
     from base b where b.user_id is not null and rec = 'semana' group by b.user_id)
    union all
    -- temporada e carreira: a melhor carreira da conta
    (select distinct on (b.user_id) b.user_id, b.pontos, b.jogos, b.v, b.e, b.d, b.titulos, b.visitante || '|' || b.slot
     from base b where b.user_id is not null and rec <> 'semana' order by b.user_id, b.pontos desc)
  ), ordenados as (
    select pc.*, row_number() over (order by pc.pontos desc, pc.jogos asc) as pos from por_conta pc where pc.pontos > 0
  )
  select json_build_object(
    'recorte', rec,
    'top', coalesce((select json_agg(json_build_object(
        'pos', o.pos, 'nome', coalesce(p.nome, 'Técnico'), 'pontos', o.pontos, 'jogos', o.jogos, 'v', o.v, 'e', o.e, 'd', o.d, 'titulos', o.titulos,
        'clube', c.clube, 'clube_nome', c.clube_nome, 'divisao', c.divisao, 'ano', c.ano, 'eu', o.user_id = auth.uid()
      ) order by o.pos)
      from ordenados o left join profiles p on p.id = o.user_id
      left join carreiras_solo c on c.visitante || '|' || c.slot = o.chave
      where o.pos <= 50), '[]'),
    'total', (select count(*) from ordenados),
    'jogando', (select count(distinct visitante) from carreiras_solo c where not c.apagada and c.atualizado > now() - interval '30 days' and coalesce(c.tecnico, '') not like '⚽%'),
    'minha', (select json_build_object('pos', o.pos, 'pontos', o.pontos) from ordenados o where auth.uid() is not null and o.user_id = auth.uid())
  ) into r;

  -- sem conta: onde este navegador ficaria
  if p_visitante is not null and auth.uid() is null then
    select case when rec = 'semana' then sum(b.pontos) else max(b.pontos) end into meus
    from public._pontos_recorte(rec) b where b.visitante = p_visitante and b.user_id is null;
    if coalesce(meus, 0) > 0 then
      select json_build_object('pos', 1 + count(*), 'pontos', meus) into eu
      from (
        select case when rec = 'semana' then sum(b.pontos) else max(b.pontos) end as pontos
        from public._pontos_recorte(rec) b where b.user_id is not null group by b.user_id
      ) x where x.pontos > meus;
      r := (r::jsonb || jsonb_build_object('possivel', eu))::json;
    end if;
  end if;
  return r;
end;
$$;
revoke execute on function public.ranking_pontos(text, text) from public;
grant execute on function public.ranking_pontos(text, text) to anon, authenticated;
