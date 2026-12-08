# Revisão integral do JornalTec — V64

**Branch:** `v64-foundation`  
**Escopo:** auditoria estática do aplicativo + inspeção somente leitura do schema, RLS e buckets do Supabase.  
**Data:** 2026-12-07  
**Segurança:** nenhuma alteração foi feita em `main`, GitHub Pages, dados dos usuários ou schema do Supabase nesta etapa.

## Resultado executivo

A área administrativa tem 28 páginas no menu. O roteador atual tem ramificações específicas para 16 das 28 páginas (algumas compartilham a mesma implementação, como fluxo, aprovação e agendamento). As outras 12 caem em uma tela genérica que informa que a função ainda não está conectada.

O projeto Supabase consultado tem 20 tabelas públicas e RLS habilitado nas tabelas listadas. Existem quatro buckets privados de Storage: `docs`, `documento`, `documents` e `jornatec-chat`. Isso é uma base real, mas ainda não corresponde a todos os módulos prometidos na interface.

## Inventário das 28 páginas administrativas

| Página | Situação encontrada | Próximo trabalho necessário |
|---|---|---|
| Visão geral | Parcial: dashboard e saúde consultam dados reais | Indicadores consolidados e links para alertas acionáveis |
| Saúde do sistema | Parcial: testa seis tabelas | Verificar Storage, Realtime, funções/RPC e estado de migrações |
| Fluxo editorial | Parcial: fila Supabase e transições | Ligar conteúdo real do editor à fila e validar cada transição |
| Fila de aprovação | Parcial: usa a fila editorial | Garantir permissões e publicação final consistente |
| Agendamento | Parcial: lista itens agendados | Implementar rotina server-side; botão de agendar não equivale a publicação automática |
| Edições e versões | Parcial: consulta snapshots | Comparação, restauração segura e associação clara ao documento original |
| Categorias | Parcial: leitura e busca | CRUD compatível com RLS; atualmente políticas limitam escrita ao proprietário |
| Conteúdo publicado | Parcial funcional: lista, busca, filtros, edição de metadados e alternância de visibilidade | Integrar operações com Storage e auditoria; exclusão não deve remover metadados sem tratar o arquivo |
| Destaques da home | Não integrado no roteador | Persistência centralizada dos destaques e ordenação |
| Lixeira e restauração | Parcial: consulta e ações da lixeira editorial | Cobrir documentos e Storage, retenção e restauração transacional |
| Mídia e limpeza | Parcial: lista documentos | Inventário real de objetos nos quatro buckets, referências órfãs e exclusão segura |
| Usuários e cargos | Parcial funcional: níveis 0–5, proteção da conta Criador | Convites, ativação, último acesso e gestão completa de ciclo de vida |
| Matriz de permissões | Parcial: matriz fixa na interface | Gerar matriz a partir das regras reais do banco/RPC e testar por nível |
| Equipe e turmas | Não integrado no roteador | Modelo de turmas/equipes e associação de membros |
| Convites e acessos | Não integrado no roteador | Fluxo de convite, aceite, expiração e revogação |
| Comentários | Parcial: consulta e busca | Moderação, resposta e denúncia com trilha de auditoria |
| Eventos e enquetes | Parcial funcional: lê eventos/opções/votos, cria pelo formulário existente e exclui via RPC | Edição, encerramento, estados de publicação e teste real do fluxo de votação |
| Sugestões de leitores | Não integrado no roteador | Formulário público e tabela própria, triagem e conversão em pauta |
| Comunicados | Não integrado no roteador | Destinatários, publicação, expiração e notificações |
| Autorizações de imagem | Não integrado no roteador | Registro de consentimento, responsável, validade e documento comprobatório |
| Auditoria de ações | Parcial: combina auditoria administrativa e histórico de cargos | Registrar também alterações de conteúdo, mídia, eventos e configurações |
| Sessões e acessos | Não integrado no roteador | Histórico e revogação segura de sessões |
| Audiência | Não integrado no roteador | Métricas de leitura/visita com privacidade e retenção definidas |
| Relatório da direção | Não integrado no roteador | Relatórios derivados de dados verificáveis |
| Backup e armazenamento | Parcial: exporta JSON de algumas tabelas | Backup completo e verificável do banco + inventário/backup dos objetos Storage |
| Configurações do site | Não integrado no roteador | Configuração persistente, versionada e protegida por cargo |
| Recursos beta | Não integrado no roteador | Flags centralizadas e controle de rollout |
| Encerrar ano letivo | Não integrado no roteador | Arquivamento reversível, checklist e preservação histórica |

## Estrutura encontrada no Supabase

Tabelas públicas consultadas:

