-- Read-only: paste this entire query into the Supabase SQL Editor and Run.
-- It returns one JSON report. It does not read task contents, users or secrets.
select jsonb_pretty(jsonb_build_object(
  'table', to_regclass('public.tasks')::text,
  'public_tables', (select jsonb_agg(table_name order by table_name)
    from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'),
  'columns', (select jsonb_agg(jsonb_build_object(
      'name', column_name, 'type', udt_name, 'nullable', is_nullable,
      'default', column_default, 'identity', is_identity, 'identity_generation', identity_generation
    ) order by ordinal_position)
    from information_schema.columns where table_schema = 'public' and table_name = 'tasks'),
  'rls', (select jsonb_build_object('enabled', relrowsecurity, 'forced', relforcerowsecurity)
    from pg_class where oid = to_regclass('public.tasks')),
  'policies', (select jsonb_agg(jsonb_build_object(
      'name', policyname, 'mode', permissive, 'roles', roles, 'command', cmd,
      'using', qual, 'with_check', with_check
    ) order by policyname)
    from pg_policies where schemaname = 'public' and tablename = 'tasks'),
  'constraints', (select jsonb_agg(jsonb_build_object(
      'name', conname, 'definition', pg_get_constraintdef(oid)
    ) order by conname)
    from pg_constraint where conrelid = to_regclass('public.tasks')),
  'triggers', (select jsonb_agg(jsonb_build_object(
      'name', tgname, 'definition', pg_get_triggerdef(oid),
      'function', tgfoid::regprocedure::text
    ) order by tgname)
    from pg_trigger where tgrelid = to_regclass('public.tasks') and not tgisinternal),
  'indexes', (select jsonb_agg(indexdef order by indexname)
    from pg_indexes where schemaname = 'public' and tablename = 'tasks'),
  'client_grants', (select jsonb_agg(jsonb_build_object(
      'role', grantee, 'privilege', privilege_type
    ) order by grantee, privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'tasks'
      and grantee in ('anon', 'authenticated', 'PUBLIC'))
)) as task_cloud_sync_schema;
