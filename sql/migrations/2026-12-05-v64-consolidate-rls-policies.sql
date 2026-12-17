-- Consolida policies redundantes preservando a uniao das permissoes existentes.
-- Categorias: os utilizadores autenticados ja possuem policies equivalentes/mais amplas.
drop policy if exists "Usuário pode criar categorias" on public.categories;
drop policy if exists "Usuário pode excluir categorias" on public.categories;
drop policy if exists categories_select_own on public.categories;

-- DELETE de votos: combina a exclusao do proprio voto com a permissao editorial
-- (Criador/Publicador) numa unica policy, sem alterar quem pode excluir.
drop policy if exists jt_v61_7_delete_event_votes_level_0_4 on public.event_votes;
drop policy if exists event_votes_delete_own on public.event_votes;
create policy event_votes_delete_owner_or_editor
on public.event_votes
for delete
to authenticated
using (
  user_id = (select auth.uid())
  or public.jornatec_can_delete_editorial_content()
);
