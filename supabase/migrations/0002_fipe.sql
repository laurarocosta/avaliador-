-- Avaliador — cache da FIPE e vínculo da avaliação com o código FIPE
-- Rode depois do 0001_schema.sql

-- Cache compartilhado das respostas da API FIPE.
-- Só o servidor (service role) lê e grava: RLS ligado e nenhuma política para usuários.
create table public.fipe_cache (
  chave          text primary key,
  dados          jsonb not null,
  expira_em      timestamptz not null,
  atualizado_em  timestamptz not null default now()
);
alter table public.fipe_cache enable row level security;
revoke all on public.fipe_cache from anon, authenticated;
create index fipe_cache_expira_idx on public.fipe_cache (expira_em);

-- Guarda de onde veio o valor FIPE da avaliação, para poder atualizar depois
alter table public.avaliacoes
  add column codigo_fipe      text check (codigo_fipe ~ '^\d{6}-\d$'),
  add column fipe_ano_codigo  text check (fipe_ano_codigo ~ '^\d{4,5}-\d$'),
  add column fipe_mes         text;

-- Limpeza opcional de cache vencido (rode de vez em quando, ou agende com pg_cron):
-- delete from public.fipe_cache where expira_em < now() - interval '30 days';
