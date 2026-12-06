-- Mantém a ordem das opções de enquetes igual na interface e no registro dos votos.
-- A coluna tem default 0 para manter compatibilidade temporária com clientes antigos;
-- a aplicação atual sempre envia a posição explícita.
begin;

alter table public.event_options
  add column if not exists position integer;

with ordered_options as (
  select
    id,
    row_number() over (partition by event_id order by id) - 1 as new_position
  from public.event_options
  where position is null
)
update public.event_options as option_row
set position = ordered_options.new_position
from ordered_options
where option_row.id = ordered_options.id;

alter table public.event_options
  alter column position set default 0,
  alter column position set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.event_options'::regclass
      and conname = 'event_options_position_nonnegative'
  ) then
    alter table public.event_options
      add constraint event_options_position_nonnegative check (position >= 0);
  end if;
end
$$;

create index if not exists event_options_event_position_idx
  on public.event_options (event_id, position, id);

create or replace function public.cast_event_vote(p_event_id uuid, p_option_index integer)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user uuid := auth.uid();
  v_event_id uuid;
  v_type text;
  v_old integer;
  v_old_option_id uuid;
  v_new_option_id uuid;
begin
  if v_user is null then raise exception 'Usuário não autenticado'; end if;
  if p_option_index < 0 then raise exception 'Opção inválida'; end if;

  select id, type into v_event_id, v_type
  from public.events
  where id = p_event_id
  for update;

  if v_event_id is null then raise exception 'Evento não encontrado'; end if;
  if v_type <> 'opcoes' then raise exception 'Este evento não é uma enquete'; end if;

  select option_index into v_old
  from public.event_votes
  where event_id = p_event_id and user_id = v_user
  for update;

  select id into v_new_option_id
  from public.event_options
  where event_id = p_event_id
  order by position, id
  offset p_option_index limit 1;

  if v_new_option_id is null then raise exception 'Opção inválida'; end if;
  if v_old is not null and v_old = p_option_index then return; end if;

  if v_old is not null then
    select id into v_old_option_id
    from public.event_options
    where event_id = p_event_id
    order by position, id
    offset v_old limit 1;
    if v_old_option_id is not null then
      update public.event_options
      set votes = greatest(0, votes - 1)
      where id = v_old_option_id;
    end if;
  end if;

  update public.event_options
  set votes = votes + 1
  where id = v_new_option_id;

  insert into public.event_votes(event_id, user_id, option_index)
  values (p_event_id, v_user, p_option_index)
  on conflict (event_id, user_id)
  do update set option_index = excluded.option_index;
end;
$function$;

commit;
