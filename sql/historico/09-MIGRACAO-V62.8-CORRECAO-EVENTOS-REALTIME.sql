-- JornalTec V62.8 — exclusão transacional de eventos + suporte Realtime
-- Execute uma única vez no Supabase SQL Editor.
-- Não remove políticas existentes nem altera o esquema de eventos.

begin;

-- Exclui votos, opções e evento em uma única transação no servidor.
-- SECURITY DEFINER evita falhas por políticas RLS conflitantes nas tabelas filhas;
-- a autorização continua sendo validada explicitamente pela função de cargos.
create or replace function public.jornatec_delete_event(p_event_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'É necessário entrar na conta para excluir um evento.';
  end if;

  if not coalesce(public.jornatec_can_delete_editorial_content(), false) then
    raise exception 'Apenas Criador (nível 0) ou Publicador (nível 4) pode excluir eventos.';
  end if;

  -- Confere existência e bloqueia o registro durante a exclusão.
  perform 1 from public.events where id = p_event_id for update;
  if not found then
    raise exception 'Evento não encontrado. Atualize a lista e tente novamente.';
  end if;

  delete from public.event_votes where event_id = p_event_id;
  delete from public.event_options where event_id = p_event_id;
  delete from public.events where id = p_event_id;

  return true;
end;
$$;

revoke all on function public.jornatec_delete_event(uuid) from public;
grant execute on function public.jornatec_delete_event(uuid) to authenticated;

-- Realtime para as três tabelas que compõem eventos e enquetes.
do $$
declare t text;
begin
  foreach t in array array['events','event_options','event_votes'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
exception when undefined_object then
  raise notice 'Publicação supabase_realtime não encontrada; habilite Realtime no painel do Supabase.';
end;
$$;

commit;

-- Verificação:
-- select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
-- where n.nspname='public' and proname='jornatec_delete_event';
