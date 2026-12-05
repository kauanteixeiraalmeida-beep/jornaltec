# JornalTec V64.0 — Auditoria inicial da V63.0

**Status:** etapa 1 iniciada; este documento registra apenas evidências observadas nos arquivos recebidos. Não representa validação contra o projeto Supabase em produção.

## Base examinada

- Arquivo de partida: `index.html` da V63.0, preservado sem alterações funcionais nesta primeira etapa.
- Tamanho: 658.433 bytes; 4.365 linhas.
- Estrutura: HTML único com estilos e scripts acumulados em versões sucessivas.
- Supabase JS v2 carregado por CDN; inicialização via `createClient`.
- Os 8 blocos JavaScript inline foram verificados novamente com `node --check` e passaram.
- A documentação original da V63.0 declara que a exclusão contra o Supabase real não foi testada no ambiente de entrega.

## Integrações encontradas no código

### Tabelas diretamente referenciadas

`categories`, `chat_conversations`, `chat_members`, `chat_messages`, `comments`, `documents`, `event_options`, `event_votes`, `events`, `interviews`, `jornatec_editorial_queue`, `jornatec_user_roles`, `profiles`.

### RPCs diretamente referenciadas

`cast_event_vote`, `jornatec_assign_user_role`, `jornatec_chat_directory`, `jornatec_delete_event`, `jornatec_is_creator`, `jornatec_list_user_roles`, `jornatec_move_editorial_to_trash`, `jornatec_restore_editorial_from_trash`, `jornatec_save_editorial_version`, `jornatec_transition_editorial_item`.

### Storage

O código utiliza os buckets `documents` e um bucket de chat definido por constante. A existência, política e conteúdo dos buckets precisam ser confirmados no projeto real.

## Persistência local que precisa migrar ou ser classificada

- Preferências pessoais (`jornal_prefs`) em `localStorage`.
- Favoritos/pins (`jornal_pins`) em `localStorage`.
- Marcadores de avisos/eventos vistos em `localStorage`.
- Rascunhos do Estúdio de Jornal (`jornatec:studio:drafts:v28`) em `localStorage`.
- Tarefas, edições e atividade da Central de Redação em `localStorage`.
- Arquivos binários da Central de Redação em IndexedDB.

Nem toda persistência local precisa desaparecer: preferências de interface e cache podem continuar locais. Conteúdo editorial, tarefas compartilhadas, edições e arquivos colaborativos devem ter persistência de nuvem e estratégia de sincronização.

## Área Administrativa — 28 itens de navegação

### Rotas com renderização específica observada

`dashboard`, `health`, `approval`, `workflow`, `schedule`, `versions`, `categories`, `published`, `trash`, `media`, `users`, `matrix`, `comments`, `events`, `audit`, `backup`.

### Rotas que atualmente caem no estado genérico de “Aguardando integração específica”

`highlights`, `teams`, `invites`, `suggestions`, `announcements`, `consent`, `sessions`, `audience`, `director`, `settings`, `beta`, `year`.

Observação: “renderização específica” não significa módulo completo. Algumas telas são somente leitura, usam tabelas estáticas ou dependem de funções/migrações não confirmadas no banco em produção.

## Módulos ausentes ou incompletos identificados

- Estúdio de Jornal: editor existe; rascunhos são locais. Não foi encontrado sincronismo de nuvem para os rascunhos.
- Central de Redação: interface e fluxos existem; tarefas/edições/atividade permanecem locais e os binários usam IndexedDB.
- Planilhas: não foi encontrado editor de planilhas funcional no arquivo V63.0. Referências a `xlsx` isoladas não equivalem a um módulo de planilhas.
- Estúdio de Mídia: não foi encontrado editor de vídeo/áudio com timeline e exportação; nenhuma integração FFmpeg foi encontrada.
- Administração: 12 das 28 rotas mostram explicitamente estado genérico sem integração específica.

## Histórico SQL recebido

A varredura recursiva dos dois ZIPs enviados encontrou **64 ocorrências de arquivos SQL**, correspondentes a **23 conteúdos distintos por SHA-256**. As cópias repetidas foram preservadas no manifesto de auditoria; uma cópia de cada conteúdo distinto está em `sql/historico/`.

Os SQLs cobrem gerações diferentes do produto. Os scripts finais antigos (V1–V4), migrações do chat (V22–V26), realtime (V27/V32), portal/cargos (V58/V59), área administrativa (V62.4/V62.5) e correções de eventos (V62.8/V62.9) não devem ser executados em lote sem análise de dependências e estado atual do banco.

## Riscos e decisões técnicas antes da migração

1. Não aplicar migrações históricas em sequência automática.
2. Não remover tabelas/colunas existentes; preferir migrações aditivas e idempotentes.
3. Confirmar o schema atual do Supabase, constraints, triggers, RLS, grants, funções e Storage antes de consolidar o SQL final.
4. Revisar a autorização da exclusão de eventos: comparar `jornatec_is_creator()` com os níveis cadastrados em `jornatec_user_roles`, especialmente o nível 0.
5. Centralizar regras de autorização no banco/RPCs; não confiar somente em esconder botões.
6. Definir estratégia de migração de dados locais para nuvem, com exportação/importação e prevenção de duplicatas.
7. Não declarar integração de produção validada sem credenciais de teste apropriadas e execução contra o projeto real. Nunca solicitar `service_role` no chat.

## Próxima etapa de implementação

- Construir inventário completo de colunas, chaves estrangeiras, índices, triggers, policies, funções e buckets a partir das migrações disponíveis.
- Mapear chamadas do frontend por módulo e separar serviços de dados, autenticação, autorização e persistência.
- Criar schema-alvo V64 por migrações aditivas, sem executar ainda no projeto de produção.
- Migrar primeiro a arquitetura de forma compatível, mantendo a V63 acessível como fallback.

## Validação desta etapa de trabalho

- `node tests/check-inline-js.mjs`: aprovado, 8/8 scripts inline.
- Parser HTML do Python: leitura estrutural concluída sem erro.
- `npm install`: não concluiu dentro do tempo disponível neste ambiente.
- `npm run build`: não executado com sucesso porque o Vite ainda não foi instalado (`vite: not found`). Portanto, não há build Vite validado nesta etapa.
- Não houve conexão ao Supabase real; nenhuma operação ou migração foi aplicada ao banco.
