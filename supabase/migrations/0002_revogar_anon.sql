-- RPCs só para usuários autenticados (o padrão do Postgres concede EXECUTE a PUBLIC, que inclui anon).
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'criar_liga', 'entrar_liga', 'enviar_comando', 'marcar_pronto', 'forcar_avanco', 'definir_trava',
      'definir_modo', 'expulsar', 'publicar_hash', 'restaurar_comandos', 'eh_membro', 'eh_admin')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
