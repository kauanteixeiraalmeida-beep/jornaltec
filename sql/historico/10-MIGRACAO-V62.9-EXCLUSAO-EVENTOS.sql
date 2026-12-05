-- JornalTec V62.9 — correção definitiva da exclusão de avisos e enquetes
-- Execute uma vez no Supabase SQL Editor, no mesmo projeto usado pelo app.
-- Esta função não depende de jornatec_can_delete_editorial_content().
-- Autoriza Criador (função jornatec_is_creator) ou nível 4.

begin;

create or replace function public.jornatec_delete_event(p_event_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_is_creator boolean := false;
  v_level integer;
  v_found boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Você precisa entrar no JornalTec para excluir.' using errcode = '28000';
  end if;

  -- Identifica o Criador mesmo quando ele não possui linha comum de cargo.
  begin
    select coalesce(public.jornatec_is_creator(), false) into v_is_creator;
  exception when undefined_function then
    v_is_creator := false;
  end;

  if not v_is_creator then
    select r.level into v_level
      from public.jornatec_user_roles r
     where r.user_id = auth.uid()
     limit 1;
  end if;

  if not v_is_creator and coalesce(v_level, -1) <> 4 then
    raise exception 'Sem permissão. A exclusão de avisos e enquetes é exclusiva do Criador (nível 0) e Publicador (nível 4).' using errcode = '42501';
  end if;

  perform 1 from public.events where id = p_event_id for update;
  v_found := found;
  if not v_found then
    raise exception 'Este aviso ou enquete não existe mais. Atualize a lista.' using errcode = 'P0002';
  end if;

  -- Remoção em cascata manual dentro da mesma transação.
  -- Se qualquer etapa falhar, o PostgreSQL desfaz todas as etapas.
  delete from public.event_votes where event_id = p_event_id;
  delete from public.event_options where event_id = p_event_id;
  delete from public.events where id = p_event_id;

  return true;
end;
$$;

revoke all on function public.jornatec_delete_event(uuid) from public, anon;
grant execute on function public.jornatec_delete_event(uuid) to authenticated;

commit;

-- Verifique se a função foi criada:
-- select p.proname, pg_get_function_identity_arguments(p.oid)
-- from pg_proc p join pg_namespace n on n.oid=p.pronamespace
-- where n.nspname='public' and p.proname='jornatec_delete_event';
