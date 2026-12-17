-- V64: corrige o nível padrão de Leitores e restringe a execução de funções internas.
-- Seguro para dados existentes: não altera nem remove linhas ou tabelas.

create or replace function public.jornatec_guard_user_level()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.level is null or new.level < 0 or new.level > 5 then
    raise exception 'Nível inválido. Os níveis de usuário válidos são de 0 a 5.';
  end if;
  return new;
end;
$function$;

-- Funções chamadas exclusivamente por gatilhos: não são endpoints RPC.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.jornatec_guard_user_level() from public, anon, authenticated;
revoke execute on function public.jornatec_keep_chat_messages_immutable() from public, anon, authenticated;
revoke execute on function public.jornatec_preserve_published_record() from public, anon, authenticated;
revoke execute on function public.jornatec_prevent_chat_message_mutation() from public, anon, authenticated;
revoke execute on function public.jornatec_set_default_reader_role() from public, anon, authenticated;
revoke execute on function public.notify_new_document() from public, anon, authenticated;
revoke execute on function public.notify_new_event() from public, anon, authenticated;

-- Funções RPC e auxiliares: somente usuários autenticados podem executá-las.
revoke execute on function public.cast_event_vote(uuid, integer) from public, anon;
revoke execute on function public.jornatec_assign_user_role(uuid, smallint, text) from public, anon;
revoke execute on function public.jornatec_can_administer_editorial() from public, anon;
revoke execute on function public.jornatec_can_delete_editorial_content() from public, anon;
revoke execute on function public.jornatec_can_publish() from public, anon;
revoke execute on function public.jornatec_can_review_editorial() from public, anon;
revoke execute on function public.jornatec_chat_directory() from public, anon;
revoke execute on function public.jornatec_current_access_level() from public, anon;
revoke execute on function public.jornatec_delete_event(uuid) from public, anon;
revoke execute on function public.jornatec_has_internal_access() from public, anon;
revoke execute on function public.jornatec_is_chat_member(uuid, uuid) from public, anon;
revoke execute on function public.jornatec_is_creator() from public, anon;
revoke execute on function public.jornatec_list_user_roles() from public, anon;
revoke execute on function public.jornatec_move_editorial_to_trash(uuid) from public, anon;
revoke execute on function public.jornatec_restore_editorial_from_trash(uuid) from public, anon;
revoke execute on function public.jornatec_save_editorial_version(uuid, jsonb) from public, anon;
revoke execute on function public.jornatec_transition_editorial_item(uuid, text, text, timestamptz) from public, anon;

grant execute on function public.cast_event_vote(uuid, integer) to authenticated;
grant execute on function public.jornatec_assign_user_role(uuid, smallint, text) to authenticated;
grant execute on function public.jornatec_can_administer_editorial() to authenticated;
grant execute on function public.jornatec_can_delete_editorial_content() to authenticated;
grant execute on function public.jornatec_can_publish() to authenticated;
grant execute on function public.jornatec_can_review_editorial() to authenticated;
grant execute on function public.jornatec_chat_directory() to authenticated;
grant execute on function public.jornatec_current_access_level() to authenticated;
grant execute on function public.jornatec_delete_event(uuid) to authenticated;
grant execute on function public.jornatec_has_internal_access() to authenticated;
grant execute on function public.jornatec_is_chat_member(uuid, uuid) to authenticated;
grant execute on function public.jornatec_is_creator() to authenticated;
grant execute on function public.jornatec_list_user_roles() to authenticated;
grant execute on function public.jornatec_move_editorial_to_trash(uuid) to authenticated;
grant execute on function public.jornatec_restore_editorial_from_trash(uuid) to authenticated;
grant execute on function public.jornatec_save_editorial_version(uuid, jsonb) to authenticated;
grant execute on function public.jornatec_transition_editorial_item(uuid, text, text, timestamptz) to authenticated;

-- Agendamento é exclusivo do serviço; nunca do navegador ou usuário anônimo.
revoke execute on function public.jornatec_mark_due_editorial_items_published() from public, anon, authenticated;
grant execute on function public.jornatec_mark_due_editorial_items_published() to service_role;
