-- JornalTec V59 — Portal público, níveis de acesso e diretório do chat
-- Execute no Supabase SQL Editor com uma conta administrativa.
-- A migração mantém conteúdo público restrito a documents.is_public = true.

begin;

-- 1) Publicação: todos os documentos começam privados.
alter table public.documents
  add column if not exists is_public boolean not null default false;

-- 2) Visitantes não são usuários. Remova atribuições antigas de nível 5.
delete from public.jornatec_user_roles where level = 5;

-- Bloqueia futuras tentativas de atribuir o nível 5, inclusive via RPC.
create or replace function public.jornatec_guard_user_level()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.level is null or new.level < 0 or new.level > 4 then
    raise exception 'Nível inválido. Os níveis de usuário válidos são de 0 a 4; leitura pública não exige conta.';
  end if;
  return new;
end;
$function$;

drop trigger if exists jornatec_guard_user_level on public.jornatec_user_roles;
create trigger jornatec_guard_user_level
before insert or update of level on public.jornatec_user_roles
for each row execute function public.jornatec_guard_user_level();

-- 3) Funções de autorização usadas pelas políticas RLS.
create or replace function public.jornatec_has_internal_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.jornatec_user_roles r
    where r.user_id = (select auth.uid())
      and r.level between 0 and 4
  );
$function$;

create or replace function public.jornatec_can_publish()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(public.jornatec_is_creator(), false)
      or exists (
        select 1
        from public.jornatec_user_roles r
        where r.user_id = (select auth.uid())
          and r.level in (0, 2, 3, 4)
      );
$function$;

revoke all on function public.jornatec_has_internal_access() from public, anon;
revoke all on function public.jornatec_can_publish() from public, anon;
grant execute on function public.jornatec_has_internal_access() to authenticated;
grant execute on function public.jornatec_can_publish() to authenticated;

-- 4) Substitui as políticas de documents para impedir que políticas antigas
-- permissivas liberem rascunhos/edições privadas ao público ou escrita sem cargo.
do $block$
declare p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'documents'
  loop
    execute format('drop policy if exists %I on public.documents', p.policyname);
  end loop;
end;
$block$;

alter table public.documents enable row level security;

revoke all on public.documents from anon;
grant select (id, title, section, name, type, size, created_at, storage_path, is_public)
  on public.documents to anon;
grant select, insert, update, delete on public.documents to authenticated;

create policy jt_v59_public_documents_read
on public.documents for select to anon
using (is_public is true);

create policy jt_v59_internal_documents_read
on public.documents for select to authenticated
using (public.jornatec_has_internal_access());

create policy jt_v59_documents_insert
on public.documents for insert to authenticated
with check (public.jornatec_can_publish() and owner_id = (select auth.uid()));

create policy jt_v59_documents_update
on public.documents for update to authenticated
using (public.jornatec_can_publish())
with check (public.jornatec_can_publish());

create policy jt_v59_documents_delete
on public.documents for delete to authenticated
using (public.jornatec_can_publish());

-- 5) O bucket documents continua privado. O Storage só entrega arquivos
-- correspondentes a documentos públicos; uploads/alterações exigem nível autorizado.
-- Remove apenas políticas antigas do Storage cuja expressão menciona o bucket documents.
do $block$
declare p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and (
        coalesce(qual, '') ilike '%documents%'
        or coalesce(with_check, '') ilike '%documents%'
      )
  loop
    execute format('drop policy if exists %I on storage.objects', p.policyname);
  end loop;
end;
$block$;

create policy jt_v59_public_document_files_read
on storage.objects for select to anon
using (
  bucket_id = 'documents'
  and exists (
    select 1 from public.documents d
    where d.storage_path = storage.objects.name
      and d.is_public is true
  )
);

create policy jt_v59_internal_document_files_read
on storage.objects for select to authenticated
using (
  bucket_id = 'documents'
  and public.jornatec_has_internal_access()
  and exists (
    select 1 from public.documents d
    where d.storage_path = storage.objects.name
  )
);

create policy jt_v59_document_files_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'documents'
  and public.jornatec_can_publish()
  and split_part(name, '/', 1) = (select auth.uid())::text
);

create policy jt_v59_document_files_update
on storage.objects for update to authenticated
using (bucket_id = 'documents' and public.jornatec_can_publish())
with check (bucket_id = 'documents' and public.jornatec_can_publish());

create policy jt_v59_document_files_delete
on storage.objects for delete to authenticated
using (bucket_id = 'documents' and public.jornatec_can_publish());

-- 6) Diretório do chat: nomes e IDs somente para usuários autenticados.
create or replace function public.jornatec_chat_directory()
returns table (
  id uuid,
  username text,
  display_name text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id, p.username, p.display_name
  from public.profiles as p
  where (select auth.uid()) is not null
  order by coalesce(nullif(p.display_name, ''), nullif(p.username, ''), p.id::text);
$function$;

revoke all on function public.jornatec_chat_directory() from public, anon;
grant execute on function public.jornatec_chat_directory() to authenticated;

commit;

-- Após executar, confirme no Table Editor:
-- documents.is_public existe e tem default false.
-- RLS de documents está ativo.
-- O bucket 'documents' existe e permanece privado.
-- A conta Criador continua com nível 0; atribuições nível 5 foram removidas.
