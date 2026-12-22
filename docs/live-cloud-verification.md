# Live cloud verification — 2026-11-12

Project: `fmorgzpsrdrnsmmsnesv`. Branch retained:
`feature/productivity-universe`. No Git push performed.

## Evidence

- The user approved and executed the revised migration in Supabase SQL Editor,
  then supplied the `migration_check` JSON with all structural assertions true.
- `npm run check:supabase` independently returned HTTP 200 for authentication,
  basic task columns, and `details,updated_at`. These checks return no task rows.
- The agent used the signed-in MySpace UI to create one task named
  `[Verification] Advanced cloud sync 2026-11-12`, then edited its notes and dates.
  The app acknowledged both operations and reported All changes synced. The four
  pre-existing tasks were not edited or deleted during this test.
- The user executed `supabase/verify-task-cloud-sync.sql` and supplied its final
  JSON report. Every reported check passed, including independent cloud readback
  of the labelled app task.

## Passing live checks

- INSERT overrides a client-supplied timestamp with a server timestamp.
- UPDATE advances the timestamp, despite a supplied older timestamp.
- An update guarded by a stale timestamp matches no row.
- Each synthetic owner can insert/read its own advanced JSON details.
- A second synthetic owner cannot select/update/delete the first owner's row.
- Spoofed owner inserts and ownership transfers are rejected.
- The anonymous role cannot read the private test rows.
- Exactly one labelled app verification row exists in the cloud.
- Priority, completion, deadline, status, start date, category, project, notes,
  tags and the completed checklist match the values saved through MySpace.
- The unfinished task validly omits `completedAt`; explicit JSON null is also
  accepted by the verifier. A non-null completion timestamp would fail this case.
- Recurrence and local sync metadata are excluded from cloud details.

The app row ID in the supplied report is `111417754173951`. Its creation time is
`2026-11-12T06:11:45.535+00:00`; its updated timestamp is
`2026-11-12T06:13:08.794093+00:00`.

## Limits and cleanup

Isolation was tested using the actual database roles with two synthetic JWT
subjects, not two real account sign-ins. Complete two real authenticated sessions
before claiming that end-to-end scenario is covered. SMTP recovery delivery and
cross-device/offline behavior were not newly live-tested by this SQL run.

The script changes only its synthetic SQL fixture rows and ends with ROLLBACK.
Its report is emitted before that final command; the user has not separately
provided the final ROLLBACK command status. Confirm normal query completion.
The labelled app task existed before the SQL test and is deliberately retained
for review. No automatic deletion of that task was performed.

The verification SQL initially required an explicit `completedAt: null`, which
incorrectly rejected a valid omitted field. The corrected verifier accepts both
valid forms and returns per-field diagnostics for any remaining mismatch.
