# JornalTec V64 — estado da implementação

## Conexão Supabase

- Projeto oficial: `jornal claude` (`qzvkycvtdfaodswcauzr`).
- URL e chave pública anon/publishable foram conferidas contra o projeto oficial.
- O HTML servido pelo Vite injeta a configuração via `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`; não há mais chave literal no código HTML.
- `.env.example` contém a configuração pública do projeto; copie para `.env.local` para desenvolvimento. O arquivo local é ignorado pelo Git.
- O cliente modular em `src/services/supabase/client.js` usa as mesmas variáveis.
- O fluxo legado de autenticação, sessão e sincronização continua usando Supabase JS v2 e o mesmo projeto.
- Dez RPCs chamadas pelo app foram verificadas e existem no schema público do projeto.
- O código tenta inscrever entrevistas em Realtime somente se a tabela existir; a tabela `interviews` não existe no schema atual, então essa inscrição opcional é ignorada.

## Base de código

- A V63 permanece preservada na branch de desenvolvimento; `main` não foi alterada.
- A V64 está isolada em `v64-foundation`.
- `@supabase/supabase-js` está instalado como dependência para os serviços modulares.
- O cliente modular lê variáveis `VITE_*`, persiste sessão e renova tokens.
- O app legado ainda usa o SDK Supabase carregado por CDN, mas a configuração vem agora das mesmas variáveis de ambiente.
- A migração dos módulos para os serviços modulares ainda não foi concluída.

## Banco e segurança

- Sete migrações foram aplicadas no projeto oficial. Consulte `docs/AUDITORIA-SUPABASE-JORNAL-CLAUDE-V64.md`.
- Nenhuma tabela, bucket ou registro existente foi apagado.
- A validação do nível 5 (Leitores), as permissões de funções privilegiadas e a leitura pública de documentos foram corrigidas.
- As 21 contas antigas que não tinham cargo receberam apenas o nível mínimo Leitor (5), conforme a regra já aplicada a novos cadastros; os 4 cargos existentes (Criador e Direção) foram preservados.
- As funções de lixeira, restauração e transição editorial agora tratam nível ausente como não autorizado.
- A tabela `event_options` recebeu a coluna `position`; a RPC `cast_event_vote` e as três telas que exibem enquetes usam a mesma ordenação. A migração foi aditiva e preservou os dados existentes. Na verificação anterior à migração havia 1 evento, 0 opções e 0 votos.
- As policies duplicadas identificadas foram consolidadas sem alterar os limites funcionais pretendidos.
- Permanecem tarefas de auditoria de RPCs autenticadas, desempenho RLS, índices de FKs e configuração de proteção contra senhas comprometidas.

## Validação pendente

- O GitHub Actions executou `npm install`, `npm run check:syntax` e `npm run build` com sucesso nos commits de validação anteriores. A validação deve ser repetida após cada nova alteração.
- Ainda não foi feito teste ponta a ponta pelo navegador com uma conta real.
- Antes da publicação, testar login, recuperação de sessão, cadastro, cargos, documentos, chat, enquetes e fluxo editorial.


## Complemento V65 — telas finais da Central Administrativa

- `Recursos beta` agora apresenta um painel de prontidão baseado no que está conectado de verdade; não oferece alternâncias fictícias sem armazenamento centralizado.
- `Encerrar ano letivo` agora gera um pacote JSON filtrado por ano com publicações, eventos, comentários, fila, versões, lixeira, auditoria, sugestões e autorizações. A exportação é exclusiva do Criador, pagina resultados e interrompe a operação se atingir o limite para não entregar um arquivo incompleto.
- A exportação é somente de preservação: não exclui, arquiva nem altera os registros originais. O encerramento institucional definitivo continua exigindo uma política de retenção e fluxo aprovados.
- Testes estáticos dedicados cobrem roteamento, proteção por cargo, filtro anual e ausência de operações destrutivas.


## V65 — moderação reversível de comentários

- Adicionadas colunas de estado de moderação sem remover conteúdo existente.
- A leitura autenticada agora exclui comentários ocultos dos leitores, mantendo a consulta administrativa autorizada.
- A RPC `jornatec_moderate_comment` valida a permissão editorial no servidor, permite ocultar/restaurar e grava a ação na auditoria administrativa.
- A Central Administrativa permite pesquisar, ocultar e restaurar comentários, com nota de moderação opcional.
- A migração é aditiva e não apaga comentários.


Validação adicional V65: as verificações de proteção da interface foram atualizadas para exigir a RPC de moderação reversível, os campos de estado reais e os controles de ocultação/restauração. A migração correspondente já foi aplicada e verificada no projeto Supabase conectado.



## Correção adicional V65 — integridade da exportação anual

- A paginação agora usa a data e o ID como ordenação determinística, evitando duplicação ou omissão quando vários registros compartilham o mesmo timestamp.
- O limite de 10.000 registros por tabela agora permite exportar exatamente 10.000; só interrompe se houver registros adicionais.
- Foram adicionados testes estáticos para a ordenação estável e para o limite exato.


## Biblioteca de mídia — transparência de contagem

- A consulta solicita a contagem exata de registros visíveis pela RLS, separando-a dos 500 metadados mais recentes carregados para a tela.
- A interface informa que busca e filtros operam apenas nessa amostra; os totais por tipo são identificados como métricas da amostra, evitando apresentá-los como totais globais.
- Exclusão e movimentação de arquivos continuam desabilitadas até existir vínculo inequívoco entre cada registro e seu bucket/caminho no Storage.
