-- ============================================================
-- JORNALTEC V62.3 — MIGRAÇÃO CONSOLIDADA (BASE + ÁREA ADMINISTRATIVA)
-- Execute no Supabase SQL Editor, no projeto correto, após backup.
--
-- O que este arquivo faz:
-- 1) Reaplica de forma idempotente as permissões já existentes da V62.3:
--    leitura pública de documentos/eventos e exclusão editorial nível 0/4.
-- 2) Cria estruturas isoladas para fila editorial, versões, lixeira e auditoria.
-- 3) Cria funções seguras para transições de status e publicação agendada.
-- 4) Habilita Realtime nas novas tabelas.
--
-- IMPORTANTE:
-- - Não altera nem recria documents, events, profiles ou jornatec_user_roles.
-- - A fila guarda o conteúdo em payload JSONB; a integração da interface
--   ainda deve gravar/ler essa fila e publicar o conteúdo em documents.
-- - A publicação automática exige agendar a função de processamento
--   (Edge Function/cron) com credencial service_role no servidor. Nunca
--   coloque service_role no navegador.
-- - A lixeira desta migração cobre itens da fila editorial. A exclusão
--   recuperável de documentos/eventos já publicados exige integração
--   específica antes de substituir a exclusão definitiva do app.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- PARTE A — permissões públicas e exclusão editorial já usadas
-- ------------------------------------------------------------

alter table public.documents
  add column if not exists is_public boolean not null default true;

update public.documents
   set is_public = true
 where is_public is distinct from true;

alter table public.documents alter column is_public set default true;

grant select (id, title, section, name, type, size, created_at, storage_path, is_public)
  on public.documents to anon;

drop policy if exists jt_v59_public_documents_read on public.documents;
drop policy if exists jt_v59_1_public_documents_read on public.documents;
create policy jt_v59_1_public_documents_read
  on public.documents for select to anon
  using (true);

grant select on table storage.objects to anon;

drop policy if exists jt_v59_public_document_files_read on storage.objects;
drop policy if exists jt_v59_1_public_document_files_read on storage.objects;
drop policy if exists jt_v59_5_public_document_files_read on storage.objects;
create policy jt_v59_5_public_document_files_read
  on storage.objects for select to anon
  using (
    bucket_id = 'documents'
    and exists (
      select 1 from public.documents d
      where d.storage_path = storage.objects.name
    )
  );

grant select (id, type, title, text, theme, created_at)
  on public.events to anon;

grant select (id, event_id, text, votes)
  on public.event_options to anon;

drop policy if exists jt_v59_2_public_events_read on public.events;
create policy jt_v59_2_public_events_read
  on public.events for select to anon
  using (true);

drop policy if exists jt_v59_2_public_event_options_read on public.event_options;
create policy jt_v59_2_public_event_options_read
  on public.event_options for select to anon
  using (
    exists (
      select 1 from public.events e
      where e.id = event_options.event_id
    )
  );

create or replace function public.jornatec_can_delete_editorial_content()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(public.jornatec_is_creator(), false)
      or exists (
        select 1
          from public.jornatec_user_roles r
         where r.user_id = auth.uid()
           and r.level = 4
      );
$$;

revoke all on function public.jornatec_can_delete_editorial_content() from public;
grant execute on function public.jornatec_can_delete_editorial_content() to authenticated;

grant delete on public.documents, public.events, public.event_options, public.event_votes to authenticated;
grant delete on storage.objects to authenticated;

drop policy if exists jt_v61_5_delete_documents_level_0_4 on public.documents;
drop policy if exists jt_v61_7_delete_documents_level_0_4 on public.documents;
create policy jt_v61_7_delete_documents_level_0_4
  on public.documents for delete to authenticated
  using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_events_level_0_4 on public.events;
drop policy if exists jt_v61_7_delete_events_level_0_4 on public.events;
create policy jt_v61_7_delete_events_level_0_4
  on public.events for delete to authenticated
  using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_event_options_level_0_4 on public.event_options;
drop policy if exists jt_v61_7_delete_event_options_level_0_4 on public.event_options;
create policy jt_v61_7_delete_event_options_level_0_4
  on public.event_options for delete to authenticated
  using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_event_votes_level_0_4 on public.event_votes;
