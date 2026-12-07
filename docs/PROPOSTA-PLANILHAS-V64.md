# Proposta técnica — Planilhas do JornalTec V64

**Estado: proposta de schema, não aplicada ao Supabase.** Nenhuma tabela, política ou dado do projeto foi alterado por este documento.

## Objetivo

Criar um módulo de planilhas com salvamento real no Supabase, múltiplas abas, dados estruturados em JSONB e histórico de versões. A interface não deve depender de localStorage como armazenamento principal.

## Modelo proposto

- `jornatec_spreadsheets`: título, descrição, proprietário, estado (rascunho/publicada/arquivada), visibilidade e conteúdo da pasta de trabalho em JSONB.
- `jornatec_spreadsheet_versions`: snapshots imutáveis numerados por planilha, com autor e data.
- Limite inicial de 1 MiB por conteúdo/snapshot para evitar documentos excessivamente grandes no banco.
- Índices por proprietário/data e para planilhas públicas publicadas.
- O cliente atualiza `updated_at` e `published_at` quando apropriado; validação adicional do formato das células e fórmulas fica no serviço da aplicação.

## Permissões planejadas

- Leitura pública anônima somente para planilhas publicadas e explicitamente públicas.
- Usuário autenticado pode ler suas próprias planilhas e as públicas; equipe administrativa editorial (níveis 0, 2 e 3) pode consultar para governança.
- Criação por níveis autorizados a publicar (função existente `jornatec_can_publish()`), sempre com `owner_id = auth.uid()`.
- Edição pelo proprietário ou equipe administrativa editorial.
- Exclusão pela regra já usada no JornalTec (Criador e nível 4), via `jornatec_can_delete_editorial_content()`.
- Versões são somente leitura após a criação; não há política de UPDATE/DELETE direto para versões.

## Arquivo SQL

O arquivo `sql/proposals/jornatec-spreadsheets-v64-proposal.sql` contém o DDL e as políticas propostas. Ele usa funções de autorização já existentes no banco. Foi escrito como proposta revisável, não como migration aplicada.

## Atenção à Data API

Desde 30/10/2026, novas tabelas do schema público não são automaticamente expostas à Data API em todos os projetos. A proposta inclui GRANTs explícitos e RLS nas duas tabelas; antes de ativar o módulo, ainda é necessário confirmar a configuração de exposição da Data API no projeto e executar os advisors de segurança/performance. Consulte o [aviso de mudança do Supabase](https://supabase.com/changelog/breaking-change-no-default-data-api-exposure).

## O que ainda precisa ser implementado na aplicação

1. Editor de planilha com abas, células, fórmulas básicas, formatação e validação.
2. Serviço de leitura/criação/edição com tratamento de conflitos e salvamento explícito/automático.
3. Histórico com comparação e restauração por nova versão, sem sobrescrever snapshots antigos.
4. Pré-visualização de publicação e filtro público.
5. Testes RLS com usuários dos níveis 0–5, incluindo usuário anônimo.
6. Só depois da migração aplicada e validada, conectar a tela administrativa e a interface de criação.

## Por que não foi aplicado

A sessão atual permite inspecionar e preparar o código, mas não oferece o fluxo local do Supabase CLI para criar e reconciliar uma migration versionada. Aplicar DDL diretamente no projeto hospedado sem essa trilha deixaria o schema fora de sincronia com o repositório. Por segurança, a proposta fica isolada até existir uma migration gerada e revisada pelo fluxo adequado.
