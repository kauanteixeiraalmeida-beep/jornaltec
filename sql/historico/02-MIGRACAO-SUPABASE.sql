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
create policy jt_v59_1_public_documents_read
on public.documents for select to anon
using (true);

-- O bucket permanece privado. Visitantes só podem baixar arquivos
-- cujo caminho esteja vinculado a um registro da tabela documents.
drop policy if exists jt_v59_public_document_files_read on storage.objects;
create policy jt_v59_1_public_document_files_read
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
