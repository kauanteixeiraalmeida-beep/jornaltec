# Proposta de correção — restauração da lixeira editorial

**Estado: proposta revisável, não aplicada ao Supabase.**

## Achado

A função atual `public.jornatec_restore_editorial_from_trash(uuid)` aceita níveis 0 e 4, mas só verifica o nível. Diferentemente da função de envio à lixeira, não compara o autor do item com o usuário autenticado. Isso permite que um usuário nível 4 restaure itens de outros autores.

## Correção proposta

O SQL em `sql/proposals/jornatec-restore-trash-owner-guard-v64.sql`:

- Mantém acesso irrestrito do Criador (nível 0).
- Mantém nível 4, mas limita a restauração a itens cujo `submitted_by` seja o próprio usuário.
- Bloqueia a restauração se o item original já não existir.
- Mantém a checagem de expiração e uso único da entrada da lixeira.
- Mantém a auditoria e preserva a ACL existente por usar `CREATE OR REPLACE FUNCTION`.

## Segurança e implantação

A função é `SECURITY DEFINER`, portanto a checagem de proprietário deve estar dentro da função, não apenas na interface. A proposta exige revisão, teste com contas nível 0, nível 4 proprietário, nível 4 não proprietário e nível 5, além de execução dos Supabase Advisors.

Não foi aplicada ao banco hospedado porque a etapa atual mantém o Supabase e os dados existentes sem alterações. O arquivo é uma proposta para a próxima migration versionada.
