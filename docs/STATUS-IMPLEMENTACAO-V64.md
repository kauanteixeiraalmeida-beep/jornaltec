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

- Cinco migrações foram aplicadas no projeto oficial. Consulte `docs/AUDITORIA-SUPABASE-JORNAL-CLAUDE-V64.md`.
- Nenhuma tabela, bucket ou registro existente foi apagado.
- A validação do nível 5 (Leitores), as permissões de funções privilegiadas e a leitura pública de documentos foram corrigidas.
- As policies duplicadas identificadas foram consolidadas sem alterar os limites funcionais pretendidos.
- Permanecem tarefas de auditoria de RPCs autenticadas, desempenho RLS, índices de FKs e configuração de proteção contra senhas comprometidas.

## Validação pendente

- Ainda é necessário executar `npm install`, `npm run check:syntax` e `npm run build` num ambiente com acesso ao registro npm.
- Ainda não foi feito teste ponta a ponta pelo navegador com uma conta real.
- Antes da publicação, testar login, recuperação de sessão, cadastro, cargos, documentos, chat, enquetes e fluxo editorial.
