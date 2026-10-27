-- Ranking público de técnicos (tela inicial): melhor carreira solo de técnico de cada conta.
-- Só quem tem conta aparece com nome; quem joga sem conta vê onde a carreira dele ficaria (convite para criar conta).

-- pontuação de uma carreira: reputação do técnico manda; títulos, aproveitamento e jogos desempatam
create or replace function public._pontos_carreira(c public.carreiras_solo) returns numeric
language sql immutable as $$
  select coalesce(c.rep, 0) * 1000000::numeric + coalesce(c.titulos, 0) * 10000 + coalesce(c.aproveitamento, 0) * 100 + least(coalesce(c.jogos, 0), 99)
$$;

-- carreiras de técnico válidas para o ranking (as de jogador começam com ⚽ no campo tecnico)
create or replace function public._carreiras_ranking() returns setof public.carreiras_solo
language sql stable security definer set search_path = public as $$
  select * from carreiras_solo
  where not apagada and coalesce(tecnico, '') not like '⚽%' and coalesce(jogos, 0) >= 5 and clube is not null
$$;
revoke execute on function public._carreiras_ranking() from public, anon, authenticated;

create or replace function public.ranking_tecnicos(p_visitante text default null)
returns json
language plpgsql stable security definer set search_path = public as $$
declare
  r json;
  eu json;
  minha public.carreiras_solo;
  meus_pontos numeric;
begin
  with melhores as (
    select distinct on (c.user_id) c.*, public._pontos_carreira(c) as pontos
    from public._carreiras_ranking() c
    where c.user_id is not null
    order by c.user_id, public._pontos_carreira(c) desc, c.atualizado desc
  ), ordenados as (
    select m.*, row_number() over (order by m.pontos desc, m.atualizado) as pos from melhores m
  )
  select json_build_object(
    'top', coalesce((select json_agg(json_build_object(
        'pos', o.pos, 'nome', coalesce(p.nome, 'Técnico'), 'clube', o.clube, 'clube_nome', o.clube_nome, 'divisao', o.divisao,
        'selecao', o.selecao, 'rep', o.rep, 'titulos', o.titulos, 'jogos', o.jogos, 'aproveitamento', o.aproveitamento,
        'ano', o.ano, 'eu', o.user_id = auth.uid()
      ) order by o.pos) from ordenados o left join profiles p on p.id = o.user_id where o.pos <= 50), '[]'),
    'total', (select count(*) from melhores),
    -- técnicos jogando (com ou sem conta) nos últimos 30 dias
    'jogando', (select count(distinct visitante) from public._carreiras_ranking() c where c.atualizado > now() - interval '30 days'),
    'minha', (select json_build_object('pos', o.pos, 'clube_nome', o.clube_nome, 'rep', o.rep, 'titulos', o.titulos)
              from ordenados o where auth.uid() is not null and o.user_id = auth.uid())
  ) into r;

  -- sem conta: onde a melhor carreira deste navegador ficaria
  if p_visitante is not null and auth.uid() is null then
    select c.* into minha from public._carreiras_ranking() c
    where c.visitante = p_visitante and c.user_id is null
    order by public._pontos_carreira(c) desc limit 1;
    if found then
      meus_pontos := public._pontos_carreira(minha);
      select json_build_object(
        'pos', 1 + (select count(*) from (
            select distinct on (c.user_id) public._pontos_carreira(c) as pontos from public._carreiras_ranking() c
            where c.user_id is not null order by c.user_id, public._pontos_carreira(c) desc) m where m.pontos > meus_pontos),
        'clube_nome', minha.clube_nome, 'rep', minha.rep, 'titulos', minha.titulos, 'tecnico', minha.tecnico
      ) into eu;
      r := (r::jsonb || jsonb_build_object('possivel', eu))::json;
    end if;
  end if;
  return r;
end;
$$;
revoke execute on function public.ranking_tecnicos(text) from public;
grant execute on function public.ranking_tecnicos(text) to anon, authenticated;

-- ao entrar/criar conta: as carreiras solo deste navegador passam a ser da conta (e entram no ranking)
create or replace function public.vincular_visitante(p_visitante text)
returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null or p_visitante is null or char_length(p_visitante) not between 8 and 64 then return 0; end if;
  update carreiras_solo set user_id = auth.uid() where visitante = p_visitante and user_id is null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.vincular_visitante(text) from public, anon;
grant execute on function public.vincular_visitante(text) to authenticated;
