-- ============================================================
-- JornaTec / Supabase — SQL FINAL CONSOLIDADO
-- Compatível com o HTML JornaTec corrigido.
-- Pode ser executado novamente: as policies deste arquivo são
-- removidas antes de serem recriadas.
-- NÃO apaga tabelas nem dados existentes.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1. TABELAS
-- ------------------------------------------------------------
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

-- Migração de compatibilidade: versões anteriores do JornaTec usavam
-- name/type/size/hash/date. O app atual grava também esses nomes para
-- manter compatibilidade sem apagar os dados existentes.
alter table public.documents add column if not exists name text;
alter table public.documents add column if not exists type text;
alter table public.documents add column if not exists size bigint;
alter table public.documents add column if not exists hash text;
alter table public.documents add column if not exists date timestamptz;
alter table public.documents add column if not exists file_name text;
alter table public.documents add column if not exists mime_type text;
alter table public.documents add column if not exists file_size bigint;
alter table public.documents add column if not exists sha256 text;
alter table public.documents add column if not exists storage_path text;
alter table public.documents add column if not exists section text;
alter table public.documents add column if not exists title text;

update public.documents
set name = coalesce(nullif(name,''), file_name)
where name is null or name = '';

update public.documents
set file_name = coalesce(nullif(file_name,''), name)
where file_name is null or file_name = '';

update public.documents
set type = coalesce(nullif(type,''), mime_type)
where type is null or type = '';

update public.documents
set mime_type = coalesce(nullif(mime_type,''), type)
where mime_type is null or mime_type = '';

update public.documents
set size = coalesce(size, file_size)
where size is null;

update public.documents
set file_size = coalesce(file_size, size)
where file_size is null;

update public.documents
set hash = coalesce(nullif(hash,''), sha256)
where hash is null or hash = '';

update public.documents
set sha256 = coalesce(nullif(sha256,''), hash)
where sha256 is null or sha256 = '';

update public.documents
set date = coalesce(date, created_at)
where date is null;

-- O app precisa de um nome; documentos antigos sem nome recebem um
-- nome neutro para não quebrar a restrição NOT NULL.
update public.documents
set name = 'documento-' || id::text
where name is null or trim(name) = '';
update public.documents
set file_name = name
where file_name is null or trim(file_name) = '';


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

-- Tema visual dos eventos: cor, animação, textura e imagem de capa.
alter table public.events add column if not exists theme jsonb not null default '{}'::jsonb;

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

-- Caso uma tabela já exista de versão anterior, garante as colunas usadas pelo app.
alter table public.documents add column if not exists section text;
alter table public.documents add column if not exists file_name text;
alter table public.documents add column if not exists mime_type text;
alter table public.documents add column if not exists file_size bigint;
alter table public.documents add column if not exists sha256 text;
alter table public.documents add column if not exists storage_path text;

-- ------------------------------------------------------------
-- 2. RLS
-- ------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.categories enable row level security;
alter table public.events enable row level security;
alter table public.event_options enable row level security;
alter table public.event_votes enable row level security;
alter table public.comments enable row level security;
alter table public.publication_settings enable row level security;

-- ------------------------------------------------------------
-- 3. PROFILES
-- ------------------------------------------------------------
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_select_own on public.profiles
for select to authenticated using (id = auth.uid());
create policy profiles_insert_own on public.profiles
for insert to authenticated with check (id = auth.uid());
create policy profiles_update_own on public.profiles
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ------------------------------------------------------------
-- 4. DOCUMENTOS
-- Todos os autenticados leem; somente o dono altera/exclui.
-- ------------------------------------------------------------
drop policy if exists documents_select_own on public.documents;
drop policy if exists documents_select_authenticated on public.documents;
drop policy if exists jornatec_documents_select on public.documents;
drop policy if exists documents_insert_own on public.documents;
drop policy if exists jornatec_documents_insert on public.documents;
drop policy if exists documents_update_own on public.documents;
drop policy if exists documents_delete_own on public.documents;
drop policy if exists jornatec_documents_delete on public.documents;
create policy documents_select_authenticated on public.documents
for select to authenticated using (true);
create policy documents_insert_own on public.documents
for insert to authenticated with check (owner_id = auth.uid());
create policy documents_update_own on public.documents
for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy documents_delete_own on public.documents
for delete to authenticated using (owner_id = auth.uid());

-- ------------------------------------------------------------
-- 5. CATEGORIAS
-- ------------------------------------------------------------
drop policy if exists categories_own on public.categories;
drop policy if exists categories_select_authenticated on public.categories;
drop policy if exists categories_insert_own on public.categories;
drop policy if exists categories_update_own on public.categories;
drop policy if exists categories_delete_own on public.categories;
create policy categories_select_authenticated on public.categories
for select to authenticated using (true);
create policy categories_insert_own on public.categories
for insert to authenticated with check (owner_id = auth.uid());
create policy categories_update_own on public.categories
for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy categories_delete_own on public.categories
for delete to authenticated using (owner_id = auth.uid());