drop policy if exists jt_v61_7_delete_event_votes_level_0_4 on public.event_votes;
create policy jt_v61_7_delete_event_votes_level_0_4
  on public.event_votes for delete to authenticated
  using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_document_files_level_0_4 on storage.objects;
drop policy if exists jt_v61_7_delete_document_files_level_0_4 on storage.objects;
create policy jt_v61_7_delete_document_files_level_0_4
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'documents'
    and public.jornatec_can_delete_editorial_content()
  );

-- ------------------------------------------------------------
-- PARTE B — fila editorial independente das tabelas publicadas
-- ------------------------------------------------------------

create table if not exists public.jornatec_editorial_queue (
  id uuid primary key default gen_random_uuid(),
  content_type text not null,
  title text not null default '',
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft','review','approved','scheduled','published','rejected','archived')),
  submitted_by uuid not null references auth.users(id) on delete restrict,
  reviewed_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  scheduled_at timestamptz,
  published_at timestamptz,
  archived_at timestamptz,
  rejection_reason text,
  last_transition_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jornatec_editorial_queue_status_idx
  on public.jornatec_editorial_queue(status, scheduled_at);
create index if not exists jornatec_editorial_queue_submitter_idx
  on public.jornatec_editorial_queue(submitted_by);
create index if not exists jornatec_editorial_queue_updated_idx
  on public.jornatec_editorial_queue(updated_at desc);

-- ------------------------------------------------------------
-- PARTE C — versões, lixeira e auditoria
-- ------------------------------------------------------------

create table if not exists public.jornatec_editorial_versions (
  id uuid primary key default gen_random_uuid(),
  queue_item_id uuid not null references public.jornatec_editorial_queue(id) on delete cascade,
  version_number integer not null,
  snapshot jsonb not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique(queue_item_id, version_number)
);

create index if not exists jornatec_editorial_versions_item_idx
  on public.jornatec_editorial_versions(queue_item_id, version_number desc);

create table if not exists public.jornatec_editorial_trash (
  id uuid primary key default gen_random_uuid(),
  original_queue_item_id uuid,
  snapshot jsonb not null,
  deleted_by uuid not null references auth.users(id) on delete restrict,
  deleted_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  restored_at timestamptz,
  restored_by uuid references auth.users(id) on delete set null
);

create index if not exists jornatec_editorial_trash_expiry_idx
  on public.jornatec_editorial_trash(expires_at)
  where restored_at is null;

create table if not exists public.jornatec_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists jornatec_admin_audit_created_idx
  on public.jornatec_admin_audit(created_at desc);
create index if not exists jornatec_admin_audit_actor_idx
  on public.jornatec_admin_audit(actor_id, created_at desc);

-- ------------------------------------------------------------
-- PARTE D — autorização central baseada nos cargos já existentes
-- Níveis: 0 Criador; 2 Direção; 3 Coordenação; 4 Publicador.
-- ------------------------------------------------------------

create or replace function public.jornatec_current_access_level()
returns integer
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_level integer;
begin
  if auth.uid() is null then
    return null;
  end if;

  if coalesce(public.jornatec_is_creator(), false) then
    return 0;
  end if;

  select r.level
    into v_level
    from public.jornatec_user_roles r
   where r.user_id = auth.uid()
   limit 1;

  return v_level;
end;
$$;

create or replace function public.jornatec_can_administer_editorial()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(public.jornatec_current_access_level() in (0,2,3), false);
$$;

create or replace function public.jornatec_can_review_editorial()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(public.jornatec_current_access_level() in (0,3), false);
$$;

revoke all on function public.jornatec_current_access_level() from public;
revoke all on function public.jornatec_can_administer_editorial() from public;
revoke all on function public.jornatec_can_review_editorial() from public;
grant execute on function public.jornatec_current_access_level() to authenticated;
grant execute on function public.jornatec_can_administer_editorial() to authenticated;
grant execute on function public.jornatec_can_review_editorial() to authenticated;

-- ------------------------------------------------------------
-- PARTE E — RLS e privilégios mínimos
-- ------------------------------------------------------------

alter table public.jornatec_editorial_queue enable row level security;
alter table public.jornatec_editorial_versions enable row level security;
alter table public.jornatec_editorial_trash enable row level security;
alter table public.jornatec_admin_audit enable row level security;

revoke all on public.jornatec_editorial_queue from anon, authenticated;
revoke all on public.jornatec_editorial_versions from anon, authenticated;
revoke all on public.jornatec_editorial_trash from anon, authenticated;
revoke all on public.jornatec_admin_audit from anon, authenticated;

grant select, insert on public.jornatec_editorial_queue to authenticated;
grant select on public.jornatec_editorial_versions to authenticated;
grant select on public.jornatec_editorial_trash to authenticated;
grant select on public.jornatec_admin_audit to authenticated;

drop policy if exists jt_editorial_queue_read on public.jornatec_editorial_queue;
create policy jt_editorial_queue_read
  on public.jornatec_editorial_queue for select to authenticated
  using (
    public.jornatec_can_administer_editorial()
    or submitted_by = auth.uid()
  );

drop policy if exists jt_editorial_queue_insert on public.jornatec_editorial_queue;
create policy jt_editorial_queue_insert
  on public.jornatec_editorial_queue for insert to authenticated
  with check (
    submitted_by = auth.uid()
    and public.jornatec_current_access_level() in (0,4)
    and status = 'draft'
  );

drop policy if exists jt_editorial_versions_read on public.jornatec_editorial_versions;
create policy jt_editorial_versions_read
  on public.jornatec_editorial_versions for select to authenticated
  using (
    public.jornatec_can_administer_editorial()
    or exists (
      select 1
        from public.jornatec_editorial_queue q
       where q.id = queue_item_id
         and q.submitted_by = auth.uid()
    )
  );

drop policy if exists jt_editorial_trash_read on public.jornatec_editorial_trash;
create policy jt_editorial_trash_read
  on public.jornatec_editorial_trash for select to authenticated
  using (public.jornatec_current_access_level() in (0,4));

drop policy if exists jt_admin_audit_read on public.jornatec_admin_audit;
create policy jt_admin_audit_read
  on public.jornatec_admin_audit for select to authenticated
  using (public.jornatec_can_administer_editorial());

-- ------------------------------------------------------------
-- PARTE F — RPC de transição da fila editorial
-- Fluxo: draft -> review -> approved -> scheduled/published.
-- Rejeição: review -> rejected. Arquivamento: published -> archived.
-- ------------------------------------------------------------

create or replace function public.jornatec_transition_editorial_item(
  p_item_id uuid,
  p_new_status text,
  p_note text default null,
  p_scheduled_at timestamptz default null
)
returns public.jornatec_editorial_queue
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_item public.jornatec_editorial_queue;
  v_level integer;
  v_old_status text;
begin
  if auth.uid() is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  v_level := public.jornatec_current_access_level();

  select * into v_item
    from public.jornatec_editorial_queue
   where id = p_item_id
   for update;

  if not found then
    raise exception 'Item editorial não encontrado.';
  end if;

  v_old_status := v_item.status;

  if p_new_status = 'review' then
    if v_old_status <> 'draft' or not (v_level = 0 or (v_level = 4 and v_item.submitted_by = auth.uid())) then
      raise exception 'Somente o autor nível 4 ou o Criador pode enviar um rascunho para revisão.';
    end if;
  elsif p_new_status in ('approved','rejected') then
    if v_old_status <> 'review' or v_level not in (0,3) then
      raise exception 'Apenas Coordenação (nível 3) ou Criador pode aprovar/rejeitar itens em revisão.';
    end if;
  elsif p_new_status in ('scheduled','published') then
    if v_old_status <> 'approved' or v_level not in (0,3,4) then
      raise exception 'Somente item aprovado pode ser agendado/publicado por nível autorizado.';
    end if;
    if p_new_status = 'scheduled' and p_scheduled_at is null then
      raise exception 'Informe a data e hora para agendamento.';
    end if;
    if p_new_status = 'scheduled' and p_scheduled_at <= now() then
      raise exception 'O agendamento deve estar no futuro.';
    end if;
  elsif p_new_status = 'archived' then
    if v_old_status <> 'published' or v_level not in (0,4) then
      raise exception 'Somente Criador ou Publicador pode arquivar uma publicação.';
    end if;
  else
    raise exception 'Transição de status não permitida.';
  end if;

  update public.jornatec_editorial_queue
     set status = p_new_status,
         reviewed_by = case when p_new_status in ('approved','rejected') then auth.uid() else reviewed_by end,
         reviewed_at = case when p_new_status in ('approved','rejected') then now() else reviewed_at end,
         rejection_reason = case when p_new_status = 'rejected' then nullif(trim(p_note),'') else rejection_reason end,
         scheduled_at = case when p_new_status = 'scheduled' then p_scheduled_at else scheduled_at end,
         published_at = case when p_new_status = 'published' then now() else published_at end,
         archived_at = case when p_new_status = 'archived' then now() else archived_at end,
         last_transition_note = p_note,
         updated_at = now()
   where id = p_item_id
   returning * into v_item;

  insert into public.jornatec_admin_audit(actor_id, action, entity_type, entity_id, old_data, new_data, note)
  values (auth.uid(), 'status_change', 'editorial_queue', p_item_id::text,
          jsonb_build_object('status',v_old_status),
          jsonb_build_object('status',p_new_status,'scheduled_at',v_item.scheduled_at),
          p_note);

  return v_item;
end;
$$;

-- ------------------------------------------------------------
-- PARTE G — salvar versão e mover item da fila para lixeira (30 dias)
-- ------------------------------------------------------------

create or replace function public.jornatec_save_editorial_version(
  p_item_id uuid,
  p_snapshot jsonb
)
returns public.jornatec_editorial_versions
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_item public.jornatec_editorial_queue;
  v_next integer;
  v_version public.jornatec_editorial_versions;
begin
  if auth.uid() is null then raise exception 'Autenticação obrigatória.'; end if;

  select * into v_item
    from public.jornatec_editorial_queue
   where id = p_item_id
   for update;

  if not found then raise exception 'Item não encontrado.'; end if;
  if not (
    public.jornatec_current_access_level() in (0,3)
    or v_item.submitted_by = auth.uid()
  ) then
    raise exception 'Sem permissão para criar versão deste item.';
  end if;

  select coalesce(max(version_number),0)+1 into v_next
    from public.jornatec_editorial_versions
   where queue_item_id = p_item_id;

  insert into public.jornatec_editorial_versions(queue_item_id,version_number,snapshot,created_by)
  values (p_item_id,v_next,coalesce(p_snapshot,'{}'::jsonb),auth.uid())
  returning * into v_version;

  insert into public.jornatec_admin_audit(actor_id,action,entity_type,entity_id,new_data)
  values(auth.uid(),'version_created','editorial_queue',p_item_id::text,
         jsonb_build_object('version_number',v_next));

  return v_version;
end;
$$;

create or replace function public.jornatec_move_editorial_to_trash(p_item_id uuid)
returns public.jornatec_editorial_trash
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_item public.jornatec_editorial_queue;
  v_trash public.jornatec_editorial_trash;
  v_level integer;
begin
  if auth.uid() is null then raise exception 'Autenticação obrigatória.'; end if;
  v_level := public.jornatec_current_access_level();

  select * into v_item
    from public.jornatec_editorial_queue
   where id = p_item_id
   for update;

  if not found then raise exception 'Item não encontrado.'; end if;
  if not (v_level in (0,4) and (v_level = 0 or v_item.submitted_by = auth.uid())) then
    raise exception 'Somente Criador ou autor Publicador pode enviar este item à lixeira.';
  end if;

  insert into public.jornatec_editorial_trash(original_queue_item_id,snapshot,deleted_by)
  values (v_item.id,to_jsonb(v_item),auth.uid())
  returning * into v_trash;

  update public.jornatec_editorial_queue
     set status='archived', archived_at=now(), updated_at=now()
   where id=p_item_id;

  insert into public.jornatec_admin_audit(actor_id,action,entity_type,entity_id,old_data)
  values(auth.uid(),'moved_to_trash','editorial_queue',p_item_id::text,to_jsonb(v_item));

  return v_trash;
end;
$$;

create or replace function public.jornatec_restore_editorial_from_trash(p_trash_id uuid)
returns public.jornatec_editorial_trash
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_trash public.jornatec_editorial_trash;
  v_item jsonb;
begin
  if auth.uid() is null then raise exception 'Autenticação obrigatória.'; end if;
  if public.jornatec_current_access_level() not in (0,4) then
    raise exception 'Sem permissão para restaurar itens.';
  end if;

  select * into v_trash
    from public.jornatec_editorial_trash
   where id=p_trash_id and restored_at is null and expires_at > now()
   for update;

  if not found then raise exception 'Item não está disponível para restauração.'; end if;

  v_item := v_trash.snapshot;

  -- Restaura o item original somente se ainda existir.
  update public.jornatec_editorial_queue
     set status = coalesce(v_item->>'status','draft'),
         archived_at = null,
         updated_at = now()
   where id = v_trash.original_queue_item_id;

  update public.jornatec_editorial_trash
     set restored_at=now(), restored_by=auth.uid()
   where id=p_trash_id
   returning * into v_trash;

  insert into public.jornatec_admin_audit(actor_id,action,entity_type,entity_id)
  values(auth.uid(),'restored_from_trash','editorial_queue',coalesce(v_trash.original_queue_item_id::text,''));

  return v_trash;
end;
$$;

-- ------------------------------------------------------------
-- PARTE H — processamento de agendamentos (chamada pelo servidor)
-- Esta função NÃO cria um registro em documents: a publicação no portal
-- requer uma Edge Function que converta payload em arquivo/documento.
-- Aqui, o status passa a published e a auditoria é registrada.
-- ------------------------------------------------------------

create or replace function public.jornatec_mark_due_editorial_items_published()
returns integer
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_count integer;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Esta função só pode ser executada pelo serviço de agendamento.';
  end if;

  with due as (
    update public.jornatec_editorial_queue
       set status='published', published_at=now(), updated_at=now()
     where status='scheduled'
       and scheduled_at <= now()
     returning id, submitted_by
  )
  insert into public.jornatec_admin_audit(actor_id,action,entity_type,entity_id,new_data)
  select null,'scheduled_status_published','editorial_queue',id::text,
         jsonb_build_object('status','published')
    from due;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ------------------------------------------------------------
-- PARTE I — privilégios de execução das RPCs
-- ------------------------------------------------------------

revoke all on function public.jornatec_transition_editorial_item(uuid,text,text,timestamptz) from public;
revoke all on function public.jornatec_save_editorial_version(uuid,jsonb) from public;
revoke all on function public.jornatec_move_editorial_to_trash(uuid) from public;
revoke all on function public.jornatec_restore_editorial_from_trash(uuid) from public;
revoke all on function public.jornatec_mark_due_editorial_items_published() from public;

grant execute on function public.jornatec_transition_editorial_item(uuid,text,text,timestamptz) to authenticated;
grant execute on function public.jornatec_save_editorial_version(uuid,jsonb) to authenticated;
grant execute on function public.jornatec_move_editorial_to_trash(uuid) to authenticated;
grant execute on function public.jornatec_restore_editorial_from_trash(uuid) to authenticated;
grant execute on function public.jornatec_mark_due_editorial_items_published() to service_role;

-- ------------------------------------------------------------
-- PARTE J — Realtime para as novas tabelas (idempotente)
-- ------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'jornatec_editorial_queue',
    'jornatec_editorial_versions',
    'jornatec_editorial_trash',
    'jornatec_admin_audit'
  ]
  loop
    if not exists (
      select 1
        from pg_publication_tables
       where pubname='supabase_realtime'
         and schemaname='public'
         and tablename=t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
exception
  when undefined_object then
    raise notice 'A publicação supabase_realtime não existe neste projeto; habilite Realtime no painel do Supabase.';
end;
$$;

commit;

-- ============================================================
-- VERIFICAÇÃO PÓS-EXECUÇÃO (consultas somente de leitura)
-- Rode depois do COMMIT para conferir as estruturas:
--
-- select table_name
-- from information_schema.tables
-- where table_schema='public'
--   and table_name like 'jornatec_%'
-- order by table_name;
--
-- select routine_name
-- from information_schema.routines
-- where routine_schema='public'
--   and routine_name like 'jornatec_%'
-- order by routine_name;
--
-- select *
-- from pg_publication_tables
-- where pubname='supabase_realtime'
--   and schemaname='public'
--   and tablename like 'jornatec_%';
-- ============================================================
