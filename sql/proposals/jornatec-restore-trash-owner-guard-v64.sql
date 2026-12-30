-- PROPOSTA NÃO APLICADA — restringe restauração de itens da lixeira editorial.
-- Motivo: a função atual permite que qualquer usuário nível 4 restaure
-- qualquer item, mesmo quando o item original pertence a outro autor.
-- A correção preserva o Criador (nível 0) e restringe nível 4 ao próprio item.
-- IS DISTINCT FROM também bloqueia registros legados sem submitted_by (NULL).
-- CREATE OR REPLACE preserva os privilégios ACL já existentes da função.

-- A política histórica permite leitura de toda a lixeira por qualquer nível 4.
-- Substituímos apenas essa política: Criador vê tudo; Publicador vê somente
-- snapshots cujo submitted_by corresponde à própria sessão autenticada.
drop policy if exists jt_editorial_trash_read on public.jornatec_editorial_trash;
create policy jt_editorial_trash_read
  on public.jornatec_editorial_trash for select to authenticated
  using (
    public.jornatec_current_access_level() = 0
    or (
      public.jornatec_current_access_level() = 4
      and snapshot->>'submitted_by' = auth.uid()::text
    )
  );


create or replace function public.jornatec_restore_editorial_from_trash(p_trash_id uuid)
returns public.jornatec_editorial_trash
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_trash public.jornatec_editorial_trash;
  v_item public.jornatec_editorial_queue;
  v_level integer;
begin
  if auth.uid() is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  v_level := coalesce(public.jornatec_current_access_level(), -1);
  if v_level not in (0, 4) then
    raise exception 'Sem permissão para restaurar itens.';
  end if;

  select *
    into v_trash
    from public.jornatec_editorial_trash
   where id = p_trash_id
     and restored_at is null
     and expires_at > now()
   for update;

  if not found then
    raise exception 'Item não está disponível para restauração.';
  end if;

  select *
    into v_item
    from public.jornatec_editorial_queue
   where id = v_trash.original_queue_item_id
   for update;

  if not found then
    raise exception 'O item editorial original não existe mais.';
  end if;

  if v_level = 4 and v_item.submitted_by is distinct from auth.uid() then
    raise exception 'Publicadores só podem restaurar itens enviados por sua própria conta.';
  end if;

  update public.jornatec_editorial_queue
     set status = coalesce(v_trash.snapshot->>'status', 'draft'),
         archived_at = null,
         updated_at = now()
   where id = v_trash.original_queue_item_id;

  update public.jornatec_editorial_trash
     set restored_at = now(),
         restored_by = auth.uid()
   where id = p_trash_id
   returning * into v_trash;

  insert into public.jornatec_admin_audit(actor_id, action, entity_type, entity_id)
  values (
    auth.uid(),
    'restored_from_trash',
    'editorial_queue',
    coalesce(v_trash.original_queue_item_id::text, '')
  );

  return v_trash;
end;
$function$;
