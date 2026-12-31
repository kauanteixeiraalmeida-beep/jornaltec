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


## Configurações do Site — expansão V65 (24/12/2026)

- A área de Configurações do Site aparece somente quando a autorização do banco identifica o Criador (nível 0); a tela e o salvamento repetem a verificação. A policy da tabela existente também valida `jornatec_is_creator()`.
- Os campos atualmente persistidos e consumidos pelo portal são: título público, frase de apresentação, mensagem da página inicial, até seis destaques rápidos e tema.
- A tela passou a apresentar um catálogo por assunto: identidade e marca; página inicial e navegação; SEO e compartilhamento; comunidade e conteúdo; arquivos e armazenamento; segurança e operação.
- Cada grupo distingue o que já está persistido do que depende de migração e integração. Não foram adicionados controles sem efeito real.
- Foi criada a proposta `sql/proposals/2026-12-24-site-settings-expansion-proposal.sql`. Ela separa metadados públicos de controles operacionais privados e aplica RLS exclusiva do Criador na nova tabela privada.
- **A proposta SQL não foi aplicada.** O ambiente de execução não tem Supabase CLI disponível e a conexão do projeto não confirmou acesso ao esquema nesta sessão. Não executar manualmente antes de conferir o projeto correto, as colunas/policies existentes e testar a migração.
- A validação de CI foi configurada para executar também em pushes para `v65-admin-complete`; a nova execução ainda precisa ser observada.

## Lixeira editorial — endurecimento em revisão (31/12/2026)

- A tela limita a restauração ao Criador enquanto a proteção de autoria do servidor não estiver confirmada no banco conectado.
- A proposta `sql/proposals/jornatec-restore-trash-owner-guard-v64.sql` restringe a leitura do nível 4 aos próprios itens e valida autoria com `IS DISTINCT FROM`, bloqueando também registros sem autor.
- A proposta permanece **não aplicada**. A execução remota depende de conferir o schema e as policies reais do projeto Supabase; não presumir que o código no repositório já alterou o banco.
- A expiração após 30 dias impede restauração, mas não comprova remoção física automática. A limpeza definitiva continua pendente de política e rotina segura de retenção.
- Os testes de proteção foram alinhados à regra SQL e à policy de leitura. No commit `91289787d31c663b140959b0037227358ca6b6f7`, os workflows de push e pull request terminaram com sucesso.
- A branch de trabalho continua separada de `main`; esta validação não publica alterações no site.

## Retenção da lixeira — proposta V65 (31/12/2026)

- Criada a proposta `sql/proposals/jornatec-editorial-trash-retention-v65.sql` para remover em lotes pequenos apenas linhas da lixeira que não foram restauradas e cujo `expires_at` já venceu.
- Cada remoção gera uma linha de auditoria com o identificador do item original, autor da exclusão e datas de retenção.
- A RPC é restrita a `service_role`; usa bloqueio `SKIP LOCKED` e limita cada lote a 500 itens.
- O agendamento diário é opcional e só é criado se `pg_cron` já estiver instalado e acessível. Sem essa extensão, a rotina não fica automaticamente ativa.
- **A proposta não foi aplicada.** É necessário conferir o schema, a disponibilidade/permissão de `pg_cron` e testar a rotina no projeto Supabase correto antes de habilitar exclusão definitiva.


## Contas e cargos — integridade da listagem (31/12/2026)

- A listagem de contas percorre as páginas do Supabase Auth; a listagem de cargos também percorre lotes de até 1.000 registros, usando cursor ordenado por user_id para evitar deslocamentos instáveis.
- As duas consultas são executadas em paralelo e possuem limite de segurança de 100 mil registros; ao atingir o limite sem concluir, a função retorna erro explícito em vez de apresentar uma lista aparentemente completa.
- A interface identifica contas de nível 0 como **Conta Criador protegida** e não apresenta controles de alteração para elas. A proteção também permanece validada no servidor, tanto pelo cadastro de Criador quanto pelo nível existente.
- Os testes automatizados cobrem a paginação por cursor e a ausência do formulário de alteração para o Criador.
- A validação dos commits d7e2d86 e 7e4be07 terminou com sucesso nos workflows de push e pull request. A branch de desenvolvimento permanece separada de main; a função Edge ainda precisa ser implantada e testada no projeto Supabase correto antes de considerar a gestão de cargos disponível em produção.


