-- Diagnóstico somente leitura para preparar V64.
-- Execute no SQL Editor do Supabase. Não altera tabelas, políticas ou dados.

-- 1) Existência e colunas de tabelas de perfil/cargos e objetos editoriais
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name in (
    'profiles',
    'jornatec_user_roles',
    'jornatec_creator_account',
    'jornatec_editorial_queue',
    'jornatec_editorial_versions',
    'jornatec_editorial_trash'
  )
order by table_name, ordinal_position;

-- 2) Funções relacionadas a autenticação, cargos e permissões
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as return_type,
  p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and (
    p.proname ilike '%jornatec%'
    or p.proname in ('handle_new_user', 'cast_event_vote')
  )
order by p.proname;

-- 3) Políticas RLS de perfis, cargos e objetos editoriais
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'profiles',
    'jornatec_user_roles',
    'jornatec_creator_account',
    'jornatec_editorial_queue',
    'jornatec_editorial_versions',
    'jornatec_editorial_trash',
    'jornatec_admin_audit'
  )
order by tablename, policyname;

-- 4) Estado de RLS nas tabelas relevantes
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
    'profiles',
    'jornatec_user_roles',
    'jornatec_creator_account',
    'jornatec_editorial_queue',
    'jornatec_editorial_versions',
    'jornatec_editorial_trash',
    'jornatec_admin_audit'
  )
order by c.relname;
