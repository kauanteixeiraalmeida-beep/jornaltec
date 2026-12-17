# Revisão de segurança — evidências históricas e verificações pendentes (V64.0)

Data: 2026-12-05  
Branch: `v64-foundation`

## Importante: o que esta revisão confirma

Esta revisão compara os SQLs históricos versionados com o inventário de funções/tabelas informado pelo responsável do projeto. Ela **não é uma leitura direta do estado atual do Supabase**. Os SQLs históricos mostram o que foi proposto em versões anteriores; não provam quais políticas ainda estão ativas.

Nenhuma política, tabela, função, bucket ou dado do Supabase foi alterado.

## Riscos encontrados nos SQLs históricos

### 1. Contadores de enquete atualizáveis diretamente

O arquivo histórico `jornatec-supabase-shared-data-patch.sql` cria uma política de UPDATE em `event_options` com `USING (true)` e `WITH CHECK (true)` para qualquer usuário autenticado. Isso permite alterar linhas de opções sem passar pela RPC `cast_event_vote`, inclusive potencialmente adulterar o contador `votes`.

A migração histórica `14-JornaTec-Supabase-SQL-FINAL.sql` também contém lógica de votação que atualiza o contador pela RPC. O desenho mais seguro é restringir a alteração dos contadores ao fluxo controlado pela RPC e impedir atualizações arbitrárias pelo cliente.

**Status:** risco histórico a confirmar nas políticas atuais. Não foi criada migração corretiva porque é necessário verificar as policies e grants ativos.

### 2. Entrada em conversas privadas do chat

O arquivo histórico `23-JornaTec-Chat-migracao-Supabase.sql` cria uma política de INSERT em `chat_members` que aceita `user_id = auth.uid()` ou o criador da conversa. A primeira condição pode permitir que qualquer usuário autenticado se adicione a uma conversa existente, mesmo sem convite.

O inventário atual confirma a existência de `chat_conversations`, `chat_members`, `chat_messages` e das funções `jornatec_is_chat_member` e `jornatec_chat_directory`, mas isso não revela sozinho as policies em vigor.

**Status:** risco histórico a confirmar. Não alterar sem conferir a política atual e a forma como convites/participantes são administrados.

### 3. Políticas permissivas acumuladas

No PostgreSQL, várias policies permissivas aplicáveis à mesma operação podem ampliar o acesso porque suas expressões são combinadas por OR. Portanto, adicionar uma policy restritiva não neutraliza necessariamente uma policy permissiva antiga.

**Decisão técnica:** qualquer correção deve revisar o conjunto completo de policies por tabela/operação, e não apenas adicionar mais uma policy.

### 4. Nível 5 versus visitantes públicos

Os históricos não são consistentes:
- A migração V58.2 introduz o nível 5 como leitor.
- A migração V59 remove atribuições de nível 5 e instala um trigger que limita níveis a 0–4, sob a premissa de que leitura pública não exige conta.
- A função `jornatec_assign_user_role(uuid, smallint, text)` observada no banco aceita níveis de 1 a 5.

Isso pode ser uma incompatibilidade entre versões históricas e o estado atual. Não remover usuários nem alterar o trigger sem decisão explícita e contagem/inspeção dos registros existentes.

**Status:** pendente de confirmação da regra atual do produto e do trigger ativo.

### 5. Acesso público a documentos

Os históricos V59 e V62.4 usam estratégias diferentes para leitura pública de `documents`. Um deles filtra por `is_public = true`; outro posterior transforma todos os documentos existentes em públicos e cria leitura anônima ampla. O V63 usa a tabela `documents` para publicações.

**Risco:** se rascunhos ou arquivos privados forem gravados nessa mesma tabela, uma policy anônima ampla pode expô-los.

**Status:** confirmar policy, grants de colunas, semântica atual de `is_public` e se o app grava rascunhos nessa tabela. Não executar o SQL histórico V62.4 em produção como correção automática.

## Próxima coleta — consulta somente leitura

Foi adicionado `docs/DIAGNOSTICO-SEGURANCA-AMPLIADO.sql`. Ele coleta:
1. RLS e FORCE RLS;
2. todas as policies de `public` e `storage`, com roles, comandos, USING e WITH CHECK;
3. grants de tabelas e funções para anon/authenticated;
4. triggers;
5. funções SECURITY DEFINER, configurações e permissões EXECUTE;
6. buckets e limites;
7. tabelas publicadas no Realtime;
8. chaves estrangeiras e ações ON DELETE/UPDATE.

A consulta não lista arquivos, mensagens, usuários ou conteúdo editorial. Ela é somente leitura.

## Regras para a V64

- Supabase/RLS/RPC é a autoridade final de autorização; esconder botões é apenas UX.
- Não usar `service_role` no navegador.
- Não executar em lote os SQLs históricos.
- Não apagar políticas em massa sem inventário e plano de substituição.
- Toda migração nova deve ser pequena, revisada, compatível com o esquema vivo e acompanhada de verificação pós-aplicação.
- A migração de publicação pela Direção continua preparada, mas **não aplicada**.
- O banco de produção permanece sem alterações feitas por esta etapa.

## Estado da implementação

A revisão de políticas depende da saída real do diagnóstico ampliado. Até essa confirmação, os riscos acima permanecem classificados como históricos/pendentes, não como vulnerabilidades comprovadas no banco atual.
