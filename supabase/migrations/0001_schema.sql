-- Avaliador — esquema inicial
-- Rode no Supabase: SQL Editor > cole este arquivo > Run
-- (ou `supabase db push` se estiver usando a CLI)

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------
create type public.papel_usuario as enum ('gerente', 'avaliador');
create type public.status_avaliacao as enum ('avaliado', 'comprado', 'a_venda', 'vendido', 'nao_fechou');

-- ---------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------
create table public.lojas (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null check (char_length(nome) between 2 and 120),
  criado_em  timestamptz not null default now()
);

create table public.perfis (
  id         uuid primary key references auth.users (id) on delete cascade,
  loja_id    uuid references public.lojas (id) on delete set null,
  nome       text not null default '',
  email      text not null,
  papel      public.papel_usuario not null default 'avaliador',
  criado_em  timestamptz not null default now()
);
create index perfis_loja_idx on public.perfis (loja_id);

create table public.convites (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references public.lojas (id) on delete cascade,
  email       text not null check (position('@' in email) > 1),
  papel       public.papel_usuario not null default 'avaliador',
  criado_por  uuid references auth.users (id) on delete set null default auth.uid(),
  aceito_em   timestamptz,
  criado_em   timestamptz not null default now(),
  unique (loja_id, email)
);

-- helpers usados em defaults e políticas
create function public.minha_loja() returns uuid
language sql stable security definer set search_path = ''
as $$ select loja_id from public.perfis where id = auth.uid() $$;

create function public.sou_gerente() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and papel = 'gerente' and loja_id is not null
  )
$$;

create table public.avaliacoes (
  id                     uuid primary key default gen_random_uuid(),
  loja_id                uuid not null default public.minha_loja() references public.lojas (id) on delete cascade,
  criado_por             uuid references auth.users (id) on delete set null default auth.uid(),
  placa                  text not null default '',
  modelo                 text not null default '',
  ano                    int check (ano between 1950 and 2100),
  km                     int check (km >= 0),
  fipe                   numeric(12,2) check (fipe >= 0),
  preco_venda            numeric(12,2) check (preco_venda >= 0),
  valor_pedido           numeric(12,2) check (valor_pedido >= 0),
  checklist              jsonb not null default '{}'::jsonb,
  despesa_documentacao   numeric(12,2) not null default 0,
  despesa_transferencia  numeric(12,2) not null default 0,
  despesa_estetica       numeric(12,2) not null default 0,
  despesa_outras         numeric(12,2) not null default 0,
  comissao_pct           numeric(5,2) not null default 3 check (comissao_pct between 0 and 100),
  margem_pct             numeric(5,2) not null default 12 check (margem_pct between 0 and 100),
  observacoes            text not null default '',
  status                 public.status_avaliacao not null default 'avaliado',
  valor_pago             numeric(12,2) check (valor_pago >= 0),
  vendido_por            numeric(12,2) check (vendido_por >= 0),
  comprado_em            date,
  vendido_em             date,
  criado_em              timestamptz not null default now(),
  atualizado_em          timestamptz not null default now(),
  constraint placa_ou_modelo check (placa <> '' or modelo <> '')
);
create index avaliacoes_loja_atualizado_idx on public.avaliacoes (loja_id, atualizado_em desc);
create index avaliacoes_loja_status_idx on public.avaliacoes (loja_id, status);
create index avaliacoes_placa_idx on public.avaliacoes (loja_id, placa);

create table public.avaliacao_fotos (
  id            uuid primary key default gen_random_uuid(),
  avaliacao_id  uuid not null references public.avaliacoes (id) on delete cascade,
  loja_id       uuid not null default public.minha_loja() references public.lojas (id) on delete cascade,
  caminho       text not null unique,
  criado_em     timestamptz not null default now()
);
create index avaliacao_fotos_avaliacao_idx on public.avaliacao_fotos (avaliacao_id);

-- ---------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------
create function public.tocar_atualizado_em() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

create trigger avaliacoes_atualizado_em
before update on public.avaliacoes
for each row execute function public.tocar_atualizado_em();

-- Ao criar uma conta: cria o perfil e, se houver convite para o e-mail, já entra na loja
create function public.ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_convite uuid;
  v_loja    uuid;
  v_papel   public.papel_usuario;
begin
  select c.id, c.loja_id, c.papel into v_convite, v_loja, v_papel
  from public.convites c
  where lower(c.email) = lower(new.email) and c.aceito_em is null
  order by c.criado_em desc
  limit 1;

  insert into public.perfis (id, email, nome, loja_id, papel)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'nome', ''),
    v_loja,
    coalesce(v_papel, 'avaliador'::public.papel_usuario)
  );

  if v_convite is not null then
    update public.convites set aceito_em = now() where id = v_convite;
  end if;
  return new;
end $$;

create trigger ao_criar_usuario
after insert on auth.users
for each row execute function public.ao_criar_usuario();

-- ---------------------------------------------------------------
-- Funções chamadas pelo app (RPC)
-- ---------------------------------------------------------------

