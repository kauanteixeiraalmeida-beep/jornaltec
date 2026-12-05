-- JornalTec V64.0
-- Restringe leitura anonima de documentos e arquivos ao conteudo marcado como publico.
-- Revisado com base nas politicas informadas pelo usuario em 2026-12-05.
-- IMPORTANTE: revisar no ambiente de homologacao antes de aplicar em producao.

BEGIN;

-- A tabela documents possui a coluna is_public (confirmada no diagnostico).
DROP POLICY IF EXISTS jt_v59_1_public_documents_read ON public.documents;
CREATE POLICY jt_v64_public_documents_read
ON public.documents
FOR SELECT
TO anon
USING (is_public IS TRUE);

-- O bucket documents permanece privado. A politica de leitura anonima
-- permite somente objetos associados a registros explicitamente publicos.
DROP POLICY IF EXISTS jt_v59_5_public_document_files_read ON storage.objects;
CREATE POLICY jt_v64_public_document_files_read
ON storage.objects
FOR SELECT
TO anon
USING (
  bucket_id = 'documents'
  AND EXISTS (
    SELECT 1
    FROM public.documents AS d
    WHERE d.storage_path = storage.objects.name
      AND d.is_public IS TRUE
  )
);

COMMIT;

-- Nao altera as politicas authenticated, os arquivos do chat ou o bucket docs.
-- Nao altera INSERT/UPDATE/DELETE.
-- Testar anon e authenticated separadamente apos aplicar em homologacao.
