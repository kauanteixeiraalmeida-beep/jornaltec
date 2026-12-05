# JornalTec V64 — estado da implementação

## Base desta etapa

- A V63 original permanece preservada em `index.html` e nos arquivos históricos.
- A implementação nova está isolada na branch `v64-foundation`; a branch `main` não foi alterada.
- Foi adicionada a dependência oficial `@supabase/supabase-js`.
- A configuração lê somente variáveis `VITE_*`; não contém credenciais reais.
- O cliente Supabase é inicializado sob demanda e falha com mensagem explícita quando a configuração não existe.
- Foram criadas funções de autenticação para consultar sessão, entrar com email/senha e sair.
- Erros e resultados assíncronos têm contratos básicos compartilhados.

## Diagnóstico e regras de acesso

- O responsável forneceu inventário parcial do banco: tabelas, colunas, status RLS, funções e definições de funções centrais.
- As tabelas `profiles`, `jornatec_user_roles`, `jornatec_creator_account`, fila editorial, lixeira, versões e auditoria foram confirmadas com RLS habilitado.
- A migração `sql/migrations/2026-12-05-v64-allow-direction-publish.sql` foi preparada para permitir que nível 2 agende/publique conteúdo aprovado. **Ainda não foi executada no Supabase.**
- A restauração de itens elegíveis por nível 4 já é permitida pela função atual e não foi alterada.
- A revisão de segurança histórica identificou riscos a confirmar em policies de enquetes, chat e documentos públicos. Isso não significa que tais permissões estejam ativas no banco atual.
- Foi adicionado `docs/DIAGNOSTICO-SEGURANCA-AMPLIADO.sql`, consulta somente leitura para coletar policies, grants, triggers, funções SECURITY DEFINER, buckets, Realtime e chaves estrangeiras.

## Ainda não concluído

- A saída completa e atual das policies/grants/triggers do Supabase ainda precisa ser conferida.
- O conflito histórico sobre o nível 5 (leitor com conta versus visitante público sem conta) precisa ser resolvido antes de mexer no trigger de cargos.
- Não foram aplicadas migrações no banco nem alterados dados de produção.
- A interface V64 ainda não substitui a V63; os módulos serão migrados depois de estabelecer contratos e testes.
- Build e testes da nova aplicação ainda não foram executados nesta etapa.

## Configuração local

1. Copie `.env.example` para `.env.local`.
2. Informe `VITE_SUPABASE_URL` e a chave pública anon/publishable do projeto.
3. Nunca use a chave `service_role` no navegador.
4. Execute `npm install`, `npm run check:syntax` e `npm run build`.

## Próxima etapa

Executar o diagnóstico ampliado somente leitura e revisar a saída real do Supabase. Depois disso, consolidar os contratos de perfil/cargo, políticas e serviços antes de avançar para a migração dos módulos da V63.
