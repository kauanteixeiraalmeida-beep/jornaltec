-- JornaTec / Supabase — SQL ÚNICO CORRIGIDO PARA O HTML ENVIADO
-- Compatível com o aplicativo JornaTec-corrigido.html
--
-- PRINCIPAIS CORREÇÕES:
-- 1) documents usa exatamente os campos chamados pelo HTML:
--    name, type, size, date, hash, storage_path.
-- 2) O Storage usado pelo HTML é o bucket "docs".
-- 3) Leitura de documents é compartilhada entre usuários autenticados.
-- 4) Cada usuário só pode alterar/excluir seus próprios documentos.
-- 5) O bucket "docs" é criado se ainda não existir.
--
-- IMPORTANTE: este SQL NÃO apaga tabelas nem dados existentes.
-- Se você já executou o SQL anterior com colunas diferentes em documents,
-- veja a seção de compatibilidade abaixo antes de usar.

create extension if not exists pgcrypto;

-- ============================================================
-- 1. PERFIL
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ============================================================
-- 2. DOCUMENTOS — estrutura usada pelo HTML
-- ============================================================
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  section text default '',
  name text not null,
  type text,
  size bigint default 0,
  date text not null,
  hash text,
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

-- Se a tabela documents já existia com o esquema do SQL antigo,
-- adiciona as colunas que o HTML utiliza sem apagar os dados.
alter table public.documents add column if not exists section text default '';
alter table public.documents add column if not exists name text;
alter table public.documents add column if not exists type text;
alter table public.documents add column if not exists size bigint default 0;
alter table public.documents add column if not exists date text;
alter table public.documents add column if not exists hash text;
alter table public.documents add column if not exists storage_path text;
alter table public.documents add column if not exists created_at timestamptz default now();

-- Migração de nomes do esquema antigo, quando existirem.
-- Usa SQL dinâmico para não gerar erro em um banco novo, onde as colunas
-- file_name/mime_type/file_size/sha256 ainda não existem.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='documents' and column_name='file_name') then
    execute 'update public.documents set name = coalesce(name, file_name) where name is null';
  end if;

  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='documents' and column_name='mime_type') then
    execute 'update public.documents set type = coalesce(type, mime_type) where type is null';
  end if;

  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='documents' and column_name='file_size') then
    execute 'update public.documents set size = coalesce(size, file_size, 0)';
  end if;

  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='documents' and column_name='sha256') then
    execute 'update public.documents set hash = coalesce(hash, sha256) where hash is null';
  end if;
end $$;

-- Para registros antigos, tenta preencher date com created_at.
update public.documents
set date = coalesce(date, created_at::text, now()::text)
where date is null;

-- Atenção: não renomeamos file_name/mime_type/file_size/sha256 automaticamente,
-- porque isso poderia quebrar outro cliente. O HTML atual usa somente os campos acima.

alter table public.documents enable row level security;

drop policy if exists documents_select_own on public.documents;
drop policy if exists documents_select_authenticated on public.documents;
drop policy if exists jornatec_documents_select on public.documents;
drop policy if exists documents_insert_own on public.documents;
drop policy if exists jornatec_documents_insert on public.documents;
drop policy if exists documents_update_own on public.documents;
drop policy if exists documents_delete_own on public.documents;
drop policy if exists jornatec_documents_delete on public.documents;

-- TODOS os usuários autenticados podem ver os documentos publicados.
create policy documents_select_authenticated on public.documents
  for select to authenticated using (true);

-- Só o dono pode criar/alterar/excluir o próprio documento.
create policy documents_insert_own on public.documents
  for insert to authenticated
  with check (owner_id = auth.uid());

create policy documents_update_own on public.documents
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy documents_delete_own on public.documents
  for delete to authenticated
  using (owner_id = auth.uid());

-- ============================================================
-- 3. CATEGORIAS
-- ============================================================
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique(owner_id,name)
);

alter table public.categories enable row level security;
drop policy if exists categories_own on public.categories;
drop policy if exists categories_select_authenticated on public.categories;
drop policy if exists categories_insert_own on public.categories;
drop policy if exists categories_update_own on public.categories;
drop policy if exists categories_delete_own on public.categories;
create policy categories_select_authenticated on public.categories for select to authenticated using (true);
create policy categories_insert_own on public.categories for insert to authenticated with check (owner_id=auth.uid());
create policy categories_update_own on public.categories for update to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());
create policy categories_delete_own on public.categories for delete to authenticated using (owner_id=auth.uid());

-- ============================================================
-- 4. EVENTOS / VOTAÇÕES
-- ============================================================
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('aviso','opcoes')),
  title text not null,
  text text,
  created_at timestamptz not null default now()
);

create table if not exists public.event_options (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  text text not null,
  votes integer not null default 0
);

create table if not exists public.event_votes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  option_index integer not null,
  created_at timestamptz not null default now(),
  unique(event_id,user_id)
);

alter table public.events enable row level security;
alter table public.event_options enable row level security;
alter table public.event_votes enable row level security;

