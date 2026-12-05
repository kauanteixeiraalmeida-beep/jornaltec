# Diagnóstico complementar — leitura pública de documentos

Data: 2026-12-05

## Evidências recebidas

- O bucket `documents` existe e está com `public = false`.
- A política `jt_v59_1_public_documents_read` da tabela `public.documents` usa `USING (true)` para `anon`.
- A política `jt_v59_5_public_document_files_read` em `storage.objects` permite leitura anônima de objetos associados a qualquer linha de `public.documents`, sem verificar `is_public`.
- A tabela `public.documents` possui a coluna `is_public`.

## Risco

A leitura anônima da tabela não distingue registros públicos e privados. A política de Storage também não verifica `is_public`; portanto, arquivos associados a registros privados podem ficar legíveis por visitantes, apesar de o bucket ser privado.

## Correção preparada

A migração `sql/migrations/2026-12-05-v64-public-documents-only.sql` substitui somente as duas políticas de leitura anônima:

- `public.documents`: `anon` só pode selecionar linhas com `is_public IS TRUE`.
- `storage.objects`: `anon` só pode selecionar objetos do bucket `documents` associados a linhas com `is_public IS TRUE`.

O bucket continua privado. As políticas autenticadas, chat, bucket `docs` e permissões de escrita/exclusão não são alteradas.

## Estado

- Migração criada na branch `v64-foundation`.
- **Não executada** no Supabase.
- Não houve alteração no banco nem na branch principal.
- Antes de produção: aplicar primeiro em homologação e testar acesso anônimo a um registro/arquivo público e a um registro/arquivo privado, além de confirmar leitura autenticada interna.
- A migração pressupõe que `storage_path` contém o nome exato do objeto no bucket `documents`, conforme a política atualmente instalada.

## Próxima revisão

Revisar as políticas de UPDATE/DELETE da tabela e do Storage, incluindo a autorização de alteração de objetos e a coerência entre `owner_id`, pasta do Storage e nível de acesso. Não ampliar permissões sem confirmar o comportamento esperado do aplicativo.
