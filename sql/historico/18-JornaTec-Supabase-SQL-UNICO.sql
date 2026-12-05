-- JornaTec / Supabase — SQL ÚNICO CONSOLIDADO
-- Substitui os códigos SQL anteriores.
-- NÃO apaga tabelas nem os dados existentes.
-- Execute este arquivo inteiro no SQL Editor do Supabase.
--
-- IMPORTANTE:
-- 1) No Storage, crie um bucket chamado: documents
-- 2) Recomenda-se deixar o bucket PRIVADO.
-- 3) Não coloque a service_role key no HTML.

create extension if not exists pgcrypto;

-- =========================================================
-- 1. TABELAS
-- =========================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  section text,
  file_name text not null,
  mime_type text,
  file_size bigint,
  sha256 text,
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique(owner_id,name)
);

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

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text,
  author_email text,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.publication_settings (
  id text primary key,
  password_hash text,
  password_salt text,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

-- =========================================================
-- 2. RLS
-- =========================================================

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.categories enable row level security;
alter table public.events enable row level security;
alter table public.event_options enable row level security;
alter table public.event_votes enable row level security;
alter table public.comments enable row level security;
alter table public.publication_settings enable row level security;

-- =========================================================
-- 3. PROFILES
-- =========================================================

drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;

create policy profiles_select_own
on public.profiles
for select to authenticated
using (id = auth.uid());

create policy profiles_insert_own
on public.profiles
for insert to authenticated
with check (id = auth.uid());

create policy profiles_update_own
on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

-- =========================================================
-- 4. DOCUMENTOS / JORNAIS
-- Todos os autenticados podem ler.
-- Apenas o dono pode inserir, atualizar ou excluir.
-- =========================================================

drop policy if exists documents_select_own on public.documents;
drop policy if exists documents_select_authenticated on public.documents;
drop policy if exists jornatec_documents_select on public.documents;

drop policy if exists documents_insert_own on public.documents;
drop policy if exists jornatec_documents_insert on public.documents;

drop policy if exists documents_update_own on public.documents;

drop policy if exists documents_delete_own on public.documents;
drop policy if exists jornatec_documents_delete on public.documents;

create policy documents_select_authenticated
on public.documents
for select to authenticated
using (true);

create policy documents_insert_own
on public.documents
for insert to authenticated
with check (owner_id = auth.uid());

create policy documents_update_own
on public.documents
for update to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

create policy documents_delete_own
on public.documents
for delete to authenticated
using (owner_id = auth.uid());

-- =========================================================
-- 5. CATEGORIAS
-- Todos os autenticados podem ler.
-- Cada usuário controla suas próprias categorias.
-- =========================================================

drop policy if exists categories_own on public.categories;
drop policy if exists categories_select_authenticated on public.categories;
drop policy if exists categories_insert_own on public.categories;
drop policy if exists categories_update_own on public.categories;
drop policy if exists categories_delete_own on public.categories;

create policy categories_select_authenticated
on public.categories
for select to authenticated
using (true);

create policy categories_insert_own
on public.categories
for insert to authenticated
with check (owner_id = auth.uid());

create policy categories_update_own
on public.categories
for update to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

create policy categories_delete_own
on public.categories
for delete to authenticated
using (owner_id = auth.uid());

-- =========================================================
-- 6. EVENTOS
-- Todos os autenticados podem ler.
-- Apenas o dono pode criar/alterar/excluir.
-- =========================================================

drop policy if exists events_own on public.events;
drop policy if exists events_select_authenticated on public.events;
drop policy if exists events_insert_own on public.events;
drop policy if exists events_update_own on public.events;
drop policy if exists events_delete_own on public.events;
drop policy if exists jornatec_events_select on public.events;
drop policy if exists jornatec_events_insert on public.events;
drop policy if exists jornatec_events_delete on public.events;

create policy events_select_authenticated
on public.events
for select to authenticated
using (true);

create policy events_insert_own
on public.events
for insert to authenticated
with check (owner_id = auth.uid());

create policy events_update_own
on public.events
for update to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

create policy events_delete_own
on public.events
for delete to authenticated
using (owner_id = auth.uid());

-- =========================================================
-- 7. OPÇÕES DOS EVENTOS
-- Todos podem ler.
-- Dono do evento cria/exclui.
-- =========================================================

drop policy if exists event_options_read on public.event_options;
drop policy if exists event_options_write on public.event_options;
drop policy if exists event_options_select_authenticated on public.event_options;
drop policy if exists event_options_update_authenticated on public.event_options;
drop policy if exists event_options_insert_event_owner on public.event_options;
drop policy if exists event_options_delete_event_owner on public.event_options;
drop policy if exists jornatec_event_options_select on public.event_options;
drop policy if exists jornatec_event_options_insert on public.event_options;
drop policy if exists jornatec_event_options_delete on public.event_options;

create policy event_options_select_authenticated
on public.event_options
for select to authenticated
using (true);

create policy event_options_update_authenticated
on public.event_options
for update to authenticated
using (true)
with check (true);

create policy event_options_insert_event_owner
on public.event_options
for insert to authenticated
with check (
  exists (
    select 1
    from public.events e
    where e.id = event_id
      and e.owner_id = auth.uid()
  )
);

create policy event_options_delete_event_owner
on public.event_options
for delete to authenticated
using (
  exists (
    select 1
    from public.events e
    where e.id = event_id
      and e.owner_id = auth.uid()
  )
);

-- =========================================================
-- 8. VOTOS
-- Todos podem consultar.
-- Cada usuário só pode criar/alterar/excluir o próprio voto.
-- =========================================================

drop policy if exists event_votes_own on public.event_votes;
drop policy if exists event_votes_select_own on public.event_votes;
drop policy if exists event_votes_insert_own on public.event_votes;
drop policy if exists event_votes_update_own on public.event_votes;
drop policy if exists event_votes_delete_own on public.event_votes;
drop policy if exists jornatec_event_votes_select on public.event_votes;
drop policy if exists jornatec_event_votes_insert on public.event_votes;
drop policy if exists jornatec_event_votes_delete on public.event_votes;

create policy event_votes_select_authenticated
on public.event_votes
for select to authenticated
using (true);

create policy event_votes_insert_own
on public.event_votes
for insert to authenticated
with check (user_id = auth.uid());

create policy event_votes_update_own
on public.event_votes
for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy event_votes_delete_own
on public.event_votes
for delete to authenticated
using (user_id = auth.uid());

-- =========================================================
-- 9. COMENTÁRIOS
-- Todos podem ler; usuário cria/exclui os próprios.
-- =========================================================

drop policy if exists comments_read on public.comments;
drop policy if exists comments_select_authenticated on public.comments;
drop policy if exists comments_insert_own on public.comments;
drop policy if exists comments_delete_own on public.comments;

create policy comments_select_authenticated
on public.comments
for select to authenticated
using (true);

create policy comments_insert_own
on public.comments
for insert to authenticated
with check (user_id = auth.uid());

create policy comments_delete_own
on public.comments
for delete to authenticated
using (user_id = auth.uid());

-- =========================================================
-- 10. SENHA PERMANENTE DA ÁREA DE PUBLICAÇÃO
-- =========================================================

drop policy if exists publication_settings_select on public.publication_settings;
drop policy if exists publication_settings_insert on public.publication_settings;
drop policy if exists publication_settings_update on public.publication_settings;

create policy publication_settings_select
on public.publication_settings
for select to authenticated
using (id = 'global');

create policy publication_settings_insert
on public.publication_settings
for insert to authenticated
with check (
  id = 'global'
  and updated_by = auth.uid()
);

create policy publication_settings_update
on public.publication_settings
for update to authenticated
using (id = 'global')
with check (
  id = 'global'
  and updated_by = auth.uid()
);

-- =========================================================
-- 11. PERFIL AUTOMÁTICO APÓS CADASTRO
-- =========================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, username, display_name)
  values (
    new.id,
    lower(coalesce(
      new.raw_user_meta_data->>'username',
      split_part(new.email,'@',1)
    )),
    coalesce(
      new.raw_user_meta_data->>'display_name',
      split_part(new.email,'@',1)
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute procedure public.handle_new_user();

-- =========================================================
-- 12. STORAGE DOS JORNAIS
-- Crie antes, no painel Storage, o bucket privado "documents".
--
-- Os arquivos devem ser gravados pelo app em:
-- <ID_DO_USUARIO>/nome-do-arquivo.ext
--
-- A leitura é compartilhada entre usuários autenticados.
-- Inserção/alteração/exclusão ficam limitadas à pasta do dono.
-- =========================================================

drop policy if exists documents_storage_select on storage.objects;
drop policy if exists documents_storage_select_authenticated on storage.objects;
drop policy if exists documents_storage_insert on storage.objects;
drop policy if exists documents_storage_update on storage.objects;
drop policy if exists documents_storage_delete on storage.objects;
drop policy if exists jornatec_storage_documents_select on storage.objects;
drop policy if exists jornatec_storage_documents_insert on storage.objects;
drop policy if exists jornatec_storage_documents_delete on storage.objects;

create policy documents_storage_select_authenticated
on storage.objects
for select to authenticated
using (bucket_id = 'documents');

create policy documents_storage_insert
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy documents_storage_update
on storage.objects
for update to authenticated
using (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy documents_storage_delete
on storage.objects
for delete to authenticated
using (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- =========================================================
-- FIM
-- =========================================================
