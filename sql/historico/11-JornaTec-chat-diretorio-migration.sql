-- JornaTec — correção aditiva do diretório do chat
-- Corrige a lista de pessoas para conversas privadas/grupos e permite exibir
-- o nome do remetente sem abrir SELECT público na tabela profiles.
-- Não apaga nem altera mensagens, conversas, membros ou perfis existentes.

create or replace function public.jornatec_chat_directory()
returns table (
  id uuid,
  username text,
  display_name text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id, p.username, p.display_name
  from public.profiles as p
  where (select auth.uid()) is not null
  order by
    coalesce(nullif(p.display_name, ''), nullif(p.username, ''), p.id::text);
$function$;

revoke all on function public.jornatec_chat_directory() from public, anon;
grant execute on function public.jornatec_chat_directory() to authenticated;
