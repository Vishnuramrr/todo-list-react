-- READ ONLY. No user records, secrets, DDL or permissions are accessed/changed.
-- Inspect before proposing a Phase 2 cloud-preference migration. This script
-- is supplied for review; it has not been run against the live project.
select jsonb_pretty(jsonb_build_object(
  'public_tables', (select jsonb_agg(table_name order by table_name)
    from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'),
  'preference_candidates', (select jsonb_agg(jsonb_build_object(
    'table', t.table_name,
    'columns', (select jsonb_agg(jsonb_build_object(
      'name', c.column_name, 'type', c.udt_name, 'nullable', c.is_nullable,
      'default', c.column_default
    ) order by c.ordinal_position) from information_schema.columns c
      where c.table_schema = t.table_schema and c.table_name = t.table_name),
    'rls', (select jsonb_build_object('enabled', relrowsecurity, 'forced', relforcerowsecurity)
      from pg_class where oid = to_regclass(format('%I.%I',t.table_schema,t.table_name))),
    'policies', (select jsonb_agg(jsonb_build_object('name',policyname,'roles',roles,
      'command',cmd,'using',qual,'with_check',with_check)) from pg_policies
      where schemaname = t.table_schema and tablename = t.table_name),
    'indexes', (select jsonb_agg(indexdef) from pg_indexes
      where schemaname = t.table_schema and tablename = t.table_name)
  ) order by t.table_name) from information_schema.tables t
    where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and (t.table_name in ('profiles','preferences','user_preferences','user_settings')
        or t.table_name like '%prefer%' or t.table_name like '%setting%'))
)) as phase2_preferences_schema;
