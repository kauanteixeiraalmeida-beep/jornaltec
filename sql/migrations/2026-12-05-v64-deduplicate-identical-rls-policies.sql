-- Remove somente politicas RLS duplicadas com predicados identicos.
-- Mantem uma politica equivalente por operacao; nao amplia nem reduz acesso efetivo.

drop policy if exists "Usuário pode ver categorias" on public.categories;

drop policy if exists "Usuário pode excluir eventos" on public.journal_events;
drop policy if exists "Usuário pode criar eventos" on public.journal_events;
drop policy if exists "Usuário pode ver eventos" on public.journal_events;
