-- READ ONLY. Review existing equivalents before proposing collaboration DDL.
-- This query does not create tables, change policies, read user content or invite anyone.
with targets as (
  select c.oid,n.nspname as schema_name,c.relname as table_name,c.relrowsecurity,c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where c.relkind in ('r','p') and n.nspname not in ('pg_catalog','information_schema','auth','storage','realtime')
    and (c.relname in ('tasks','profiles','projects','workspaces','workspace_members','workspace_invitations','invitations','comments','task_comments','shared_tasks')
      or c.relname like 'collab\_%' escape '\')
)
select jsonb_pretty(jsonb_build_object(
  'database',current_database(),
  'auth_uid_available',to_regprocedure('auth.uid()') is not null,
  'tables',coalesce((select jsonb_agg(jsonb_build_object(
    'schema',t.schema_name,'table',t.table_name,
    'rls_enabled',t.relrowsecurity,'rls_forced',t.relforcerowsecurity,
    'columns',(select jsonb_agg(jsonb_build_object('name',column_name,'type',udt_name,'nullable',is_nullable,'default',column_default) order by ordinal_position) from information_schema.columns where table_schema=t.schema_name and table_name=t.table_name),
    'policies',(select jsonb_agg(jsonb_build_object('name',policyname,'roles',roles,'command',cmd,'using',qual,'with_check',with_check)) from pg_policies where schemaname=t.schema_name and tablename=t.table_name),
    'constraints',(select jsonb_agg(jsonb_build_object('name',conname,'definition',pg_get_constraintdef(oid))) from pg_constraint where conrelid=t.oid),
    'indexes',(select jsonb_agg(indexdef) from pg_indexes where schemaname=t.schema_name and tablename=t.table_name),
    'client_grants',(select jsonb_agg(jsonb_build_object('role',grantee,'privilege',privilege_type)) from information_schema.role_table_grants where table_schema=t.schema_name and table_name=t.table_name and grantee in ('anon','authenticated','PUBLIC')),
    'triggers',(select jsonb_agg(pg_get_triggerdef(oid)) from pg_trigger where tgrelid=t.oid and not tgisinternal)
  ) order by t.schema_name,t.table_name) from targets t),'[]'::jsonb)
)) as phase7_collaboration_schema;