- `categories`, `chat_conversations`, `chat_members`, `chat_messages`
- `comments`, `documents`
- `event_options`, `event_votes`, `events`
- `jornatec_admin_audit`, `jornatec_creator_account`, `jornatec_editorial_queue`, `jornatec_editorial_trash`, `jornatec_editorial_versions`, `jornatec_role_audit`, `jornatec_user_roles`
- `journal_events`, `notifications`, `profiles`, `publication_settings`

Não foram encontradas tabelas públicas dedicadas a entrevistas, planilhas, sugestões, comunicados, consentimentos, sessões, métricas de audiência ou configurações gerais do portal. A tabela `journal_events` também coexiste com `events`; o código atual do portal e da área administrativa consulta `events`, portanto a tabela antiga precisa ser investigada antes de qualquer remoção.

### Snapshot dos dados (consulta somente leitura em 07/12/2026)

- `documents`: 11 registros.
- `events`: 1 registro.
- `journal_events`: 0 registros.
- `event_options` e `event_votes`: 0 registros.
- `categories`: 0 registros.

Isso confirma que `events` é a tabela ativa com dados neste momento e que `journal_events` está vazia na consulta realizada. Ainda assim, a tabela legada deve permanecer até a revisão de dependências e do histórico de migrações. A ausência atual de categorias próprias também não significa que a interface não possa exibir seções derivadas dos documentos.

### Storage

Buckets existentes, todos privados:

- `docs`
- `documento`
- `documents`
- `jornatec-chat`

O administrador ainda não tem uma tela que liste objetos reais desses buckets. A área pública de vídeos deriva os itens dos registros da tabela `documents` com tipo de arquivo de vídeo; não existe uma tabela dedicada a entrevistas com participantes, perguntas, transcrição ou metadados editoriais. O rótulo da interface foi ajustado para “Vídeos e reportagens”, evitando classificar automaticamente todo vídeo como entrevista. Não implementar exclusão de arquivos com base apenas em registros da tabela `documents`: é necessário validar bucket, caminho, referências e políticas antes de apagar. A função atual `rm()` remove o objeto do bucket `documents` antes de excluir a linha em `documents`; se a exclusão da linha falhar depois, o registro pode continuar visível no banco, mas o arquivo já terá sido removido. Esse fluxo precisa de uma estratégia de exclusão/recuperação em duas etapas antes de ser ampliado.

### Regras RLS verificadas

- `categories`: leitura autenticada; inserir, atualizar e excluir somente registros cujo `owner_id = auth.uid()`. A tela administrativa não pode prometer edição global.
- `documents`: publicação e atualização protegidas por `jornatec_can_publish()`; exclusão por `jornatec_can_delete_editorial_content()`; leitura pública limitada a `is_public = true`.
- `events`: criação e atualização limitadas ao proprietário; exclusão por `jornatec_can_delete_editorial_content()`; leitura pública habilitada.
- `event_options`: criação limitada ao proprietário do evento; exclusão editorial protegida pela função de permissão.
- `event_votes`: inserção/atualização vinculadas ao próprio usuário; exclusão própria ou por permissão editorial.
- `jornatec_editorial_queue`: criação limitada a níveis 0 e 4, somente como rascunho e em nome do usuário autenticado; leitura para equipe editorial autorizada ou autor do item.
- `jornatec_user_roles`: leitura do próprio cargo ou pelo Criador.

## Pontos críticos que devem orientar a implementação

1. **Não inventar módulos no frontend sem modelo de dados e RLS.** Para entrevistas, planilhas, sugestões, comunicados, consentimentos, sessões e audiência, primeiro definir estrutura, propriedade, retenção e permissões.
2. **Não misturar `journal_events` e `events`.** O módulo ativo usa `events`, `event_options` e `event_votes`; a tabela legada deve permanecer até comprovar que não há dados ou dependências.
3. **Storage precisa de tratamento próprio.** Os quatro buckets são privados. A exclusão de um registro não garante que o objeto foi apagado, e apagar o objeto antes da linha do banco pode deixar metadados órfãos se a operação falhar.
4. **Categorias não têm CRUD global com as políticas atuais.** Qualquer interface deve respeitar a propriedade ou ser acompanhada por uma alteração de política/RPC cuidadosamente revisada.
5. **Agendamento precisa de execução no servidor.** Uma linha com status `scheduled` não publica sozinha no horário escolhido.
6. **Matriz de permissões deve refletir o banco.** A interface não pode ser a fonte de autorização; as funções e políticas Supabase continuam sendo a autoridade.
7. **Central de Redação e fila precisam compartilhar o mesmo conteúdo.** O editor não deve criar um rascunho isolado que depois precise ser copiado manualmente para a fila.

