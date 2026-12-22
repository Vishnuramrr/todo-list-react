-- Post-migration verification, run only in the approved project's SQL Editor.
-- Uses synthetic owner UUIDs and three reserved negative IDs inside a transaction.
-- NO real task is updated/deleted; all inserted test rows are rolled back.
-- This tests actual RLS with authenticated/anon roles and synthetic JWT claims.
-- It does NOT prove sign-in works for two real accounts or client-side sync.
-- If user_id now has an auth.users FK, STOP: use separately reviewed test users.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $verify$
declare
  owner_a constant uuid := 'e63aaa51-b01d-4b32-a7ac-11aee184a121';
  owner_b constant uuid := 'e63aaa51-b01d-4b32-a7ac-11aee184a122';
  task_a constant bigint := -9000000000000001;
  task_b constant bigint := -9000000000000002;
  rejected_task constant bigint := -9000000000000003;
  version_before timestamptz;
  version_after timestamptz;
  test_started timestamptz := clock_timestamp();
  found_count integer;
  affected integer;
  rejected boolean;
  app_row jsonb;
  app_checks jsonb;
  failed_fields text[];
  payload constant jsonb := '{
    "status":"in_progress","startDate":"2026-11-12",
    "category":"Migration verification","project":"MySpace sync test",
    "tags":["verification","temporary"],"notes":"Advanced details round-trip test",
    "subtasks":[{"id":"verification-check","title":"Verify checklist","completed":true}],
    "completedAt":null
  }'::jsonb;
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.tasks'::regclass
             and contype = 'f') then
    raise exception 'Foreign keys need test-user review before synthetic-owner verification.';
  end if;
  if exists (select 1 from public.tasks where id in (task_a,task_b,rejected_task)) then
    raise exception 'Reserved verification IDs already exist. No existing records were touched.';
  end if;
  if current_user <> 'postgres' then
    raise exception 'Use the SQL Editor postgres role for controlled SET ROLE tests.';
  end if;

  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claim.sub',owner_a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_a,'role','authenticated')::text,true);
  if auth.uid() is distinct from owner_a then
    raise exception 'Owner A JWT context was not established.';
  end if;

  insert into public.tasks(id,user_id,title,priority,completed,details,updated_at)
  values(task_a,owner_a,'[MySpace verification - rolled back]','Medium',false,payload,'2000-01-01T00:00:00Z')
  returning updated_at into version_before;
  if version_before is null or version_before < test_started
     or not isfinite(version_before) then
    raise exception 'INSERT trigger did not replace the client-supplied timestamp.';
  end if;
  if not exists (select 1 from public.tasks where id = task_a and details = payload) then
    raise exception 'Advanced JSON details did not round-trip for owner A.';
  end if;

  update public.tasks set title = '[MySpace verification - timestamp changed]',
    updated_at = '1990-01-01T00:00:00Z'
  where id = task_a and updated_at = version_before
  returning updated_at into version_after;
  if version_after is null or version_after < version_before + interval '1 microsecond' then
    raise exception 'UPDATE trigger did not advance the server timestamp.';
  end if;
  update public.tasks set details = jsonb_set(details,'{notes}','"stale overwrite"')
  where id = task_a and updated_at = version_before;
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'A stale updated_at baseline unexpectedly matched.';
  end if;

  rejected := false;
  begin
    insert into public.tasks(id,user_id,title) values(rejected_task,owner_b,'Rejected owner spoof');
  exception when insufficient_privilege then rejected := true;
  end;
  if not rejected then raise exception 'Owner A could insert for owner B.'; end if;
  rejected := false;
  begin
    update public.tasks set user_id = owner_b where id = task_a;
  exception when insufficient_privilege then rejected := true;
  end;
  if not rejected then raise exception 'Owner A could transfer a task to owner B.'; end if;

  perform set_config('request.jwt.claim.sub',owner_b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_b,'role','authenticated')::text,true);
  if auth.uid() is distinct from owner_b then
    raise exception 'Owner B JWT context was not established.';
  end if;
  select count(*) into found_count from public.tasks where id = task_a;
  if found_count <> 0 then raise exception 'Owner B could read owner A task.'; end if;
  update public.tasks set title = 'Cross-owner write must not succeed' where id = task_a;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Owner B could update owner A task.'; end if;
  delete from public.tasks where id = task_a;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Owner B could delete owner A test task.'; end if;

  insert into public.tasks(id,user_id,title,details)
    values(task_b,owner_b,'[MySpace owner B verification - rolled back]',payload);
  if not exists (select 1 from public.tasks where id = task_b and details = payload) then
    raise exception 'Owner B could not read its own advanced details.';
  end if;

  perform set_config('request.jwt.claim.sub',owner_a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_a,'role','authenticated')::text,true);
  if exists (select 1 from public.tasks where id = task_b) then
    raise exception 'Owner A could read owner B task.';
  end if;
  if not exists (select 1 from public.tasks where id = task_a and details = payload
                 and updated_at = version_after) then
    raise exception 'Owner A details/version changed during rejected writes.';
  end if;

  perform set_config('role','anon',true);
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  rejected := false;
  begin
    select count(*) into found_count from public.tasks where id in (task_a,task_b);
    rejected := found_count = 0;
  exception when insufficient_privilege then rejected := true;
  end;
  if not rejected then raise exception 'Anonymous role could read private task rows.'; end if;

  perform set_config('role','postgres',true);
  select count(*) into found_count from public.tasks where id in (task_a,task_b);
  if found_count <> 2 then raise exception 'Verification fixture row count was not two.'; end if;
  -- Independently read the task created through MySpace's real authenticated
  -- API. This row existed before this transaction and is retained for review.
  select count(*) into found_count from public.tasks
    where title = '[Verification] Advanced cloud sync 2026-11-12';
  if found_count <> 1 then
    raise exception 'Expected exactly one labelled app verification task; found %.', found_count;
  end if;
  select jsonb_build_object('id',id,'title',title,'priority',priority,
      'completed',completed,'deadline',deadline,'details',details,'updated_at',updated_at),
    jsonb_build_object(
      'priority', priority = 'High',
      'completed', completed = false,
      'deadline', deadline = date '2026-11-13',
      'status', details->>'status' = 'in_progress',
      'startDate', details->>'startDate' = '2026-11-12',
      'category', details->>'category' = 'Verification',
      'project', details->>'project' = 'Cloud sync validation',
      'notes', details->>'notes' = 'Advanced details verified after insert; now testing an update.',
      'tags', details->'tags' = '["verification","advanced-sync"]'::jsonb,
      'subtasks', case when jsonb_typeof(details->'subtasks') = 'array' then
        jsonb_array_length(details->'subtasks') = 1 and
        details->'subtasks' @> '[{"title":"Confirm saved checklist","completed":true}]'::jsonb
        else false end,
      -- A new unfinished task omits completedAt; reopened/duplicated tasks may
      -- explicitly send JSON null. Both are valid, a non-null value is not.
      'completedAt_absent_or_null', not (details ? 'completedAt')
        or details->'completedAt' = 'null'::jsonb,
      'local_metadata_excluded', not (details ?| array['recurrence','nextOccurrenceCreated','localMeta','_detailsLocalOnly']),
      'valid_updated_at', updated_at is not null and isfinite(updated_at)
    ) into app_row, app_checks
    from public.tasks where title = '[Verification] Advanced cloud sync 2026-11-12';
  select array_agg(field.key order by field.key) into failed_fields
    from jsonb_each(app_checks) as field
    where field.value is distinct from 'true'::jsonb;
  if cardinality(failed_fields) > 0 then
    raise exception 'App verification failed for fields: %', array_to_string(failed_fields, ', ')
      using detail = jsonb_build_object('field_checks',app_checks,'app_cloud_row',app_row)::text,
        hint = 'Share this DETAIL output. Do not modify the saved task to hide a mismatch.';
  end if;
  perform set_config('myspace.verification_result',jsonb_build_object(
    'insert_timestamp_server_controlled',true,
    'update_timestamp_advances',true,
    'stale_version_write_blocked',true,
    'advanced_details_round_trip',true,
    'cross_owner_select_update_delete_blocked',true,
    'spoofed_owner_insert_and_transfer_blocked',true,
    'anonymous_private_read_blocked',true,
    'isolation_method','authenticated database role with two synthetic JWT subjects',
    'app_advanced_fields_verified_in_cloud',true,
    'single_app_verification_row',true,
    'app_local_metadata_excluded_from_cloud',true,
    'app_field_checks',app_checks,
    'real_two_account_login','PENDING: SQL role/JWT tests do not verify two actual sign-ins',
    'cleanup','Synthetic SQL rows are rolled back; labelled app verification task is retained'
  )::text,true);
end;
$verify$;
select jsonb_build_object(
  'checks', current_setting('myspace.verification_result')::jsonb,
  'app_cloud_row', (select jsonb_build_object(
    'id',id,'title',title,'priority',priority,'deadline',deadline,
    'details',details,'created_at',created_at,'updated_at',updated_at)
    from public.tasks where title = '[Verification] Advanced cloud sync 2026-11-12'),
  'transaction_status','Checks passed; confirm the final ROLLBACK succeeds'
) as task_cloud_sync_verification;
rollback;
