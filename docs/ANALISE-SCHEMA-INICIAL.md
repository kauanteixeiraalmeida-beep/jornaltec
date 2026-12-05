# Leitura inicial do schema informado — V64

Data da análise: 2026-12-05

## Tabelas confirmadas pelo resultado enviado

O schema público contém estruturas para categorias, conversas/membros/mensagens de chat, comentários, documentos, eventos/opções/votos, fila editorial, lixeira, versões e auditoria administrativa.

## Divergências que exigem confirmação

O resultado enviado não mostrou as tabelas `profiles` nem `jornatec_user_roles`, apesar de arquivos históricos e a V63 referirem-se a ambas. O arquivo de migração V58.2 cria o cargo padrão nível 5 usando `jornatec_user_roles(user_id, level, role_name, assigned_by)`; a migração V62.4 também consulta essa tabela e funções relacionadas.

O resultado enviado termina na lista de colunas de `jornatec_editorial_versions`; portanto não é possível concluir se as colunas restantes foram omitidas ou se a tabela está incompleta.

## Decisão de implementação

Não criar nem alterar tabelas de perfil/cargo até confirmar existência, colunas, constraints, funções e políticas atuais. Não executar scripts históricos em lote. A próxima etapa é obter metadados somente de leitura do catálogo PostgreSQL.

## Consulta de diagnóstico solicitada

A consulta proposta em `docs/DIAGNOSTICO-SUPABASE-LEITURA.sql` lista tabelas/colunas de perfil e cargos, funções relacionadas a auth/permissões e políticas RLS dessas tabelas. Ela não modifica dados nem schema.
