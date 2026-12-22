# MySpace

Your Life. Your Space. Your Progress.

A React 19 + Vite 8 personal productivity app with Supabase authentication and
cloud tasks, IndexedDB offline storage, PWA installation, and Electron desktop packaging.

## Run locally

```sh
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and set your Supabase project URL and
**publishable** key. Never put a service-role key in a Vite environment variable.
The publishable key has been verified against Auth and the basic task API.
The OpenAPI root (`/rest/v1/`) returns HTTP 401 / `Secret API key required` with
a publishable key; this is an admin-only endpoint, not evidence of a broken app
key. Do not replace the frontend key with a secret key to access it.

Run `npm run check:supabase` for a read-only check of Auth, the basic task fields,
and the optional advanced fields. It never reads task rows or prints credentials.

```sh
npm run electron:dev
npm run build
npm run dist:win
```

`dist:win` builds the existing NSIS installer with the MySpace product name.
The application ID and IndexedDB database name remain unchanged.

## Phase 1 functionality

- Dashboard: real task statistics, today's tasks, upcoming deadlines, daily
  scheduled-task progress, recent activity, quick actions, and widget visibility.
- Tasks: validated create/edit dialogs, delete with confirmation, duplicate,
  priority and dates, category/project labels, tags, notes, checklists, recurring
  tasks, combined filters, sorting, list, board, and monthly deadline calendar.
- Board: drag/drop and a keyboard-accessible status selector on each card.
- Calendar: deadline display, selected-day agenda, task creation, editing, and
  drag/drop rescheduling. Tasks without deadlines remain in List/Board.
- Existing login, signup, password recovery, logout, theme persistence, offline
  task creation/completion/deletion, and retryable cloud sync are retained.

Project **labels** are part of task metadata. Managed project records, project
notes/attachments, calendar events, habits, focus sessions, journal, XP, reports,
notifications, companion customization, and collaboration belong to later phases.
Planned navigation is disabled and labelled Soon.

## Data boundaries

The existing task fields remain `id`, `user_id`, `title`, `priority`, `deadline`,
`completed`, and `created_at`. Optional cloud fields are `details` (JSONB) and
`updated_at` (timestamptz). The app probes their availability read-only.

**Before the optional migration:** advanced details (including board status,
recurrence settings and checklists) persist in IndexedDB on this device. Basic
task fields continue using the existing cloud API. A visible message explains
this boundary. The app does not silently submit missing columns.

**After the reviewed migration:** advanced details synchronize through the
existing task outbox. Previously saved local details are queued for review;
without a trusted metadata baseline, even an empty cloud document requires an
explicit version choice. Recurrence settings and generation markers remain
device-local, separate from the cloud JSON document.

Widget choices and task-view preferences are saved per user on this device.
Recent activity is derived from real local mutations and explicitly labelled
On this device. Historical activity is not fabricated from current task rows.

## Database inspection and proposed migration

Live project status (2026-11-12): the user approved and applied the task-details
migration in Supabase SQL Editor. The live API returns HTTP 200 for both basic
and advanced columns. A labelled task created and edited through MySpace synced
successfully; the user-supplied verification report confirms its cloud fields,
server timestamps, stale-write guards and owner isolation using SQL roles with
two synthetic JWT subjects. Two actual account sign-ins remain untested.
See `docs/live-cloud-verification.md` for evidence and remaining limits.
The legacy seven-column schema remains supported for other installations.

1. Run `supabase/inspect-task-cloud-sync.sql` in your project's SQL Editor. It returns
   one JSON report without reading task rows or secrets. Review existing tables,
   ownership types, policies, indexes, and equivalent metadata fields.
2. Review `supabase/migrations/20261111_phase1_task_details.sql` against those results.
   It extends `tasks`; it does not create duplicate application tables. Type guards
   abort on incompatible ownership/metadata columns. Check any existing triggers
   or equivalent metadata columns before executing it.
   The revised review copy validates the inspected base definitions, identity,
   four exact owner policies, effective CRUD privileges, optional-column defaults
   and nullability, and reserved function/trigger/index definitions. Unexpected
   objects abort instead of being replaced. Existing optional columns with other
   definitions require a separate reviewed repair; they are never overwritten.
3. The migration requires existing RLS to be enabled and adds the task fields,
   timestamp trigger and indexes. It preserves existing CRUD policies and grants,
   removes unused TRUNCATE permission from client roles, and corrects the quoted
   priority default to Medium. The supplied inspection report confirms enabled
   RLS and owner-scoped policies for all four CRUD operations. Only after separate
   approval, run the migration and verify authenticated writes and two-user isolation.
   This project's approved migration and labelled authenticated app writes have
   been verified; two real account sessions still need a separate test.
   Close app clients first: the transaction takes an exclusive task-table lock
   (5-second acquisition timeout; 60-second statement timeout). Assertions run
   before and after DDL inside the transaction. The report precedes COMMIT and
   explicitly marks live auth and timestamp/sync tests pending. Confirm the final
   COMMIT succeeds. TRUNCATE is removed from PUBLIC as well as client roles;
   inherited client TRUNCATE privileges cause rollback. For this project, the user
   executed the migration and subsequent `supabase/verify-task-cloud-sync.sql`;
   do not treat migration availability as approval for another database.

The existing ID column is retained. The client supports UUID, bigint, and integer
IDs with explicit insertion (UUID defaults or GENERATED BY DEFAULT identity).
Collaboration permissions are not implemented or simulated.

## Offline synchronization

IndexedDB version 5 retains tasks, queue IDs, aliases, cloud snapshots and activity.
The version-change transaction checkpoints existing raw records before any
normalization. User-scoped immutable checkpoints precede each local change,
reconciliation, upload preparation, acknowledgement and recovery action. They
include tasks, outbox, aliases, cloud snapshots, local metadata, upload attempts,
preservation records, activity and sync state. Checkpoint and mutation commit in
one transaction with strict durability; failure aborts the mutation. Identical
consecutive states reuse their checkpoint. No backups are automatically pruned.

Tasks, outbox operations and recurrence instances commit atomically. Insert IDs
and the exact wire payload, schema capability, operation revision and local head
are persisted before sending. Retries use the stable remote ID and compare the
original upload witness. An uncertain old insert with no witness requires review.
Only the exact uploaded queue revision is removed; later local edits/deletes
survive acknowledgement. Late responses cannot downgrade a newer cloud snapshot.
Details are marked synced only when the actual sent detail document is confirmed.

Full cloud reads use pagination and exact counts; incomplete or changing results
abort reconciliation. Missing records are archived for review, physically retained
and exposed through **Local backups**. Pending operations always overlay cloud data.

Edits/deletes compare their original cloud snapshot with the current row. The
write itself also carries a version guard: `updated_at` when present, or original
base-field predicates for the legacy schema. Conflicts retain the pending change
and offer Use cloud version / Keep my version. No automatic last-writer-wins
replacement is used. Very old queued edits without a baseline may require a choice.
The legacy fallback cannot detect a change-and-revert of every compared field;
full version guards require the separately approved timestamp migration and its
server-side timestamp trigger.

**Recovery:** open Local backups to export an owner-scoped JSON checkpoint or
stage saved tasks for review. Review saved tasks displays the selected checkpoint
in Records to review, including saved tasks identical to current ones. Inspect
saved task reveals notes, dates, tags and checklists. Empty checkpoints are
explicitly identified. Restore as a new copy creates a new offline task
identity and outbox entry without replacing active records. Old deletion
operations are preserved for inspection, never automatically replayed. Saved
pending upserts can also be recovered as copies. JSON exports include private
task content: keep them somewhere appropriate. There is no automatic import of
external JSON exports yet; they provide a portable record for manual recovery.

Backups reside in the same browser/Electron storage profile as the database.
Clearing site data, uninstalling a profile, or device loss can remove both. Export
a copy outside that profile. Retained history consumes quota; when a checkpoint
cannot be persisted, changes/sync stop with an error and existing tasks remain
readable. There is no automatic history deletion to resolve quota pressure.

Recurring tasks generate the next occurrence when completed, not in a background
scheduler. Reopening and recompleting the same occurrence on this device does not
create another. Reminders and shared recurrence scheduling are later-phase work.

An insert already committed by an older app version with a lost response cannot
be deduplicated retroactively if no remote identity was recorded.

## Password recovery

Keep the hosted web URL in Supabase Authentication's redirect allowlist. When
sending recovery emails from packaged Electron, set
`VITE_PASSWORD_RESET_REDIRECT_URL` to the hosted app URL; the reset form opens in
the browser. The desktop app does not register a recovery deep link. Vite values
are applied at build time.

## Verification

```sh
npm test
npm run test:ui
npm run build
npm run test:packaged
```

Logic tests cover migration preservation, validation, filtering, recurrence,
atomic outbox operations, lost responses, edits/deletes during upload, conflict
resolution, and metadata migration. UI tests run in hidden Electron/Chromium with
an isolated mock Supabase backend, checking authentication/recovery, task CRUD,
dashboard updates, offline reconnect, board/calendar, widget persistence, themes,
and widths of 320, 375, 760, 1024, and 1280 pixels. Mock fixtures are used only by
tests. Screenshots go to ignored `test-results/`.

The packaged smoke test loads the production bundle over file:// and verifies
PWA assets. This does not substitute for live email delivery, live RLS testing,
or installer testing on a second Windows computer. The inherited lint command
still requires an ESLint configuration; it is not represented as passing.

See `docs/phase-1.md` for the architecture and phased implementation map.

Phase 3 local Habit rules, preservation, recovery, tested behavior and remaining
UI/cloud work are documented in [the Habit foundation notes](docs/phase-3-habit-foundation.md).

The combined calendar and separate device-only event checkpoints are described in
[the Smart Calendar notes](docs/phase-3-smart-calendar.md).

Focus Room, Daily Journal and their separate local checkpoint/recovery flow are
described in [the Phase 4 notes](docs/phase-4-focus-journal.md).

Local XP, levels, achievements, challenges, report provenance and ledger recovery
are documented in [the Phase 5 notes](docs/phase-5-progress-insights.md).

Local projects, attachments, optional reminders and their recovery flows are
described in [the Phase 6 notes](docs/phase-6-workspace-notifications.md).

The local Daily Planner and preserved legacy-history recovery are described in
[the Phase 7 notes](docs/phase-7-planner-assistant.md).

MySpace is AI-free: provider clients, endpoints and launch/configuration helpers have been removed. Existing environment files remain untouched; old provider settings are unused.