-- Cria a loja e torna quem criou o gerente
create function public.criar_loja(p_nome text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_loja uuid;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if public.minha_loja() is not null then raise exception 'você já faz parte de uma loja'; end if;

  insert into public.lojas (nome) values (trim(p_nome)) returning id into v_loja;
  update public.perfis set loja_id = v_loja, papel = 'gerente' where id = auth.uid();
  return v_loja;
end $$;

-- Para quem já tinha conta e foi convidado depois
create function public.aceitar_convite_pendente() returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_convite uuid;
  v_loja    uuid;
  v_papel   public.papel_usuario;
  v_email   text;
begin
  if auth.uid() is null or public.minha_loja() is not null then
    return public.minha_loja();
  end if;

  select email into v_email from public.perfis where id = auth.uid();

  select c.id, c.loja_id, c.papel into v_convite, v_loja, v_papel
  from public.convites c
  where lower(c.email) = lower(v_email) and c.aceito_em is null
  order by c.criado_em desc
  limit 1;

  if v_convite is null then return null; end if;

  update public.perfis set loja_id = v_loja, papel = v_papel where id = auth.uid();
  update public.convites set aceito_em = now() where id = v_convite;
  return v_loja;
end $$;

-- Gerente muda o papel de alguém da equipe (sem deixar a loja sem gerente)
create function public.definir_papel(p_usuario uuid, p_papel public.papel_usuario) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.sou_gerente() then raise exception 'apenas gerentes'; end if;
  if not exists (select 1 from public.perfis where id = p_usuario and loja_id = public.minha_loja()) then
    raise exception 'usuário não é desta loja';
  end if;
  if p_papel = 'avaliador' and (
    select count(*) from public.perfis
    where loja_id = public.minha_loja() and papel = 'gerente' and id <> p_usuario
  ) = 0 then
    raise exception 'a loja precisa de pelo menos um gerente';
  end if;
  update public.perfis set papel = p_papel where id = p_usuario;
end $$;

-- Gerente tira alguém da equipe (a conta continua existindo, só perde o acesso à loja)
create function public.remover_membro(p_usuario uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.sou_gerente() then raise exception 'apenas gerentes'; end if;
  if p_usuario = auth.uid() then raise exception 'você não pode remover a si mesmo'; end if;
  update public.perfis
     set loja_id = null, papel = 'avaliador'
   where id = p_usuario and loja_id = public.minha_loja();
end $$;

-- ---------------------------------------------------------------
-- Segurança (RLS): cada loja só vê os próprios dados
-- ---------------------------------------------------------------
alter table public.lojas            enable row level security;
alter table public.perfis           enable row level security;
alter table public.convites         enable row level security;
alter table public.avaliacoes       enable row level security;
alter table public.avaliacao_fotos  enable row level security;

-- lojas
create policy "lojas: ver a minha" on public.lojas
  for select to authenticated using (id = public.minha_loja());
create policy "lojas: gerente edita" on public.lojas
  for update to authenticated using (id = public.minha_loja() and public.sou_gerente());
revoke update on public.lojas from authenticated;
grant update (nome) on public.lojas to authenticated;

-- perfis: vejo o meu e os da minha loja; só edito o meu nome
create policy "perfis: ver" on public.perfis
  for select to authenticated using (id = auth.uid() or loja_id = public.minha_loja());
create policy "perfis: editar o meu" on public.perfis
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.perfis from authenticated;
grant update (nome) on public.perfis to authenticated;

-- convites: só gerente
create policy "convites: gerente vê" on public.convites
  for select to authenticated using (loja_id = public.minha_loja() and public.sou_gerente());
create policy "convites: gerente cria" on public.convites
  for insert to authenticated with check (loja_id = public.minha_loja() and public.sou_gerente());
create policy "convites: gerente apaga" on public.convites
  for delete to authenticated using (loja_id = public.minha_loja() and public.sou_gerente());

-- avaliações: toda a equipe vê e edita; apagar só gerente ou quem criou
create policy "avaliacoes: ver" on public.avaliacoes
  for select to authenticated using (loja_id = public.minha_loja());
create policy "avaliacoes: criar" on public.avaliacoes
  for insert to authenticated with check (loja_id = public.minha_loja());
create policy "avaliacoes: editar" on public.avaliacoes
  for update to authenticated
  using (loja_id = public.minha_loja()) with check (loja_id = public.minha_loja());
create policy "avaliacoes: apagar" on public.avaliacoes
  for delete to authenticated
  using (loja_id = public.minha_loja() and (public.sou_gerente() or criado_por = auth.uid()));

-- fotos
create policy "fotos: ver" on public.avaliacao_fotos
  for select to authenticated using (loja_id = public.minha_loja());
create policy "fotos: criar" on public.avaliacao_fotos
  for insert to authenticated with check (
    loja_id = public.minha_loja()
    and exists (select 1 from public.avaliacoes a where a.id = avaliacao_id and a.loja_id = public.minha_loja())
  );
create policy "fotos: apagar" on public.avaliacao_fotos
  for delete to authenticated using (loja_id = public.minha_loja());

-- ---------------------------------------------------------------
-- Storage: bucket privado, uma pasta por loja  (fotos/<loja_id>/<avaliacao_id>/<arquivo>.jpg)
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "storage fotos: ver da loja" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.minha_loja()::text);
create policy "storage fotos: enviar para a loja" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.minha_loja()::text);
create policy "storage fotos: apagar da loja" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.minha_loja()::text);

-- ---------------------------------------------------------------
-- Tempo real: o pátio atualiza sozinho quando alguém da equipe muda algo
-- ---------------------------------------------------------------
alter publication supabase_realtime add table public.avaliacoes;
