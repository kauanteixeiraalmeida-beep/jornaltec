-- JornalTec V64.0 — diagnóstico ampliado de segurança
-- SOMENTE LEITURA. Não cria, altera ou exclui objetos/dados.
-- Execute no SQL Editor do projeto Supabase correto e envie os resultados.
-- As consultas retornam políticas reais, grants, triggers, buckets e funções.

-- 1) RLS habilitado e FORCE RLS
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r','p')
  and (n.nspname = 'public' or (n.nspname = 'storage' and c.relname = 'objects'))
order by n.nspname, c.relname;

-- 2) TODAS as políticas atuais, incluindo permissividade e expressões
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public','storage')
order by schemaname, tablename, cmd, policyname;

-- 3) Grants de tabela e função para anon/authenticated
select table_schema, table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema in ('public','storage')
  and grantee in ('anon','authenticated','public')
order by table_schema, table_name, grantee, privilege_type;

select routine_schema, routine_name, grantee, privilege_type
from information_schema.role_routine_grants
where routine_schema = 'public'
  and grantee in ('anon','authenticated','public')
order by routine_name, grantee, privilege_type;

-- 4) Triggers não internos nas tabelas do JornalTec e Storage
select n.nspname as schema_name, c.relname as table_name,
       t.tgname as trigger_name, pg_get_triggerdef(t.oid, true) as definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where not t.tgisinternal
  and n.nspname in ('public','storage')
order by n.nspname, c.relname, t.tgname;

-- 5) Funções públicas SECURITY DEFINER e configuração de search_path
select n.nspname as schema_name, p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer,
       p.proconfig as function_settings,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by p.proname, arguments;

-- 6) Buckets (não exibe nomes de arquivos nem conteúdo)
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;

-- 7) Tabelas habilitadas na publicação Realtime
select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
order by schemaname, tablename;

-- 8) Chaves estrangeiras e ações ON DELETE/UPDATE
select n.nspname as schema_name, c.relname as table_name,
       con.conname as constraint_name,
       pg_get_constraintdef(con.oid, true) as definition
from pg_constraint con
join pg_class c on c.oid = con.conrelid
join pg_namespace n on n.oid = c.relnamespace
where con.contype = 'f'
  and n.nspname in ('public','storage')
order by n.nspname, c.relname, con.conname;