-- ------------------------------------------------------------
-- 6. EVENTOS
-- ------------------------------------------------------------
drop policy if exists events_own on public.events;
drop policy if exists events_select_authenticated on public.events;
drop policy if exists events_insert_own on public.events;
drop policy if exists events_update_own on public.events;
drop policy if exists events_delete_own on public.events;
drop policy if exists jornatec_events_select on public.events;
drop policy if exists jornatec_events_insert on public.events;
drop policy if exists jornatec_events_delete on public.events;
create policy events_select_authenticated on public.events
for select to authenticated using (true);
create policy events_insert_own on public.events
for insert to authenticated with check (owner_id = auth.uid());
create policy events_update_own on public.events
for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy events_delete_own on public.events
for delete to authenticated using (owner_id = auth.uid());

-- ------------------------------------------------------------
-- 7. OPÇÕES
-- Leitura para todos. Criação/exclusão somente pelo dono do evento.
-- NÃO existe UPDATE aberto: contagem de votos só muda via RPC.
-- ------------------------------------------------------------
drop policy if exists event_options_read on public.event_options;
drop policy if exists event_options_write on public.event_options;
drop policy if exists event_options_select_authenticated on public.event_options;
drop policy if exists event_options_update_authenticated on public.event_options;
drop policy if exists event_options_insert_event_owner on public.event_options;
drop policy if exists event_options_delete_event_owner on public.event_options;
drop policy if exists jornatec_event_options_select on public.event_options;
drop policy if exists jornatec_event_options_insert on public.event_options;
drop policy if exists jornatec_event_options_delete on public.event_options;
create policy event_options_select_authenticated on public.event_options
for select to authenticated using (true);
create policy event_options_insert_event_owner on public.event_options
for insert to authenticated with check (
  exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid())
);
create policy event_options_delete_event_owner on public.event_options
for delete to authenticated using (
  exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid())
);

-- ------------------------------------------------------------
-- 8. VOTOS
-- Cada conta tem no máximo um voto por evento.
-- ------------------------------------------------------------
drop policy if exists event_votes_own on public.event_votes;
drop policy if exists event_votes_select_own on public.event_votes;
drop policy if exists event_votes_select_authenticated on public.event_votes;
drop policy if exists event_votes_select_authenticated on public.event_votes;
drop policy if exists event_votes_insert_own on public.event_votes;
drop policy if exists event_votes_update_own on public.event_votes;
drop policy if exists event_votes_delete_own on public.event_votes;
drop policy if exists jornatec_event_votes_select on public.event_votes;
drop policy if exists jornatec_event_votes_insert on public.event_votes;
drop policy if exists jornatec_event_votes_delete on public.event_votes;
create policy event_votes_select_authenticated on public.event_votes
for select to authenticated using (true);
create policy event_votes_insert_own on public.event_votes
for insert to authenticated with check (user_id = auth.uid());
create policy event_votes_update_own on public.event_votes
for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy event_votes_delete_own on public.event_votes
for delete to authenticated using (user_id = auth.uid());

