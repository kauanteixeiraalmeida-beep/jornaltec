# Diagnóstico de permissões do Supabase — JornalTec V64.0

Data da análise: 2026-12-05

## Escopo

Documento baseado nos resultados fornecidos pelo proprietário do projeto no SQL Editor do Supabase:
- inventário de tabelas e status de RLS;
- inventário de funções públicas;
- políticas RLS de `public`;
- definições das funções centrais de autorização e fluxo editorial.

Esta análise é somente leitura. Nenhuma tabela, função, política ou dado do Supabase foi alterado.

## Estrutura confirmada

As tabelas abaixo existem e têm RLS habilitado:
- `profiles`
- `jornatec_user_roles`
- `jornatec_creator_account`
- `jornatec_editorial_queue`
- `jornatec_editorial_trash`
- `jornatec_editorial_versions`
- `jornatec_admin_audit`

O resultado também indicou `rls_forced = false` para essas tabelas. Isso não desativa o RLS; significa que ele não está marcado como FORCE ROW LEVEL SECURITY.

## Modelo de identidade e cargos observado

- `jornatec_is_creator()` considera Criador quem possui registro em `jornatec_creator_account` com `user_id = auth.uid()`.
- `jornatec_current_access_level()` retorna nível 0 para o Criador; para os demais usuários, lê `jornatec_user_roles.level`.
- `jornatec_assign_user_role(uuid, smallint, text)` só pode ser executada pelo Criador, aceita níveis de 1 a 5, impede atribuir nível 0 a outra conta e impede alterar a conta registrada como Criador.
- A função registra mudanças em `jornatec_role_audit`.

## Permissões efetivas encontradas

| Função | Regra observada |
|---|---|
| `jornatec_can_administer_editorial()` | níveis 0, 2 e 3 |
| `jornatec_can_review_editorial()` | níveis 0 e 3 |
| `jornatec_can_publish()` | Criador ou níveis 0, 2, 3 e 4 |
| `jornatec_can_delete_editorial_content()` | Criador ou nível 4 |
| `jornatec_save_editorial_version(uuid, jsonb)` | níveis 0/3 ou autor do item |
| `jornatec_move_editorial_to_trash(uuid)` | Criador; ou nível 4 apenas para item próprio |
| `jornatec_restore_editorial_from_trash(uuid)` | níveis 0 e 4; nível 4 pode restaurar qualquer item elegível, independentemente de quem o enviou à lixeira |

## Fluxo editorial observado antes da correção

- Enviar rascunho para revisão: Criador ou autor nível 4.
- Aprovar/rejeitar: Criador ou nível 3, somente quando o item está em revisão.
- Agendar/publicar: itens aprovados; a função de transição aceitava níveis 0, 3 e 4, embora `jornatec_can_publish()` também reconhecesse nível 2.
- Arquivar publicação: níveis 0 e 4.
- A transição de estado grava auditoria em `jornatec_admin_audit`.

## Decisões confirmadas pelo responsável do projeto

1. **Direção (nível 2) pode agendar e publicar:** SIM, desde que o item esteja aprovado.
2. **Publicador (nível 4) pode restaurar itens enviados à lixeira por outros usuários:** SIM. A regra atual já permite isso; não requer alteração na função de restauração.

## Correção preparada

Foi criada a migração `sql/migrations/2026-12-05-v64-allow-direction-publish.sql`. Ela substitui a função `jornatec_transition_editorial_item(uuid, text, text, timestamptz)` mantendo o fluxo, validações de agendamento e auditoria existentes, e acrescentando o nível 2 à autorização para agendar/publicar conteúdo aprovado.

A migração está apenas versionada no repositório. **Ainda não foi executada no Supabase.** Antes de aplicar, confirmar a assinatura atual da função no banco e manter backup.

## Decisão técnica para a V64.0

A aplicação deve tratar as funções/RPCs do banco como autoridade final para autorização. A interface pode ocultar ou desabilitar ações conforme o nível, mas isso é apenas UX; não substitui as verificações no Supabase.

Não executar migrações históricas em lote. Qualquer correção futura deve ser uma migração nova, pequena, revisada e compatível com o esquema vivo.

## Estado

- Diagnóstico coletado: tabelas/RLS, funções, políticas e definições das funções centrais.
- Decisões de negócio: confirmadas para níveis 2 e 4.
- Migração de publicação pela Direção: preparada, não aplicada.
- Alterações no banco: nenhuma.
- Build/teste da aplicação: ainda não executado nesta etapa.
- Branch de trabalho: `v64-foundation`.
