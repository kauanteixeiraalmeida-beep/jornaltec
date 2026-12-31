-- PROPOSTA NÃO APLICADA — retenção e limpeza da lixeira editorial V65.
-- Remove fisicamente apenas snapshots não restaurados cujo prazo de 30 dias
-- terminou. Executa em lotes pequenos e registra cada remoção na auditoria.
-- Conferir schema, políticas e disponibilidade de pg_cron no projeto correto
-- antes de aplicar. Não altera a função de restauração nem permissões da tabela.

begin;

create or replace function public.jornatec_purge_expired_editorial_trash(
  p_batch_size integer default 500
)
returns integer
language plpgsql
security definer
set search_path = public, auth
as $function$
declare
  v_deleted integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'A limpeza da lixeira só pode ser executada pelo serviço.';
  end if;

  with expired as (
    select id
      from public.jornatec_editorial_trash
     where restored_at is null
       and expires_at <= now()
     order by expires_at, id
     limit greatest(1, least(coalesce(p_batch_size, 500), 500))
     for update skip locked
  ),
  removed as (
    delete from public.jornatec_editorial_trash t
     using expired e
     where t.id = e.id
     returning t.id, t.original_queue_item_id, t.deleted_by,
               t.deleted_at, t.expires_at
  )
  insert into public.jornatec_admin_audit(
    actor_id, action, entity_type, entity_id, old_data, note
  )
  select
    null,
    'expired_trash_purged',
    'editorial_trash',
    r.id::text,
    jsonb_build_object(
      'original_queue_item_id', r.original_queue_item_id,
      'deleted_by', r.deleted_by,
      'deleted_at', r.deleted_at,
      'expires_at', r.expires_at
    ),
    'Remoção automática após o prazo de retenção de 30 dias.'
  from removed r;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$function$;

revoke all on function public.jornatec_purge_expired_editorial_trash(integer) from public, anon, authenticated;
grant execute on function public.jornatec_purge_expired_editorial_trash(integer) to service_role;

-- Agendamento opcional: só agenda se pg_cron já estiver instalado e acessível.
-- Não instala extensões nem declara a rotina ativa se pg_cron estiver ausente.
do $schedule$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from information_schema.schemata where schema_name = 'cron') then
    perform cron.schedule(
      'jornatec-editorial-trash-retention',
      '17 3 * * *',
      'select public.jornatec_purge_expired_editorial_trash(500);'
    );
  else
    raise notice 'pg_cron ausente; agende a RPC por serviço confiável antes de considerar a limpeza automática ativa.';
  end if;
end;
$schedule$;

commit;

-- Verificação somente de leitura:
-- select routine_name from information_schema.routines
-- where routine_schema='public'
--   and routine_name='jornatec_purge_expired_editorial_trash';
-- select jobid, jobname, schedule, command from cron.job
-- where jobname='jornatec-editorial-trash-retention';
--
-- A rotina remove somente linhas vencidas e não restauradas da lixeira.
-- Não apaga publicações, documentos nem objetos do Storage.