-- RPC atômica usada pelo HTML para votar.
create or replace function public.cast_event_vote(p_event_id uuid, p_option_index integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_event_id uuid;
  v_type text;
  v_old integer;
  v_old_option_id uuid;
  v_new_option_id uuid;
begin
  if v_user is null then raise exception 'Usuário não autenticado'; end if;
  if p_option_index < 0 then raise exception 'Opção inválida'; end if;

  select id, type into v_event_id, v_type
  from public.events
  where id = p_event_id
  for update;

  if v_event_id is null then raise exception 'Evento não encontrado'; end if;
  if v_type <> 'opcoes' then raise exception 'Este evento não é uma enquete'; end if;

  select option_index into v_old
  from public.event_votes
  where event_id = p_event_id and user_id = v_user
  for update;

  select id into v_new_option_id
  from public.event_options
  where event_id = p_event_id
  order by id
  offset p_option_index limit 1;

  if v_new_option_id is null then raise exception 'Opção inválida'; end if;
  if v_old is not null and v_old = p_option_index then return; end if;

  if v_old is not null then
    select id into v_old_option_id
    from public.event_options
    where event_id = p_event_id
    order by id
    offset v_old limit 1;
    if v_old_option_id is not null then
      update public.event_options
      set votes = greatest(0, votes - 1)
      where id = v_old_option_id;
    end if;
  end if;

  update public.event_options set votes = votes + 1 where id = v_new_option_id;

  insert into public.event_votes(event_id,user_id,option_index)
  values(p_event_id,v_user,p_option_index)
  on conflict(event_id,user_id)
  do update set option_index = excluded.option_index;
end;
$$;
revoke all on function public.cast_event_vote(uuid,integer) from public;
grant execute on function public.cast_event_vote(uuid,integer) to authenticated;

-- ------------------------------------------------------------
-- 9. COMENTÁRIOS
-- ------------------------------------------------------------
drop policy if exists comments_read on public.comments;
drop policy if exists comments_select_authenticated on public.comments;
drop policy if exists comments_insert_own on public.comments;
drop policy if exists comments_delete_own on public.comments;
create policy comments_select_authenticated on public.comments
for select to authenticated using (true);
create policy comments_insert_own on public.comments
for insert to authenticated with check (user_id = auth.uid());
create policy comments_delete_own on public.comments
for delete to authenticated using (user_id = auth.uid());

-- ------------------------------------------------------------
-- 10. SENHA GLOBAL DA ÁREA DE PUBLICAÇÃO
-- O HTML corrigido lê/escreve somente a linha id='global'.
-- ------------------------------------------------------------
drop policy if exists publication_settings_select on public.publication_settings;
drop policy if exists publication_settings_insert on public.publication_settings;
drop policy if exists publication_settings_update on public.publication_settings;
create policy publication_settings_select on public.publication_settings
for select to authenticated using (id = 'global');
create policy publication_settings_insert on public.publication_settings
for insert to authenticated with check (id = 'global' and updated_by = auth.uid());
create policy publication_settings_update on public.publication_settings
for update to authenticated using (id = 'global') with check (id = 'global' and updated_by = auth.uid());

-- ------------------------------------------------------------
-- 11. PERFIL AUTOMÁTICO
-- ------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id,username,display_name)
  values (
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

-- ------------------------------------------------------------
-- 12. STORAGE
-- Cria/garante bucket privado "documents".
-- ------------------------------------------------------------
insert into storage.buckets(id,name,public)
values('documents','documents',false)
on conflict(id) do update set public=false;

drop policy if exists documents_storage_select on storage.objects;
drop policy if exists documents_storage_select_authenticated on storage.objects;
drop policy if exists documents_storage_insert on storage.objects;
drop policy if exists documents_storage_update on storage.objects;
drop policy if exists documents_storage_delete on storage.objects;
drop policy if exists jornatec_storage_documents_select on storage.objects;
drop policy if exists jornatec_storage_documents_insert on storage.objects;
drop policy if exists jornatec_storage_documents_delete on storage.objects;
create policy documents_storage_select_authenticated on storage.objects
for select to authenticated using (bucket_id='documents');
create policy documents_storage_insert on storage.objects
for insert to authenticated with check (
  bucket_id='documents' and (storage.foldername(name))[1]=auth.uid()::text
);
create policy documents_storage_update on storage.objects
for update to authenticated
using (bucket_id='documents' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='documents' and (storage.foldername(name))[1]=auth.uid()::text);
create policy documents_storage_delete on storage.objects
for delete to authenticated using (
  bucket_id='documents' and (storage.foldername(name))[1]=auth.uid()::text
);

-- ============================================================
-- FIM
-- ============================================================

-- ============================================================
-- 12. NOTIFICAÇÕES SINCRONIZADAS
-- ============================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  kind text not null default 'info',
  document_id uuid references public.documents(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists notifications_user_created_idx
  on public.notifications(user_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists notifications_select_own on public.notifications;
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_select_own on public.notifications
for select to authenticated using (user_id = auth.uid());
create policy notifications_update_own on public.notifications
for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Gera notificações no servidor, para todos os usuários, sem depender
-- do navegador de quem publicou.
create or replace function public.notify_new_document()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications(user_id,title,body,kind,document_id)
  select p.id,
         'Novo jornal publicado',
         coalesce(new.title,'Uma nova publicação foi adicionada.'),
         'document',
         new.id
  from public.profiles p
  where p.id <> new.owner_id;
  return new;
end;
$$;

drop trigger if exists trg_notify_new_document on public.documents;
create trigger trg_notify_new_document
after insert on public.documents
for each row execute function public.notify_new_document();

create or replace function public.notify_new_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications(user_id,title,body,kind,event_id)
  select p.id,
         case when new.type = 'aviso' then 'Novo aviso' else 'Nova enquete' end,
         coalesce(new.title,'Há uma nova publicação.'),
         'event',
         new.id
  from public.profiles p
  where p.id <> new.owner_id;
  return new;
end;
$$;

drop trigger if exists trg_notify_new_event on public.events;
create trigger trg_notify_new_event
after insert on public.events
for each row execute function public.notify_new_event();

-- ============================================================
-- 13. SENHA DE PUBLICAÇÃO REALMENTE UNIVERSAL
-- Remove políticas antigas com nomes usados por versões anteriores
-- e deixa a linha id='global' acessível a qualquer usuário autenticado.
-- A senha em si continua armazenada apenas como hash + salt.
-- ============================================================
drop policy if exists publication_settings_select_own on public.publication_settings;
drop policy if exists publication_settings_select_authenticated on public.publication_settings;
drop policy if exists publication_settings_insert_own on public.publication_settings;
drop policy if exists publication_settings_update_own on public.publication_settings;
drop policy if exists publication_settings_select on public.publication_settings;
drop policy if exists publication_settings_insert on public.publication_settings;
drop policy if exists publication_settings_update on public.publication_settings;

create policy publication_settings_select on public.publication_settings
for select to authenticated using (id = 'global');
create policy publication_settings_insert on public.publication_settings
for insert to authenticated with check (id = 'global' and updated_by = auth.uid());
create policy publication_settings_update on public.publication_settings
for update to authenticated using (id = 'global') with check (id = 'global' and updated_by = auth.uid());
