# Auditoria e correções — JornalTec V64.0

Data: 2026-12-05  
Projeto Supabase confirmado: `jornal claude`  
Project ref: `qzvkycvtdfaodswcauzr`  
Conta conectada: `app que deu certo`

## Escopo e preservação

- Auditoria realizada diretamente no projeto Supabase confirmado pelo usuário.
- Nenhuma tabela, linha de dados ou bucket foi apagado.
- A V63 original permanece preservada em `index.html`; a V64 está isolada na branch `v64-foundation`.
- A migração abaixo foi aplicada com sucesso no projeto confirmado e também versionada nesta branch.
- Nenhuma migração antiga preparada para outro projeto foi executada.

## Correções aplicadas

Arquivo: `sql/migrations/2026-12-05-v64-fix-reader-role-and-secure-definer-acl.sql`

1. Corrigido `jornatec_guard_user_level()`: agora aceita níveis de 0 a 5, alinhado ao CHECK da tabela e ao gatilho `jornatec_set_default_reader_role()`, que cria novos usuários como Leitores (nível 5).
2. Removido EXECUTE público/anônimo das funções internas de gatilho.
3. Removido EXECUTE de `anon` e `PUBLIC` das RPCs internas; concedido a `authenticated` nas funções usadas pelo cliente.
4. Restrita a função de publicação automática de itens agendados a `service_role`.
5. Restringida a leitura pública de metadados e arquivos no bucket `documents` a registros com `is_public IS TRUE`.
6. Adicionadas policies equivalentes para usuários autenticados, para que leitores nível 5 também consigam abrir publicações públicas quando estiverem logados.
7. Removidas policies RLS duplicadas em `categories` e `journal_events`; a exclusão de votos foi consolidada em uma policy que preserva a permissão do próprio usuário e do Criador/Publicador.
8. Confirmado que a policy de leitura pública também precisa cobrir o papel `authenticated`: foram adicionadas policies para leitores nível 5 abrirem publicações públicas e seus arquivos quando estiverem logados.

## Verificação pós-migração

Consultas somente de leitura confirmaram:
- A função de validação aceita nível 5.
- As funções internas de gatilho não podem ser executadas por `anon` nem por `authenticated` diretamente.
- As RPCs do aplicativo não são executáveis por `anon` e continuam concedidas a `authenticated`.
- A rotina de agendamento não é executável por usuários anônimos/autenticados e mantém concessão a `service_role`.
- A policy pública de documentos exige `is_public IS TRUE`; a policy de Storage exige o mesmo sinalizador no registro associado.
- Leitores autenticados também têm leitura somente para documentos e arquivos explicitamente públicos.
- A auditoria pós-correção confirma que as duplicações idênticas removidas não reaparecem; as permissões combinadas de exclusão de votos foram mantidas.
- A função editorial existente foi conferida: Direção (2), Coordenação (3), Publicador (4) e Criador (0) podem agendar/publicar somente itens aprovados; restauração permanece limitada a Criador/Publicador.

## Achados ainda pendentes

- O Supabase Advisor ainda sinaliza 17 funções `SECURITY DEFINER` acessíveis a `authenticated`. Várias são RPCs intencionais com validação de identidade/cargo dentro do corpo; a revisão individual de autorização e de cada caminho de chamada precisa continuar. Não revogar em massa sem adaptar o cliente.
- Proteção de senha comprometida está desativada nas configurações de Auth; requer habilitação e avaliação do fluxo de cadastro/recuperação.
- Ainda existem 29 alertas de initplan/performance em policies RLS. Corrigir em lotes pequenos, preservando os mesmos predicados e validando cada módulo.
- O Advisor ainda mostra alertas para 17 funções `SECURITY DEFINER` executáveis por `authenticated`; os corpos inspecionados exigem sessão e validam identidade/cargo, mas a revisão funcional completa e os testes negativos ainda são necessários.
- Há 20 FKs sem índice de cobertura apontadas pelo Advisor; priorizar tabelas e consultas de maior uso.
- O bucket `jornatec-chat` tem limite de 20 MiB e MIME allowlist. Os buckets `docs`, `documento` e `documents` são privados; validar o código de upload/preview e as policies de Storage antes de consolidar.
- Não há Edge Functions implantadas no projeto.
- O SQL Editor salvo (a lista de consultas salvas) não é exposto pela listagem de migrations/notebooks; a quantidade de consultas salvas ainda não foi verificada.

## Estado do código V64

A branch ainda contém uma base de transição: o `index.html` legado tem cerca de 655 KB, 42 blocos de estilo, 51 chamadas Supabase `.from()`, 13 chamadas `.rpc()`, e ainda usa localStorage/IndexedDB para preferências e rascunhos. O `package.json` declara Vite e Supabase JS, mas o app legado ainda carrega Supabase JS por CDN. Não declarar a V64 pronta nem modularizada até completar a migração por módulos, corrigir fluxos, adicionar testes e executar build/testes em ambiente com dependências instaláveis.

## Próximas etapas

1. Continuar a revisão das 17 RPCs SECURITY DEFINER acessíveis a `authenticated`; os alertas do Advisor agora são sobre endpoints autenticados intencionais e precisam ser avaliados por função.
2. Revisar policies RLS de todas as tabelas e policies de Storage, incluindo as duplicadas.
3. Corrigir integração de autenticação/cadastro e validar cargos 0–5.
4. Migrar o legado gradualmente para módulos sem quebrar a V63.
5. Implementar testes automatizados para autenticação, publicação, agenda, chat, anexos, enquetes, permissões e recuperação editorial.
6. Executar `npm ci`, verificações e `npm run build`; registrar os resultados reais.
7. Só então preparar PR/release; não fazer merge automático para `main` nem mudanças adicionais destrutivas no banco.


## Atualização V64 — ordenação de enquetes (06/12/2026)

- Antes da migração, o projeto tinha 1 evento, 0 opções de enquete e 0 votos; portanto, não havia votos existentes cuja associação pudesse ser alterada.
- Aplicada a migração `v64_stable_poll_option_order`, que adiciona `event_options.position`, preenche posições de opções existentes e cria índice de apoio.
- A RPC `cast_event_vote` agora localiza e atualiza opções pela mesma ordenação `position, id` usada nas telas.
- O app grava a posição no momento de criar a enquete e ordena as opções nas visualizações pública, interna e administrativa.
- A coluna mantém default 0 para compatibilidade transitória com clientes antigos; a versão atual grava posições explícitas.


## Atualização V64 — cargos ausentes e permissões editoriais (06/12/2026)

- A auditoria encontrou 25 contas Auth e 25 perfis, mas apenas 4 linhas em `jornatec_user_roles`; 21 contas antigas não tinham cargo explícito. O trigger de nível Leitor já existia para novos cadastros, mas não fazia backfill retroativo.
- Aplicada a migração `v64_null_safe_editorial_permissions`: as 21 contas sem cargo receberam nível 5 (Leitores), sem modificar os quatro cargos existentes (1 Criador e 3 Direção).
- As funções `jornatec_move_editorial_to_trash`, `jornatec_restore_editorial_from_trash` e `jornatec_transition_editorial_item` agora convertem nível ausente em `-1` antes das verificações. Isso impede que comparações SQL com `NULL` sejam interpretadas como autorização.
- Verificação posterior: 25 usuários Auth, 25 perfis, 25 cargos, 21 Leitores e zero contas sem cargo/registro de Criador.
- Nenhuma conta foi promovida a cargo privilegiado; nenhum usuário, perfil, documento ou evento foi removido.
