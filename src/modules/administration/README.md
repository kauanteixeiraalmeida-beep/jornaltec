# Central Administrativa — V64

A camada `services/adminService.js` concentra as consultas e operações administrativas que já possuem contrato identificado no código legado.

## Operações disponíveis

- Consulta do próprio nível de acesso por `jornatec_current_access_level`, sem expor dados de outras contas.\n- Permissões editoriais efetivas consultadas pelas RPCs existentes `jornatec_can_administer_editorial`, `jornatec_can_review_editorial` e `jornatec_can_delete_editorial_content`; o frontend não calcula essas autorizações a partir do cargo.\n- Listagem administrativa de usuários por `jornatec_list_user_roles`.
- Alteração de nível por `jornatec_assign_user_role` (nível 0 permanece reservado).
- Controller de Pessoas e Acessos com verificação explícita do Criador antes de listar contas ou alterar cargos.
- Controller do fluxo editorial para fila, transições, versões e lixeira; as regras definitivas permanecem no Supabase.
- Consulta da fila em `jornatec_editorial_queue` e da lixeira em `jornatec_editorial_trash`.
- Transição editorial por `jornatec_transition_editorial_item`.
- Salvamento de snapshot de versão por `jornatec_save_editorial_version`.
- Envio à lixeira e restauração pelas RPCs `jornatec_move_editorial_to_trash` e `jornatec_restore_editorial_from_trash`.
- Contagens reais das tabelas usadas no painel.

## Segurança

- O cliente usa somente a chave pública configurada no ambiente.
- A camada não concede permissões e não substitui RLS ou validações das RPCs.
- Erros do Supabase são propagados ao chamador; a interface deve exibir falha sem simular sucesso.
- Dados pessoais de usuários devem continuar sendo obtidos somente pela RPC protegida existente.
- Não usar `published` como sinônimo de publicação no portal: a fila editorial é um fluxo interno distinto da tabela `documents`.

## Estado da integração

A migração é incremental: as telas ainda vivem no `index.html`, mas consultas e operações já delegadas usam o serviço modular por meio do bridge. Os caminhos legados permanecem como fallback. Não remover os manipuladores antigos antes de testes de regressão com uma conta real.

## Próximas etapas

1. **Concluído:** consulta do próprio cargo e testes de contrato do serviço e do controller de Pessoas e Acessos. O comando `npm run test:admin` está incluído no CI.
2. Painel Geral, Pessoas e Acessos, fila editorial, histórico de versões e lixeira (consulta, envio e restauração) usam a camada modular, mantendo fallback legado.
3. Validar transições, snapshots e restauração com uma conta real; depois migrar as próximas telas administrativas por etapas.

- Controller de publicações: listagem, atualização de metadados e controle de visibilidade, respeitando RLS do Supabase.
- Controller de eventos: leitura de avisos/enquetes no portal e na área autenticada, consulta dos votos do usuário, criação, registro de votos pela RPC `cast_event_vote` e exclusão pela RPC protegida `jornatec_delete_event`. As opções são gravadas com posição explícita; as políticas RLS continuam sendo a autorização final.
