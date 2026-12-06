-- JornalTec V64.0 — revisado no projeto oficial jornal claude.
-- Impede que anon leia metadados ou arquivos que nao estejam explicitamente publicos.
-- Mantem leitura interna autenticada e uploads atuais.

begin;

drop policy if exists jt_v59_1_public_documents_read on public.documents;
drop policy if exists jt_v64_public_documents_read on public.documents;
create policy jt_v64_public_documents_read
on public.documents
for select
to anon
using (is_public is true);

drop policy if exists jt_v59_5_public_document_files_read on storage.objects;
drop policy if exists jt_v64_public_document_files_read on storage.objects;
create policy jt_v64_public_document_files_read
on storage.objects
for select
to anon
using (
  bucket_id = 'documents'
  and exists (
    select 1
    from public.documents as d
    where d.storage_path = storage.objects.name
      and d.is_public is true
  )
);

commit;

-- As policies authenticated e os buckets docs/documento permanecem inalterados.
-- Nenhum registro ou arquivo foi apagado.
