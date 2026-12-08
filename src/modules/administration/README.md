# Central Administrativa — V64

A camada `services/adminService.js` concentra as consultas e operações administrativas que já possuem contrato identificado no código legado.

## Operações disponíveis

- Listagem de usuários por `jornatec_list_user_roles`.
- Alteração de nível por `jornatec_assign_user_role` (nível 0 permanece reservado).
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

1. **Concluído nesta etapa:** testes de contrato com cliente Supabase simulado para contagens, fluxo, falhas de RLS, cargos, limites e transições editoriais. O comando `npm run test:admin` está incluído no CI.
2. Migrar primeiro o Painel Geral para este serviço e comparar os números com a tela legada.
3. Migrar Pessoas e Acessos, validando a restrição do Criador e o nível 0.
4. Migrar a fila editorial e testar todas as transições permitidas no banco.
