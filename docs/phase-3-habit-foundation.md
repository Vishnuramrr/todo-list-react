# Phase 3: local Habit foundation

The local Habit foundation now has a Habits page and enabled sidebar navigation.
Smart Calendar now displays scheduled habits read-only (see `phase-3-smart-calendar.md`). A habit cloud worker remains future work. Supabase is unchanged;
existing task synchronization remains separate.

## Rules

- Daily habits run every local calendar day from their start date. Weekly habits
  run on selected weekdays (Sunday = 0). At least one weekday is required.
- Schedule, tracking type, target and unit edits take effect tomorrow; edits to
  habits that have not started take effect on their start date. Versioned
  schedules preserve previous dates. Name changes take effect immediately.
- Weekly streaks count consecutive scheduled occurrences, not calendar weeks.
  Unscheduled dates do not break a streak. An incomplete today has grace until
  tomorrow; an earlier missed scheduled occurrence breaks the current streak.
  Best streak uses the entire available history, excluding future dates.
- Weekly statistics cover Monday through today and exclude dates before the
  habit existed. The returned `to` is Sunday; `through` identifies the actual
  statistics cutoff.
- Quantity targets are finite positive numbers, at most one billion, with up to
  six decimal places. Progress must be finite and nonnegative. Each occurrence
  snapshots its tracking type, target and unit. Completion is derived from its
  quantity; future target edits cannot rewrite it.
- Multiple active records for one habit/date are flagged for review, not merged
  or silently discarded. Invalid legacy data remains in storage. Quantity
  changes read the current occurrence inside the write transaction so rapid
  increments cannot overwrite one another.

## Preservation and recovery

All habit writes use the existing strict IndexedDB preservation transaction.
The pre-change checkpoint, habit/history changes and separate habit outbox
commit together. Checkpoint or later write failures abort the entire change.
IndexedDB remains version 6. The v5-to-v6 upgrade also checkpoints existing task
data and aborts if the checkpoint cannot be written.

Deleting a habit or undoing a completion archives its raw records. Normal reads
hide archived records; backups and explicit history reads retain them. Completion
IDs cannot be reused to overwrite archived history.

In **Local backups and recovery**, choose **Review saved tasks** for a checkpoint.
This existing button now also stages habit records and their attached history.
Under **Records to review**, open **Inspect saved habit and history**, then select
**Restore habit and history as a new copy**. Duplicate dates require choosing the
active saved version; other versions are copied as inactive history.

Restoration creates a new habit ID and new history IDs and queues fresh local
habit operations. Source habits, tasks, checkpoints and old operations are not
replaced or replayed. Parent and child recovery statuses are acknowledged in the
same transaction as the copies; repeating the same restoration is blocked.
Saved completion-only and operation records remain inspectable. An orphaned
completion without a saved parent cannot be restored through this flow. Invalid
active history aborts restoration, retaining the checkpoint for manual review.

Backups still share the browser/Electron storage profile and storage quota.
Export JSON outside that profile before clearing site data. No automatic external
JSON import, retention pruning or remote habit backup is implemented.

## Hook and queue boundaries

`useHabits` scopes data and errors by account, rejects obsolete queued actions,
discards late reads, refreshes local dates at midnight/focus, and broadcasts
owner-scoped updates between windows. An operation already committed before an
account switch remains owned by its original account.

The habit queue is local-only and separate from the task queue. New operations
have immutable operation/local revisions. Acknowledgement requires the exact
owner, queue ID and uploaded revision; it cannot remove newer work. These are
local prerequisites, not a claim of cloud retry/conflict support. Cloud habit
schema, RLS, serialization, conflicts and synchronization require a later reviewed
migration and implementation. No habit network calls are made by this foundation.

## Files

- `src/lib/habits.js`: validation, calendar rules, progress, streaks and statistics.
- `src/lib/habitPersistence.js`: atomic owner-scoped persistence and habit outbox.
- `src/hooks/useHabits.js`: account-safe state and serialized mutations.
- `src/lib/habitRecovery.js`: atomic restoration as new copies.
- `src/lib/db.js`: attach saved habit history to recovery records and show queue counts.
- `src/hooks/useTasks.js`: expose habit recovery through the existing backups panel.
- `src/components/tasks/LocalRecovery.jsx`, `src/styles/workspace.css`: inspect and restore habits.
- Habit logic/persistence/upgrade tests and isolated UI fixtures cover the above;
  version expectations and an asynchronous preference-recovery test were updated.

## Habits UI

The sidebar's Habits item opens an authenticated, account-keyed page built on
`useHabits`. It supports creation/editing, daily or selected weekdays, quantity
targets and units, completion, atomic increments, absolute progress, confirmed
undo and confirmed deletion. The editor captures its starting revision and
rejects a save if another window has changed that habit while it was open.

Today/All habits filters include future and unscheduled routines under All habits.
Cards show current/best scheduled-day streaks. The monthly history calendar is
read-only: select a date to inspect saved progress. Weekly statistics are explicitly
Mon–today. Empty/loading/error states and a retry action are included. Invalid
legacy records stay visible with review guidance and blocked progress controls.

The page explicitly states that habits stay on this device and are included in
Local backups. Restored habits appear when revisiting the page. Theme tokens
control fonts, accents, surfaces, card radius/shadows and flat appearance.

UI implementation files: `src/components/habits/HabitsPage.jsx`,
`HabitsPage.css`, `HabitCard.jsx`, `HabitEditor.jsx`, `HabitHistory.jsx`;
integration changes: `src/App.jsx`, `src/components/sidebar/Sidebar.jsx`;
editor revision guard: `src/hooks/useHabits.js`; expanded browser tests:
`tests/ui.cjs`. Habit persistence, task synchronization, database version and
backup formats are unchanged by this UI work.

Browser checks cover offline creation, daily completion, undo/cancel, quantity
updates, stale editor rejection, target history, weekday validation, confirmed
archival, recovery visibility, navigation persistence, account isolation and
320/375/760/1024/1280px page/dialog layouts. Light and dark theme screenshots
are generated in ignored `test-results/`. Existing task/cloud fixture rows are
compared before and after habit operations.

Verification uses fake IndexedDB and an isolated Electron renderer with mock
Supabase. It covers scheduling, quantity concurrency, full-history streaks,
account-switch races, midnight rollover, upgrade rollback, partial recovery
rollback, backup quota failure, and task data/queue/alias/snapshot preservation.
Existing authentication/task/offline and Phase 2 UI checks remain in the suite.
Production build and packaged file-loading checks do not constitute installer
testing or live Supabase verification.
