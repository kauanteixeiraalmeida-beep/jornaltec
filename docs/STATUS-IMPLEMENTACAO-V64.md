# JornalTec V64 — estado da implementação

## Base desta etapa

- A V63 original permanece preservada em `index.html` e nos arquivos históricos.
- A implementação nova está isolada na branch `v64-foundation`.
- Foi adicionada a dependência oficial `@supabase/supabase-js`.
- A configuração lê somente variáveis `VITE_*`; não contém credenciais reais.
- O cliente Supabase é inicializado sob demanda e falha com mensagem explícita quando a configuração não existe.
- Foram criadas funções de autenticação para consultar sessão, entrar com email/senha e sair.
- Erros e resultados assíncronos têm contratos básicos compartilhados.

## Ainda não concluído

- O schema real do Supabase não foi consultado nesta etapa.
- Não foram criadas nem executadas migrações SQL.
- Não foram definidas consultas de perfil/cargo porque é necessário confirmar a forma atual das tabelas e RPCs no banco.
- A interface V64 ainda não substitui a V63; os módulos serão migrados depois de estabelecer contratos e testes.
- Build e testes de integração ainda precisam ser executados em ambiente com dependências instaladas e configuração de teste.

## Configuração local

1. Copie `.env.example` para `.env.local`.
2. Informe `VITE_SUPABASE_URL` e a chave pública anon/publishable do projeto.
3. Nunca use a chave `service_role` no navegador.
4. Execute `npm install`, `npm run check:syntax` e `npm run build`.

## Próxima etapa

Confirmar a estrutura real de `profiles`, `jornatec_user_roles` e das RPCs de cargos, então implementar sessão/perfil/permissões com validação no banco (RLS/RPC), sem inventar colunas ou enfraquecer políticas existentes.