drop policy if exists events_own on public.events;
drop policy if exists events_select_authenticated on public.events;
drop policy if exists events_insert_own on public.events;
drop policy if exists events_update_own on public.events;
drop policy if exists events_delete_own on public.events;
create policy events_select_authenticated on public.events for select to authenticated using (true);
create policy events_insert_own on public.events for insert to authenticated with check (owner_id=auth.uid());
create policy events_update_own on public.events for update to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());
create policy events_delete_own on public.events for delete to authenticated using (owner_id=auth.uid());

drop policy if exists event_options_read on public.event_options;
drop policy if exists event_options_write on public.event_options;
drop policy if exists event_options_select_authenticated on public.event_options;
drop policy if exists event_options_update_authenticated on public.event_options;
drop policy if exists event_options_insert_event_owner on public.event_options;
drop policy if exists event_options_delete_event_owner on public.event_options;
create policy event_options_select_authenticated on public.event_options for select to authenticated using (true);
create policy event_options_insert_event_owner on public.event_options for insert to authenticated with check (exists(select 1 from public.events e where e.id=event_id and e.owner_id=auth.uid()));
create policy event_options_update_authenticated on public.event_options for update to authenticated using (exists(select 1 from public.events e where e.id=event_id and e.owner_id=auth.uid())) with check (exists(select 1 from public.events e where e.id=event_id and e.owner_id=auth.uid()));
create policy event_options_delete_event_owner on public.event_options for delete to authenticated using (exists(select 1 from public.events e where e.id=event_id and e.owner_id=auth.uid()));

drop policy if exists event_votes_select_authenticated on public.event_votes;
drop policy if exists event_votes_insert_own on public.event_votes;
drop policy if exists event_votes_update_own on public.event_votes;
drop policy if exists event_votes_delete_own on public.event_votes;
create policy event_votes_select_authenticated on public.event_votes for select to authenticated using (true);
create policy event_votes_insert_own on public.event_votes for insert to authenticated with check (user_id=auth.uid());
create policy event_votes_update_own on public.event_votes for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy event_votes_delete_own on public.event_votes for delete to authenticated using (user_id=auth.uid());

-- ============================================================
-- 5. COMENTÁRIOS
-- ============================================================
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text,
  author_email text,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.comments enable row level security;
drop policy if exists comments_read on public.comments;
drop policy if exists comments_select_authenticated on public.comments;
drop policy if exists comments_insert_own on public.comments;
drop policy if exists comments_delete_own on public.comments;
create policy comments_select_authenticated on public.comments for select to authenticated using (true);
create policy comments_insert_own on public.comments for insert to authenticated with check (user_id=auth.uid());
create policy comments_delete_own on public.comments for delete to authenticated using (user_id=auth.uid());

-- ============================================================
-- 6. CONFIGURAÇÃO DE PUBLICAÇÃO
-- Mantida para futuras versões; o HTML atual ainda guarda a senha
-- de publicação localmente no navegador.
-- ============================================================
create table if not exists public.publication_settings (
  id text primary key,
  password_hash text,
  password_salt text,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

alter table public.publication_settings enable row level security;
drop policy if exists publication_settings_select on public.publication_settings;
drop policy if exists publication_settings_insert on public.publication_settings;
drop policy if exists publication_settings_update on public.publication_settings;
create policy publication_settings_select on public.publication_settings for select to authenticated using (id='global');
create policy publication_settings_insert on public.publication_settings for insert to authenticated with check (id='global' and updated_by=auth.uid());
create policy publication_settings_update on public.publication_settings for update to authenticated using (id='global') with check (id='global' and updated_by=auth.uid());

-- ============================================================
-- 7. PERFIL AUTOMÁTICO AO CRIAR CONTA
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  insert into public.profiles(id,username,display_name)
  values(
    new.id,
    lower(coalesce(new.raw_user_meta_data->>'username',split_part(new.email,'@',1))),
    coalesce(new.raw_user_meta_data->>'display_name',split_part(new.email,'@',1))
  )
  on conflict(id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- ============================================================
-- 8. STORAGE — bucket usado pelo HTML: "docs"
-- ============================================================
insert into storage.buckets (id,name,public)
values ('docs','docs',false)
on conflict (id) do nothing;

drop policy if exists documents_storage_select on storage.objects;
drop policy if exists documents_storage_select_authenticated on storage.objects;
drop policy if exists documents_storage_insert on storage.objects;
drop policy if exists documents_storage_update on storage.objects;
drop policy if exists documents_storage_delete on storage.objects;
drop policy if exists jornatec_storage_documents_select on storage.objects;
drop policy if exists jornatec_storage_documents_insert on storage.objects;
drop policy if exists jornatec_storage_documents_delete on storage.objects;

create policy documents_storage_select_authenticated on storage.objects
  for select to authenticated
  using (bucket_id='docs');

create policy documents_storage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id='docs' and (storage.foldername(name))[1]=auth.uid()::text);

create policy documents_storage_update on storage.objects
  for update to authenticated
  using (bucket_id='docs' and (storage.foldername(name))[1]=auth.uid()::text)
  with check (bucket_id='docs' and (storage.foldername(name))[1]=auth.uid()::text);

create policy documents_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id='docs' and (storage.foldername(name))[1]=auth.uid()::text);

-- ============================================================
-- FIM
-- ============================================================
