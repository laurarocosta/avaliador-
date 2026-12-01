-- Avaliador — guarda na avaliação os dados vindos da consulta de placa
-- Rode depois do 0002_fipe.sql
alter table public.avaliacoes add column dados_placa jsonb;
-- (o cache das consultas usa a tabela fipe_cache, com chave "placa:ABC1D23")
