-- Editor de elencos travado nas ligas: o servidor recusa comandos de edição de jogadores/clubes.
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
  if v_tipo in ('admin_jogador', 'admin_clube') then raise exception 'O editor de elencos fica travado nas ligas.'; end if;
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
  end if;
  insert into turn_commands (league_id, turno, user_id, admin, cmd)
  values (p_league, v.turno, auth.uid(), v_admin and v_tipo like 'admin_%', p_cmd)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.enviar_comando(uuid, integer, jsonb) from public, anon;
grant execute on function public.enviar_comando(uuid, integer, jsonb) to authenticated;
