-- Leilão de elencos: cada sala é uma linha com o estado completo (regras, lances, times, campeonato).
-- Só a função `leilao` (chave de serviço) lê e grava; os aparelhos falam com a função, nunca com a tabela.
-- `versao` evita que duas chamadas ao mesmo tempo se sobrescrevam (grava só se a versão não mudou).

create table if not exists public.leilao_salas (
  codigo text primary key check (codigo ~ '^[A-Z2-9]{5}$'),
  estado jsonb not null,
  versao integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists leilao_salas_atualizado on public.leilao_salas (atualizado_em);
alter table public.leilao_salas enable row level security;
revoke all on public.leilao_salas from anon, authenticated;
