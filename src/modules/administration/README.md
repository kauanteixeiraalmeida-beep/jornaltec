# Central Administrativa — V64

A camada `services/adminService.js` concentra as consultas e operações administrativas que já possuem contrato identificado no código legado.

## Operações disponíveis

- Listagem de usuários por `jornatec_list_user_roles`.
- Alteração de nível por `jornatec_assign_user_role` (nível 0 permanece reservado).
- Controller de Pessoas e Acessos com verificação explícita do Criador antes de listar contas ou alterar cargos.
- Consulta da fila em `jornatec_editorial_queue`.
- Transição editorial por `jornatec_transition_editorial_item`.
- Contagens reais das tabelas usadas no painel.

## Segurança

- O cliente usa somente a chave pública configurada no ambiente.
- A camada não concede permissões e não substitui RLS ou validações das RPCs.
- Erros do Supabase são propagados ao chamador; a interface deve exibir falha sem simular sucesso.
- Dados pessoais de usuários devem continuar sendo obtidos somente pela RPC protegida existente.
- Não usar `published` como sinônimo de publicação no portal: a fila editorial é um fluxo interno distinto da tabela `documents`.

## Estado da integração

Esta camada foi adicionada de forma isolada e ainda **não substitui** os manipuladores inline do `index.html`. A troca deve acontecer página por página, após testes de contrato e regressão com uma conta real. Não remover o legado nesta etapa.

## Próximas etapas

1. **Concluído:** testes de contrato do serviço e do controller de Pessoas e Acessos. O comando `npm run test:admin` está incluído no CI.
2. Painel Geral, Pessoas e Acessos e fila editorial usam a camada modular, mantendo fallback legado.
3. Validar as transições editoriais com uma conta real e migrar as próximas telas administrativas por etapas.
