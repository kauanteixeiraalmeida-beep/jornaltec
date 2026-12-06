-- Readers autenticados (nivel 5) tambem precisam ver publicacoes abertas.
-- A policy TO anon nao se aplica a requisicoes autenticadas.

create policy jt_v64_authenticated_public_documents_read
on public.documents
for select
to authenticated
using (is_public is true);

create policy jt_v64_authenticated_public_document_files_read
on storage.objects
for select
to authenticated
using (
  bucket_id = 'documents'
  and exists (
    select 1
    from public.documents as d
    where d.storage_path = storage.objects.name
      and d.is_public is true
  )
);