## Auditoria de cargos — privilégios explícitos (31/12/2026)

- A proposta da tabela `jornatec_role_audit` agora concede explicitamente `INSERT` à role `service_role`, usada pela Edge Function, e concede `USAGE`/`SELECT` na sequência de identidade descoberta por `pg_get_serial_sequence`.
- A leitura continua limitada a usuários autenticados que passam por `jornatec_is_creator()`; `anon` e `authenticated` não recebem permissões de escrita.
- Foi adicionado teste automatizado para os privilégios de tabela e sequência. A proposta SQL continua **não aplicada** e deve ser revisada no projeto Supabase correto antes de execução.


## Validação da gestão de convites e acessos — 31/12/2026

- A cobertura da tela de convites verifica a autorização exclusiva do Criador, a ausência do nível 0 no formulário, a proteção visual da conta Criador e a separação entre a função de listagem e a função que envia convites.
- A tela de histórico de acessos explicita que \`last_sign_in_at\` é o último login conhecido, não uma lista de sessões ativas; encerramento remoto de sessões não é anunciado como disponível.
- Um teste inicialmente falhou por procurar a ação de envio dentro da função de listagem, embora o código implemente o envio em \`jtaSubmitInvite\`. O teste foi corrigido para verificar a função responsável, sem alterar o comportamento da aplicação.
- No commit \`ccf755c9124a91d5bda2208cbabecb8ddbbcb839\`, os workflows de push e pull request terminaram com sucesso. A validação incluiu a checagem do JavaScript embutido, os contratos administrativos e a geração do build.
- A Edge Function \`jornatec-admin-invites\` e a proposta de tabela de auditoria ainda precisam ser implantadas/aplicadas e verificadas no projeto Supabase correto. O sucesso do build não comprova implantação remota nem disponibilidade operacional dos convites.

## Destaques públicos — renderização segura (31/12/2026)

- Os destaques rápidos da página inicial agora são criados com elementos DOM e `textContent`, em vez de montar uma string HTML, mesmo com escape prévio.
- A atualização substitui os chips existentes com `replaceChildren`, evitando acumular elementos ao recarregar as configurações.
- O teste administrativo exige a criação segura dos elementos e impede o retorno de `innerHTML` nessa renderização.
- Alteração registrada nos commits `a5e98c7` e `8866a44`; aguarda validação dos workflows de push e pull request.

## Metadados e renderização pública — cobertura adicional (31/12/2026)

- Teste dedicado verifica atualização do título, frase pública, descrição SEO, Open Graph e Twitter Cards.
- O teste também exige uso de `textContent` para mensagem e destaques, substituição dos chips com `replaceChildren` e ausência de atribuições a `innerHTML` na rotina pública.
- Teste registrado no commit `c82f141`; execução dos workflows ainda precisa ser confirmada.


## Robustez das configurações públicas — cobertura adicional (31/12/2026)

- Testes verificam os valores padrão quando título ou frase pública estão ausentes/vazios.
- Destaques passam por validação de tipo, remoção de itens vazios e limite máximo de seis elementos.
- A remoção de mensagem ou destaques no banco deve remover também os elementos antigos do portal.
- Falhas ao carregar as configurações ficam isoladas na rotina pública e não devem interromper a inicialização do restante do site.
- A cobertura verifica o comportamento do código; não substitui teste visual no navegador nem confirma alterações no banco remoto.


## Painel administrativo: recuperação de falhas (31/12/2026)

- A rotina do painel agora captura falhas do serviço administrativo e das consultas ao Supabase.
- Em vez de deixar o indicador de carregamento permanentemente visível, apresenta mensagem de erro escapada e ação de nova tentativa.
- A proteção é local ao painel; não mascara falhas nem declara que consultas indisponíveis tiveram sucesso.
- Teste automatizado cobre o bloco de recuperação e o botão de nova tentativa.
