-- No Supabase o pgcrypto fica no schema "extensions"; o código de convite passa a usar gen_random_uuid() (nativo).
create or replace function public.criar_liga(p_nome text, p_seed integer, p_modo text, p_nome_tecnico text, p_versao text)
returns public.leagues
language plpgsql security definer set search_path = public as $$
declare
  v public.leagues;
  v_codigo text;
begin
  if auth.uid() is null then raise exception 'Faça login.'; end if;
  loop
    v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from leagues where codigo = v_codigo);
  end loop;
  insert into leagues (nome, admin_id, codigo, seed, modo, versao_dados)
  values (p_nome, auth.uid(), v_codigo, p_seed, coalesce(p_modo, 'acumula'), p_versao)
  returning * into v;
  insert into league_members (league_id, user_id, nome) values (v.id, auth.uid(), p_nome_tecnico);
  insert into profiles (id, nome) values (auth.uid(), p_nome_tecnico) on conflict (id) do update set nome = excluded.nome;
  return v;
end;
$$;
revoke execute on function public.criar_liga(text, integer, text, text, text) from public, anon;
grant execute on function public.criar_liga(text, integer, text, text, text) to authenticated;
