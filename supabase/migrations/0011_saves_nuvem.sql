-- Save na conta: uma carreira solo por conta fica na nuvem (bucket privado "saves", pasta = id do usuário)
-- e abre em qualquer aparelho. O cliente envia o save comprimido (o mesmo do IndexedDB) e a ficha abaixo.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('saves', 'saves', false, 52428800, array['application/gzip'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- cada conta só mexe na própria pasta, e só no arquivo da carreira (um por conta)
drop policy if exists saves_obj_ler on storage.objects;
create policy saves_obj_ler on storage.objects for select to authenticated
  using (bucket_id = 'saves' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists saves_obj_criar on storage.objects;
create policy saves_obj_criar on storage.objects for insert to authenticated
  with check (bucket_id = 'saves' and name = auth.uid()::text || '/carreira.json.gz');
drop policy if exists saves_obj_atualizar on storage.objects;
create policy saves_obj_atualizar on storage.objects for update to authenticated
  using (bucket_id = 'saves' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'saves' and name = auth.uid()::text || '/carreira.json.gz');
drop policy if exists saves_obj_apagar on storage.objects;
create policy saves_obj_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'saves' and (storage.foldername(name))[1] = auth.uid()::text);

-- ficha da carreira na nuvem (o que a tela inicial mostra antes de baixar)
create table if not exists public.saves_nuvem (
  user_id uuid primary key references auth.users on delete cascade,
  slot text not null check (char_length(slot) between 1 and 64),
  nome text check (char_length(nome) <= 60),
  clube text check (char_length(clube) <= 80),
  selecao text check (char_length(selecao) <= 80),
  data_jogo text check (char_length(data_jogo) <= 40),
  ano integer,
  atleta boolean not null default false,
  tamanho integer,
  atualizado timestamptz not null default now()
);
alter table public.saves_nuvem enable row level security;
revoke all on public.saves_nuvem from anon;
grant select, insert, update, delete on public.saves_nuvem to authenticated;
drop policy if exists saves_nuvem_dono on public.saves_nuvem;
create policy saves_nuvem_dono on public.saves_nuvem for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
