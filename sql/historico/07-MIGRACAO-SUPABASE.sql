-- JornalTec V59.1 — portal público automático
-- Execute no Supabase SQL Editor após fazer backup.
-- Todos os registros existentes em public.documents passam a representar
-- jornais já publicados e ficam disponíveis sem conta. Novos uploads também
-- serão públicos automaticamente.

begin;

alter table public.documents
  add column if not exists is_public boolean not null default true;

-- Migra também os jornais já existentes para o portal público.
update public.documents set is_public = true where is_public is distinct from true;
alter table public.documents alter column is_public set default true;

-- Leitura anônima limitada aos campos usados pelo portal público.
grant select (id, title, section, name, type, size, created_at, storage_path, is_public)
  on public.documents to anon;

-- A política pública da V59 é substituída para não filtrar por is_public:
-- todo documento registrado na área de publicação é um jornal publicado.
drop policy if exists jt_v59_public_documents_read on public.documents;
drop policy if exists jt_v59_1_public_documents_read on public.documents;
create policy jt_v59_1_public_documents_read
on public.documents for select to anon
using (true);

-- O bucket permanece privado. Visitantes só podem baixar arquivos
-- cujo caminho esteja vinculado a um registro da tabela documents.
-- A API de Storage consulta storage.objects para validar downloads.
-- A política RLS sozinha não basta: o papel anon também precisa do privilégio SQL SELECT.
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

commit;

-- IMPORTANTE: este modelo considera todo registro em public.documents como
-- publicação efetiva. Não use essa tabela para rascunhos ou arquivos privados.
-- Rascunhos devem ficar em tabela/bucket separado e protegido por autenticação.


-- JornalTec V59.2 — pré-visualização pública e eventos no portal
-- Faça backup antes de executar no Supabase SQL Editor.
-- Concede leitura anônima somente dos campos exibidos no portal público.

begin;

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
  using (exists (
    select 1 from public.events e
    where e.id = event_options.event_id
  ));

commit;

-- Observações:
-- 1. Visitantes podem ler eventos e opções, mas não votar anonimamente.
-- 2. Votação continua exigindo autenticação e a RPC cast_event_vote.
-- 3. Não conceda SELECT anônimo em event_votes, profiles ou outras tabelas internas.


-- Verificação opcional após a migração:
-- select has_table_privilege('anon', 'storage.objects', 'SELECT') as anon_can_read_storage_metadata;
-- Esperado: true. A RLS continua limitando quais objetos o visitante pode ler.


-- JornalTec V61.5 — exclusão editorial para Criador (nível 0) e Publicador (nível 4)
-- Execute no Supabase SQL Editor somente depois de conferir o projeto correto.
-- Esta migração NÃO concede exclusão a leitores, direção ou coordenação.

begin;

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
create policy jt_v61_5_delete_documents_level_0_4
  on public.documents for delete to authenticated
  using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_events_level_0_4 on public.events;
create policy jt_v61_5_delete_events_level_0_4
  on public.events for delete to authenticated
  using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_event_options_level_0_4 on public.event_options;
create policy jt_v61_5_delete_event_options_level_0_4
  on public.event_options for delete to authenticated
  using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_event_votes_level_0_4 on public.event_votes;
create policy jt_v61_5_delete_event_votes_level_0_4
  on public.event_votes for delete to authenticated
  using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_document_files_level_0_4 on storage.objects;
create policy jt_v61_5_delete_document_files_level_0_4
  on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.jornatec_can_delete_editorial_content());

commit;

-- Teste após a migração: entre com uma conta nível 0 ou 4 e exclua um item de teste.
-- Contas de outros níveis devem continuar recebendo bloqueio de permissão.


-- JornalTec V61.7 — correção das permissões de exclusão editorial
-- Execute no Supabase SQL Editor depois de fazer backup.
-- Apenas nível 0 (Criador) e nível 4 (Publicador) podem excluir.
begin;

create or replace function public.jornatec_can_delete_editorial_content()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(public.jornatec_is_creator(), false)
      or exists (
        select 1 from public.jornatec_user_roles r
        where r.user_id = auth.uid() and r.level = 4
      );
$$;

revoke all on function public.jornatec_can_delete_editorial_content() from public;
grant execute on function public.jornatec_can_delete_editorial_content() to authenticated;

grant delete on public.documents, public.events, public.event_options, public.event_votes to authenticated;
grant delete on storage.objects to authenticated;

drop policy if exists jt_v61_5_delete_documents_level_0_4 on public.documents;
drop policy if exists jt_v61_7_delete_documents_level_0_4 on public.documents;
create policy jt_v61_7_delete_documents_level_0_4 on public.documents
for delete to authenticated using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_events_level_0_4 on public.events;
drop policy if exists jt_v61_7_delete_events_level_0_4 on public.events;
create policy jt_v61_7_delete_events_level_0_4 on public.events
for delete to authenticated using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_event_options_level_0_4 on public.event_options;
drop policy if exists jt_v61_7_delete_event_options_level_0_4 on public.event_options;
create policy jt_v61_7_delete_event_options_level_0_4 on public.event_options
for delete to authenticated using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_event_votes_level_0_4 on public.event_votes;
drop policy if exists jt_v61_7_delete_event_votes_level_0_4 on public.event_votes;
create policy jt_v61_7_delete_event_votes_level_0_4 on public.event_votes
for delete to authenticated using (public.jornatec_can_delete_editorial_content());

drop policy if exists jt_v61_5_delete_document_files_level_0_4 on storage.objects;
drop policy if exists jt_v61_7_delete_document_files_level_0_4 on storage.objects;
create policy jt_v61_7_delete_document_files_level_0_4 on storage.objects
for delete to authenticated
using (bucket_id = 'documents' and public.jornatec_can_delete_editorial_content());

commit;
