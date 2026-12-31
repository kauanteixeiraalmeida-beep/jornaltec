-- Moderação reversível de comentários do JornalTec.
-- Ocultar preserva o conteúdo original; toda alteração fica registrada na auditoria.
alter table public.comments
  add column if not exists is_hidden boolean not null default false,
  add column if not exists moderated_by uuid,
  add column if not exists moderated_at timestamptz,
  add column if not exists moderation_note text;

create index if not exists comments_visible_created_at_idx
  on public.comments (is_hidden, created_at desc);

drop policy if exists comments_select_authenticated on public.comments;
create policy comments_select_authenticated
  on public.comments
  for select
  to authenticated
  using (
    is_hidden is false
    or public.jornatec_can_administer_editorial()
  );

create or replace function public.jornatec_moderate_comment(
  p_comment_id uuid,
  p_hidden boolean,
  p_note text default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_comment public.comments%rowtype;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
begin
  if auth.uid() is null or not public.jornatec_can_administer_editorial() then
    raise exception 'Acesso negado: moderação restrita à equipe editorial autorizada.'
      using errcode = '42501';
  end if;

  select * into v_comment from public.comments where id = p_comment_id for update;
  if not found then return false; end if;

  update public.comments
  set is_hidden = p_hidden, moderated_by = auth.uid(), moderated_at = now(), moderation_note = v_note
  where id = p_comment_id;

  insert into public.jornatec_admin_audit (actor_id, action, entity_type, entity_id, old_data, new_data, note)
  values (
    auth.uid(),
    case when p_hidden then 'comment_hidden' else 'comment_restored' end,
    'comment', p_comment_id::text,
    jsonb_build_object('is_hidden', coalesce(v_comment.is_hidden, false), 'body', v_comment.body),
    jsonb_build_object('is_hidden', p_hidden, 'moderation_note', v_note),
    coalesce(v_note, case when p_hidden then 'Comentário ocultado pela moderação.' else 'Comentário restaurado pela moderação.' end)
  );
  return true;
end;
$$;

revoke all on function public.jornatec_moderate_comment(uuid, boolean, text) from public;
revoke all on function public.jornatec_moderate_comment(uuid, boolean, text) from anon;
grant execute on function public.jornatec_moderate_comment(uuid, boolean, text) to authenticated;
