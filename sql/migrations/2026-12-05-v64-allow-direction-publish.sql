-- JornalTec V64.0
-- Ajuste aprovado pelo responsável do projeto:
-- Direção (nível 2) pode agendar/publicar itens editoriais já aprovados.
-- A restauração da lixeira por nível 4 permanece permitida para itens de qualquer autor,
-- conforme a regra existente e a decisão explícita do responsável.
--
-- Pré-requisito: conferir que a assinatura existente é:
-- (uuid, text, text, timestamp with time zone)
-- Esta migração não altera tabelas, políticas RLS ou dados.
-- Aplicar somente após revisão e backup do projeto.

begin;

create or replace function public.jornatec_transition_editorial_item(
  p_item_id uuid,
  p_new_status text,
  p_note text default null::text,
  p_scheduled_at timestamp with time zone default null::timestamp with time zone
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

  v_level := public.jornatec_current_access_level();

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
    -- Direção (2), Coordenação (3), Publicador (4) e Criador (0)
    -- podem agendar/publicar somente conteúdo previamente aprovado.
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

commit;

-- Observação: jornatec_restore_editorial_from_trash(uuid) não é alterada.
-- A função atual já permite a Criador (0) e Publicador (4) restaurarem
-- qualquer item elegível ainda não restaurado e dentro do prazo de retenção.
