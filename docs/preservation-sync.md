# Preservation and synchronization implementation

Status updated 2026-11-12: the user approved and applied the SQL migration, then
supplied passing live verification results. Authenticated app create/update sync,
cloud field readback, timestamp behavior and role/JWT isolation checks passed.
Two actual account sign-ins remain untested. See `live-cloud-verification.md`.
Remain on `feature/productivity-universe`.

## Storage boundary

Cloud task details allow only `status`, `startDate`, `category`, `project`,
`tags`, `notes`, `subtasks` (id/title/completed), and `completedAt`.
Recurrence, next-occurrence generation markers, archive/deletion flags, local
revisions, upload witnesses, remote identity and unsupported legacy fields live
in the user-scoped `taskMeta` store. Unknown legacy detail fields are retained
there and in raw pre-normalization backups, rather than submitted to Supabase.

## Flow

1. Open IndexedDB v5. Existing database contents are checkpointed inside the
   upgrade transaction before legacy normalization. A failed upgrade aborts.
2. On session start, persist an owner checkpoint, then normalize legacy inline
   metadata. Subsequent mutations checkpoint the complete owner state first.
3. Read optional cloud capabilities. With the legacy schema, send basic fields
   only; advanced details and recurrence remain on this device.
4. Read all owner tasks using ordered pagination and exact counts. Abort on
   errors, count changes or incomplete results. Reconcile transactionally after
   a checkpoint: preserve pending work, retain local details, archive missing
   cache records for visible review. Never clear the task store to refresh it.
5. For inserts, persist a stable remote ID and immutable upload attempt before
   HTTP. Lost responses retry that identity. Duplicate rows are compared with
   the original sent document; an uncertain legacy insert requires a choice.
6. For updates/deletes, retain the queued original cloud snapshot. Compare it
   with the current row, then apply an `updated_at` equality guard to the write.
   Legacy schemas use original basic-field predicates. Zero matched rows are a
   conflict. Reading a new snapshot never silently rebases pending operations.
7. Acknowledge only the uploaded operation revision. Preserve later local heads
   and pending edits/deletes. Verify returned basic fields and, if actually sent,
   cloud details. A stale/unversioned response cannot replace a newer versioned
   snapshot. A missing insert response leaves the operation pending.
8. On first metadata-capable reconciliation, existing local-only details without
   a trusted metadata baseline require an explicit version choice. An old-schema
   upload acknowledgement never marks unsent advanced fields as synchronized.
9. Local backups provides export, staged review, and restore-as-copy. Staging
   never overwrites current tasks or queues; old deletes are never replayed.

## Recovery and limitations

Checkpoints capture tasks, pending operations, aliases, snapshots, metadata,
upload attempts, preservation decisions, activity and sync state. The raw global
upgrade checkpoint is retained internally; per-user checkpoints are the only
ones exposed by the application UI. Checkpoints are not recursively nested and
are not automatically pruned. Recovery itself creates a checkpoint.

Backups persist across reloads/reopening the same storage profile, but are not an
off-device backup. Export JSON before clearing site data or moving profiles.
External JSON import is not implemented. Storage pressure blocks new mutations
instead of dropping history. The current schema's field predicates cannot detect
change-and-revert concurrency; full protection requires the approved server
timestamp trigger. Recurrence remains device-local and is not a shared scheduler.
Pagination is not a server snapshot: same-count concurrent membership changes
can still cause a recoverable archive; archived tasks are retained for review.

## Verification scope

Automated unit tests use fake IndexedDB and a mock cloud; UI tests run hidden
Chromium with an isolated mock backend. Separate live app and user-executed SQL
checks now establish the trigger behavior and role/JWT isolation described in
`live-cloud-verification.md`. SMTP recovery delivery and two actual account
sign-ins remain untested. Production build and file:// Electron
smoke tests verify bundling, PWA artifacts and isolated desktop loading.

Verified on 2026-11-12:

- `npm test`: 47 passing tests, including v2/v4 upgrades, upgrade-checkpoint failure,
  recovery of identical task snapshots, and empty checkpoints.
- `npm run test:ui`: 14 passing UI scenarios covering recovery/password form,
  sign-in, CRUD, dashboard, offline reconnect, recurrence, calendar rescheduling,
  responsive widths, metadata transition review, saved task inspection and full
  restore-as-copy (including preservation of originals and repeat-restore guard).
- `npm run build`: passed; PWA manifest/service worker generated. Vite reports a
  non-blocking main JavaScript chunk warning (approximately 518 kB minified).
- `npm run test:packaged`: production file:// loading and PWA asset checks passed.
- `git diff --check`: passed. Existing branch retained; no Git push performed.

## Files changed for this preservation implementation

The workspace already contained Phase 1 changes. This list describes this
implementation's files rather than attributing the whole existing Git diff to it.

| File | Change |
| --- | --- |
| `src/lib/db.js` | v5 checkpoints, metadata separation, reconciliation, exact acknowledgements and recovery |
| `src/lib/sync.js` | durable upload attempts, ID retries, baseline guards, paginated complete reads |
| `src/lib/taskPersistence.js` | cloud allowlist, local metadata boundary, revision/version comparison |
| `src/lib/tasks.js` | recurrence preferences separate from task details |
| `src/hooks/useTasks.js` | preservation before loading, recovery APIs, paginated sync |
| `src/components/tasks/LocalRecovery.jsx` | checkpoint export, staged review and restore-as-copy dialog |
| `src/components/tasks/TaskEditor.jsx` | local recurrence preferences and device-only explanation |
| `src/components/tasks/TaskCard.jsx` | recurrence badge reads local metadata |
| `src/App.jsx` | recovery entry point, preserved-record notice and conflict comparison |
| `src/styles/workspace.css` | responsive recovery and conflict display styles |
| `tests/sync.test.js` | preservation, retry, concurrency, schema transition and pagination regression coverage |
| `tests/migration.test.js` | existing v2 data and checkpoints survive upgrade/reopen |
| `tests/preservation-upgrade.test.js` | existing v4 raw data checkpoint verification |
| `tests/upgrade-failure.test.js` | failed upgrade checkpoint retains the original database/version |
| `tests/ui.cjs` | explicit schema-transition review and recovery controls |
| `tests/fixtures/supabase.js` | isolated pagination/count fixture support |
| `README.md` | storage boundary, recovery strategy and migration approval status |
| `docs/preservation-sync.md` | implementation, limitations, verification and file inventory |

## Recovery review UI correction

The initial staging implementation filtered out tasks identical to the current
task but always displayed a success message. That could yield an empty review
list despite a populated checkpoint. Staging now returns the selected checkpoint's
saved records, including matching snapshots. The dialog labels that checkpoint,
focuses Records to review, exposes saved field inspection and an explicit restore
button on each unrestored task. Saved deletions remain inspection-only. Identical
task/outbox snapshots are deduplicated during staging; distinct pending edits are
still available separately. Reopening the checkpoint shows already restored
records without another restore action. The database also rejects a repeated
restore transaction, protecting against double clicks or another open window.

Staging does not change tasks, aliases, snapshots or pending operations. A restore
adds one new local identity, appends “(recovered)” to its title, preserves saved
task details, and queues it through the existing offline flow. It never replays
saved deletions or replaces a current task. Empty checkpoints show a truthful
empty state instead of claiming that records were staged.
