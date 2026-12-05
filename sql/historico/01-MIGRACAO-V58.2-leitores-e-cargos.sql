-- JornalTec V58.2: novos usuários começam como Leitores (nível 5).
-- Também atribui nível 5 às contas existentes que ainda não tenham cargo.
-- Não altera a conta Criador nem substitui cargos já atribuídos.

begin;

create or replace function public.jornatec_set_default_reader_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.jornatec_user_roles(user_id, level, role_name, assigned_by)
  values (new.id, 5, 'Leitores', null)
  on conflict (user_id) do nothing;
  return new;
end;
$function$;

revoke all on function public.jornatec_set_default_reader_role() from public, anon, authenticated;

drop trigger if exists jornatec_default_reader_role on auth.users;
create trigger jornatec_default_reader_role
after insert on auth.users
for each row execute function public.jornatec_set_default_reader_role();

-- Preenche apenas usuários sem registro de cargo; mantém níveis já definidos.
insert into public.jornatec_user_roles(user_id, level, role_name, assigned_by)
select u.id, 5, 'Leitores', null
from auth.users u
where not exists (
  select 1 from public.jornatec_user_roles r where r.user_id = u.id
)
on conflict (user_id) do nothing;

commit;

-- Verificação após executar:
-- select u.email, r.level, r.role_name
-- from auth.users u left join public.jornatec_user_roles r on r.user_id = u.id
-- order by u.created_at desc;