## Plano de execução integrado

### Fase 1 — consistência e segurança (primeiro)
- Mapear cada botão de salvar, publicar, excluir, restaurar e agendar até a tabela/RPC/Storage correspondente.
- Unificar o fluxo editorial entre editor, fila, versões, publicação e lixeira.
- Verificar os níveis 0–5 em cada operação, incluindo a regra do usuário para níveis 0 e 4 excluírem jornais, entrevistas/vídeos e eventos.
- Corrigir qualquer promessa visual de ação que ainda não tenha operação real.

### Fase 2 — módulos editoriais e comunidade
- Completar eventos/enquetes, comentários, entrevistas e mídia.
- Projetar entrevistas e planilhas com tabelas/RLS antes de conectar suas telas.
- Implementar sugestões e comunicados como fluxos persistentes e auditáveis.

### Fase 3 — administração e governança
- Completar pessoas, turmas, convites, consentimentos e sessões.
- Criar configurações persistentes, destaques, flags beta e encerramento anual reversível.
- Consolidar auditoria e relatórios sem dados fictícios.

### Fase 4 — portal e experiência
- Corrigir home, capas/miniaturas, destaques e eventos.
- Validar layout em desktop, notebook, tablet e celular.
- Melhorar acessibilidade, estados vazios, erros e carregamento.

### Fase 5 — validação e entrega
- Testes automatizados de permissões e transições.
- Testes de integração com Supabase e Storage.
- Teste real em navegador com contas de cada nível, quando houver sessão de teste autorizada.
- Manter `main` e GitHub Pages intactos até aprovação explícita.

## Limites desta auditoria

A revisão de código e banco foi feita sem publicar a aplicação e sem alterar dados ou políticas. Os workflows do GitHub validam sintaxe, guardas críticas e build; isso não substitui teste end-to-end no navegador nem validação visual em dispositivos reais.
## Atualização de implementação — 07/12/2026

- A fila editorial existente foi confirmada como armazenamento real no Supabase (jornatec_editorial_queue, com payload JSONB e políticas RLS).
- O formulário da fila agora oferece um fluxo estruturado para entrevistas: entrevistado, identificação/função, entrevistador, data e perguntas/respostas, além do texto de apresentação.
- O formulário valida entrevistado e perguntas/respostas antes de salvar. Os campos específicos só aparecem quando o tipo “Entrevista” é selecionado.
- Os dados estruturados são gravados no payload JSONB do próprio item editorial, preservando o modelo de permissões já existente: leitura pela equipe editorial autorizada e pelo autor do item. Não foi criada uma tabela nova nem alterada nenhuma política.
- A listagem da fila mostra os dados principais da entrevista e apresenta os tipos de conteúdo com rótulos em português.
- Limite importante: isso implementa a produção e revisão do rascunho de entrevista; ainda não cria uma entidade pública independente de entrevista nem publica automaticamente a entrevista no portal. A biblioteca pública continua sendo baseada em documents.
- Planilhas: não foi encontrada tabela spreadsheets no schema público. A criação de um módulo persistente exige desenho e migração próprios, permissões RLS e concessão explícita de acesso à Data API; não será simulada com localStorage nem misturada à fila editorial.
- Validação automatizada: o workflow do commit 93fb9bfc48310e29bbf4bc71c54a5446ddfa0c3b concluiu com sucesso. O commit subsequente adicionou a verificação dos rótulos de tipo em português e aguarda seu próprio workflow.
### Verificação adicional do fluxo editorial e agendamento — 07/12/2026

- A função jornatec_transition_editorial_item altera status e datas da fila e grava auditoria, mas não cria uma linha em documents. Portanto, concluir a etapa editorial não equivale a publicar no portal.
- A função jornatec_mark_due_editorial_items_published apenas altera status de itens cujo horário venceu e exige execução com service_role. A consulta ao catálogo não encontrou a tabela cron.job no projeto; não foi identificada rotina cron ativa para executá-la.
- A interface administrativa foi ajustada para usar “Concluir etapa”, “Concluído na fila” e “Registrar horário”, com aviso de que a fila é interna e não publica automaticamente no portal. O texto de agendamento também informa que a rotina de servidor ainda não está configurada.
- Não foi alterada nenhuma função, política ou dado no Supabase. A integração de publicação da fila com documents e a rotina de agendamento continuam pendentes de implementação e validação.
### Ajustes adicionais de agendamento — 07/12/2026

