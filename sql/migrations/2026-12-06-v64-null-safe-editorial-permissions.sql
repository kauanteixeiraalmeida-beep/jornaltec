-- Corrige verificações de cargo ausente em operações editoriais.
-- Também aplica o nível Leitor às contas antigas sem cargo, seguindo a regra
-- já usada pelo trigger de novos usuários. Nenhum cargo privilegiado é alterado.
begin;

create or replace function public.jornatec_move_editorial_to_trash(p_item_id uuid)
returns public.jornatec_editorial_trash
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_item public.jornatec_editorial_queue;
  v_trash public.jornatec_editorial_trash;
  v_level integer;
begin
  if auth.uid() is null then raise exception 'Autenticação obrigatória.'; end if;
  v_level := coalesce(public.jornatec_current_access_level(), -1);

  select * into v_item
    from public.jornatec_editorial_queue
   where id = p_item_id
   for update;

  if not found then raise exception 'Item não encontrado.'; end if;
  if not (v_level in (0,4) and (v_level = 0 or v_item.submitted_by = auth.uid())) then
    raise exception 'Somente Criador ou autor Publicador pode enviar este item à lixeira.';
  end if;

  insert into public.jornatec_editorial_trash(original_queue_item_id,snapshot,deleted_by)
  values (v_item.id,to_jsonb(v_item),auth.uid())
  returning * into v_trash;

  update public.jornatec_editorial_queue
     set status='archived', archived_at=now(), updated_at=now()
   where id=p_item_id;

  insert into public.jornatec_admin_audit(actor_id,action,entity_type,entity_id,old_data)
  values(auth.uid(),'moved_to_trash','editorial_queue',p_item_id::text,to_jsonb(v_item));

  return v_trash;
end;
$function$;

create or replace function public.jornatec_restore_editorial_from_trash(p_trash_id uuid)
returns public.jornatec_editorial_trash
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_trash public.jornatec_editorial_trash;
  v_item jsonb;
begin
  if auth.uid() is null then raise exception 'Autenticação obrigatória.'; end if;
  if coalesce(public.jornatec_current_access_level(), -1) not in (0,4) then
    raise exception 'Sem permissão para restaurar itens.';
  end if;

  select * into v_trash
    from public.jornatec_editorial_trash
   where id=p_trash_id and restored_at is null and expires_at > now()
   for update;

  if not found then raise exception 'Item não está disponível para restauração.'; end if;

  v_item := v_trash.snapshot;

  update public.jornatec_editorial_queue
     set status = coalesce(v_item->>'status','draft'),
         archived_at = null,
         updated_at = now()
   where id = v_trash.original_queue_item_id;

  update public.jornatec_editorial_trash
     set restored_at=now(), restored_by=auth.uid()
   where id=p_trash_id
   returning * into v_trash;

  insert into public.jornatec_admin_audit(actor_id,action,entity_type,entity_id)
  values(auth.uid(),'restored_from_trash','editorial_queue',coalesce(v_trash.original_queue_item_id::text,''));

  return v_trash;
end;
$function$;

create or replace function public.jornatec_transition_editorial_item(
  p_item_id uuid,
  p_new_status text,
  p_note text default null,
  p_scheduled_at timestamptz default null
)
returns public.jornatec_editorial_queue
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_item public.jornatec_editorial_queue;
  v_level integer;
  v_old_status text;
begin
  if auth.uid() is null then
    raise exception 'Autenticação obrigatória.';
  end if;

  -- -1 representa uma conta sem cargo; nunca pode satisfazer uma lista permitida.
  v_level := coalesce(public.jornatec_current_access_level(), -1);

  select * into v_item
    from public.jornatec_editorial_queue
   where id = p_item_id
   for update;

  if not found then
    raise exception 'Item editorial não encontrado.';
  end if;

  v_old_status := v_item.status;

  if p_new_status = 'review' then
    if v_old_status <> 'draft'
       or not (v_level = 0 or (v_level = 4 and v_item.submitted_by = auth.uid())) then
      raise exception 'Somente o autor nível 4 ou o Criador pode enviar um rascunho para revisão.';
    end if;

  elsif p_new_status in ('approved','rejected') then
    if v_old_status <> 'review' or v_level not in (0,3) then
      raise exception 'Apenas Coordenação (nível 3) ou Criador pode aprovar/rejeitar itens em revisão.';
    end if;

  elsif p_new_status in ('scheduled','published') then
    if v_old_status <> 'approved' or v_level not in (0,2,3,4) then
      raise exception 'Somente item aprovado pode ser agendado/publicado por nível autorizado.';
    end if;

    if p_new_status = 'scheduled' and p_scheduled_at is null then
      raise exception 'Informe a data e hora para agendamento.';
    end if;

    if p_new_status = 'scheduled' and p_scheduled_at <= now() then
      raise exception 'O agendamento deve estar no futuro.';
    end if;

  elsif p_new_status = 'archived' then
    if v_old_status <> 'published' or v_level not in (0,4) then
      raise exception 'Somente Criador ou Publicador pode arquivar uma publicação.';
    end if;

  else
    raise exception 'Transição de status não permitida.';
  end if;

  update public.jornatec_editorial_queue
     set status = p_new_status,
         reviewed_by = case when p_new_status in ('approved','rejected') then auth.uid() else reviewed_by end,
         reviewed_at = case when p_new_status in ('approved','rejected') then now() else reviewed_at end,
         rejection_reason = case when p_new_status = 'rejected' then nullif(trim(p_note),'') else rejection_reason end,
         scheduled_at = case when p_new_status = 'scheduled' then p_scheduled_at else scheduled_at end,
         published_at = case when p_new_status = 'published' then now() else published_at end,
         archived_at = case when p_new_status = 'archived' then now() else archived_at end,
         last_transition_note = p_note,
         updated_at = now()
   where id = p_item_id
   returning * into v_item;

  insert into public.jornatec_admin_audit(
    actor_id, action, entity_type, entity_id, old_data, new_data, note
  )
  values (
    auth.uid(),
    'status_change',
    'editorial_queue',
    p_item_id::text,
    jsonb_build_object('status',v_old_status),
    jsonb_build_object('status',p_new_status,'scheduled_at',v_item.scheduled_at),
    p_note
  );

  return v_item;
end;
$function$;

-- Contas criadas antes do trigger recebem o mesmo nível mínimo de leitor
-- aplicado automaticamente a novos cadastros. Cargos já atribuídos são mantidos.
insert into public.jornatec_user_roles(user_id, level, role_name, assigned_by)
select u.id, 5, 'Leitores', null
from auth.users u
left join public.jornatec_user_roles r on r.user_id = u.id
left join public.jornatec_creator_account c on c.user_id = u.id
where r.user_id is null
  and c.user_id is null
on conflict (user_id) do nothing;

commit;
