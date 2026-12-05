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

Os nomes funcionais abaixo são inferidos da hierarquia/documentação do projeto e devem ser confirmados com a configuração real dos cargos: 0 Criador, 2 Direção, 3 Coordenação, 4 Publicador. Os níveis 1 e 5 também são aceitos pela função de atribuição, mas suas permissões não foram completamente determinadas nesta consulta.

## Permissões efetivas encontradas nas funções

| Função | Regra observada |
|---|---|
| `jornatec_can_administer_editorial()` | níveis 0, 2 e 3 |
| `jornatec_can_review_editorial()` | níveis 0 e 3 |
| `jornatec_can_publish()` | Criador ou níveis 0, 2, 3 e 4 |
| `jornatec_can_delete_editorial_content()` | Criador ou nível 4 |
| `jornatec_save_editorial_version(uuid, jsonb)` | níveis 0/3 ou autor do item |
| `jornatec_move_editorial_to_trash(uuid)` | Criador; ou nível 4 apenas para item próprio |
| `jornatec_restore_editorial_from_trash(uuid)` | níveis 0 e 4; o nível 4 não é limitado ao item originalmente enviado por ele |

## Fluxo editorial observado

- Enviar rascunho para revisão: Criador ou autor nível 4.
- Aprovar/rejeitar: Criador ou nível 3, somente quando o item está em revisão.
- Agendar/publicar: somente após aprovação, para níveis 0, 3 e 4.
- Arquivar publicação: níveis 0 e 4.
- A transição de estado grava auditoria em `jornatec_admin_audit`.

## Pontos que precisam de decisão antes de alterar o banco

1. **Direção (nível 2):** `jornatec_can_publish()` retorna verdadeiro para nível 2, mas `jornatec_transition_editorial_item()` não permite que nível 2 agende ou publique. É necessário decidir se isso é intencional ou se a regra do fluxo deve incluir nível 2.
2. **Restauração da lixeira:** a função permite que qualquer usuário nível 4 restaure qualquer registro elegível da lixeira. Confirmar se isso é desejado ou se deve ficar restrito ao autor do item.
3. **Níveis 1 e 5:** são atribuíveis, mas suas permissões completas não foram inferidas apenas pelas funções examinadas.
4. **Políticas RLS:** há políticas repetidas em algumas tabelas e políticas com papel `public`; revisar o efeito combinado antes de qualquer limpeza. Políticas permissivas podem ser combinadas por OR.
5. **Perfis:** as políticas observadas permitem que cada usuário leia, insira e atualize o próprio registro em `profiles`. Não foi observada política de leitura geral de perfis nessa listagem.

## Decisão técnica para a V64.0

A aplicação deve tratar as funções/RPCs do banco como autoridade final para autorização. A interface pode ocultar ou desabilitar ações conforme o nível, mas isso é apenas UX; não substitui as verificações no Supabase.

Não executar migrações históricas em lote. Qualquer correção futura deve ser uma migração nova, pequena, revisada e compatível com o esquema vivo.

## Estado

- Diagnóstico coletado: tabelas/RLS, funções, políticas e definições das funções centrais.
- Alterações no banco: nenhuma.
- Build/teste da aplicação: ainda não executado nesta etapa.
- Branch de trabalho: `v64-foundation`.