- O agendamento da fila agora valida o formato local AAAA-MM-DD HH:MM, rejeita datas inválidas/passadas e converte o horário local para ISO antes de chamar a função do banco.
- Se a transição falhar, o botão volta a ficar habilitado para permitir nova tentativa.
- Os cartões da fila exibem a data/hora registrada em scheduled_at.
- O painel geral usa “Horário registrado” e “Concluídos na fila” em vez de “Agendados” e “Publicados”, para não confundir estados internos com publicação pública.
- A rotina automática permanece não configurada. A documentação oficial do Supabase confirma que Cron depende de pg_cron e pode chamar funções do banco ou Edge Functions; a configuração requer infraestrutura/segredos do projeto e não foi ativada nesta etapa. Referência: https://supabase.com/docs/guides/cron.
### Comunicados estruturados na fila editorial — 07/12/2026

- O formulário editorial passou a oferecer campos próprios para comunicados: público-alvo, prioridade, validade e local/setor, além do texto principal.
- Os metadados são armazenados no payload JSONB da fila existente; a listagem apresenta esses detalhes e valida a presença do texto e a validade informada.
- O módulo cobre a preparação e revisão interna do comunicado. Não equivale ainda a um sistema de comunicados publicados/notificados aos destinatários: não existe entidade pública própria, envio de notificações nem expiração automática implementados nesta etapa.
- O armazenamento continua protegido pelas políticas RLS existentes da fila editorial; nenhuma tabela, policy ou dado do Supabase foi alterado.
- A rota administrativa “Comunicados” agora abre diretamente a fila editorial filtrada por content_type=announcement; o formulário nessa rota cria apenas comunicados, e a contagem/filtros por status consideram somente esse tipo. Continua sendo fluxo de rascunho/revisão, sem distribuição pública ou notificações automáticas.
### Revisão de segurança das funções administrativas — 07/12/2026

- A consulta aos Supabase Advisors encontrou 17 avisos de funções SECURITY DEFINER executáveis por authenticated. A verificação direta de privilégios mostrou que as funções SECURITY DEFINER examinadas não são executáveis por anon; as funções acessíveis a authenticated precisam manter verificações internas de auth.uid() e cargo, pois SECURITY DEFINER não é protegido por RLS.
- A função jornatec_list_user_roles() valida Criador antes de listar dados de contas e cargos. jornatec_is_chat_member() limita a consulta ao próprio user_id autenticado. jornatec_assign_user_role() também valida Criador e impede alterar a conta Criador.
- A função jornatec_chat_directory() disponibiliza username e display_name do diretório escolar a qualquer usuário autenticado. Isso parece atender à descoberta de contatos do chat, mas é uma decisão de privacidade que deve ser confirmada antes de restringir ou ampliar o diretório.
- Foi identificado um problema concreto em jornatec_restore_editorial_from_trash(): nível 4 pode restaurar qualquer item da lixeira, sem verificar se é o autor. A função de mover para a lixeira já limita nível 4 aos próprios itens. Foi preparada uma proposta de correção que mantém nível 0 e limita nível 4 ao item cujo submitted_by corresponde a auth.uid(). Não aplicada ao Supabase.
- Os Advisors também reportam proteção contra senhas vazadas desativada e múltiplas políticas permissivas de SELECT em documents, além de oportunidades de otimização de chamadas auth.uid() nas policies. São pontos pendentes; não foram alterados nesta etapa.
- Proposta de correção: docs/PROPOSTA-RESTAURACAO-LIXEIRA-V64.md e sql/proposals/jornatec-restore-trash-owner-guard-v64.sql.

## Atualização de implementação — 08/12/2026

- **Equipe e turmas:** a rota administrativa deixou de cair no placeholder genérico. A tela consulta a RPC protegida `jornatec_list_user_roles`, disponível somente ao Criador, e agrupa as contas pelos níveis 0 a 5 efetivamente retornados pelo Supabase. Há atualização manual e estados de erro.
- **Limite preservado:** o schema atual não contém entidade de turmas, séries ou salas vinculada aos perfis. A tela informa isso explicitamente; não cria atribuições fictícias nem tenta contornar a autorização da RPC com consultas diretas.
- **Validação:** teste estático dedicado verifica uso da RPC, restrição ao Criador, agrupamento pelos níveis reais, honestidade sobre a ausência de turmas e atualização da lista. CI da branch `v64-foundation` concluído com sucesso no run [48055580129](https://github.com/kauanteixeiraalmeida-beep/jornaltec/actions/runs/48055580129).

- **Relatório da direção:** a rota agora calcula contagens exatas no Supabase para documentos públicos, eventos e estados da fila editorial, além de listar publicações públicas recentes. A interface distingue status interno de publicação pública e declara que não existem métricas de visitantes/visualizações no schema atual. A rota “Audiência” foi renomeada na descrição para deixar claro que a coleta de visitas ainda não existe.
