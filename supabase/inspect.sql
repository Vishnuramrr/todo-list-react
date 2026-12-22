-- Run this read-only inspection in the Supabase SQL Editor before reviewing DDL.
select table_name, column_name, data_type, udt_name, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies where schemaname = 'public' order by tablename, policyname;

select t.relname as table_name, t.relrowsecurity as rls_enabled,
       t.relforcerowsecurity as rls_forced
from pg_class t join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public' and t.relkind = 'r';

select tablename, indexname, indexdef from pg_indexes
where schemaname = 'public' order by tablename, indexname;
