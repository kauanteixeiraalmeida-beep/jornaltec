# Arquitetura-alvo para a migração V64

A migração será incremental. A aplicação V63 permanece preservada até que cada módulo substituto tenha equivalência funcional e testes.

## Estrutura planejada

```text
src/
  app/                 inicialização, rotas, layout e estado global
  core/                configuração, erros, validação e utilitários
  services/
    supabase/          cliente, auth, realtime, storage
    permissions/       leitura e checagem de permissões
  modules/
    portal/            notícias, entrevistas, avisos, enquetes e arquivo
    newsroom/          pautas, calendário, tarefas e equipes
    newspaper-studio/  editor, layout, modelos, versões e PDF
    spreadsheets/      grades, fórmulas, gráficos e compartilhamento
    media-studio/      biblioteca, timeline, áudio/vídeo e exportação
    communication/     chat, notificações, comunicados e sugestões
    library/           pastas, arquivos e metadados
    administration/    28 páginas administrativas
    personalization/   temas e preferências
  styles/              tokens, temas e responsividade
```

## Regras de implementação

1. Serviços de dados não serão implementados diretamente dentro de componentes de interface.
2. Toda operação de escrita deverá tratar loading, sucesso, erro e conflito de sincronização.
3. Permissões críticas serão verificadas por RLS/RPC no banco; o frontend apenas reflete essas permissões.
4. `localStorage` será reservado a preferências/cache não crítico. Dados colaborativos serão persistidos no Supabase.
5. Uploads usarão Storage com caminhos, metadados, limites e políticas definidos por módulo.
6. Realtime atualizará módulos afetados, sem recarregar a aplicação inteira.
7. Migrações SQL serão aditivas, documentadas e acompanhadas de verificações pré/pós-execução.
8. Recursos que dependam de processamento de mídia ou publicação agendada terão serviços de servidor explícitos; não usarão chaves privilegiadas no navegador.

## Sequência de substituição

1. Configuração e camada Supabase compartilhada.
2. Autenticação, perfis, cargos e permissões.
3. Portal e conteúdo editorial.
4. Central de Redação e fila editorial.
5. Estúdio de Jornal e persistência/versionamento.
6. Comunicação e biblioteca.
7. Administração completa.
8. Planilhas e Estúdio de Mídia.
9. Migração dos dados locais, testes de regressão e remoção gradual do código legado.
