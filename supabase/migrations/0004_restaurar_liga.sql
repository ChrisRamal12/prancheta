-- Restauração completa de backup numa liga nova: comandos de todos os turnos + membros (contas existentes).
create or replace function public.restaurar_liga(p_league uuid, p_comandos jsonb, p_turno integer, p_membros jsonb)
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
  insert into league_members (league_id, user_id, nome, clube, selecao, ativo)
  select p_league, (m ->> 'user_id')::uuid, coalesce(m ->> 'nome', 'Treinador'), nullif(m ->> 'clube', ''), nullif(m ->> 'selecao', ''), coalesce((m ->> 'ativo')::boolean, true)
  from jsonb_array_elements(coalesce(p_membros, '[]'::jsonb)) m
  where exists (select 1 from auth.users u where u.id = (m ->> 'user_id')::uuid)
  on conflict (league_id, user_id) do update set clube = excluded.clube, selecao = excluded.selecao, ativo = excluded.ativo;
  update leagues set turno = p_turno where id = p_league;
  return n;
end;
$$;
revoke execute on function public.restaurar_liga(uuid, jsonb, integer, jsonb) from public, anon;
grant execute on function public.restaurar_liga(uuid, jsonb, integer, jsonb) to authenticated;
