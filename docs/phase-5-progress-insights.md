# Phase 5: local XP, achievements and Insights

Achievements and Insights are enabled in the existing sidebar. New progress
records stay local-only. No Supabase tables, migrations, API writes or changes to
task cloud serialization are included. Habits, events, focus and journal retain
their existing storage and recovery behavior.

## Reward policy

- Tasks: **20 XP once per linked task identity**. Task aliases and recorded remote
  IDs link local tasks to their cloud identity. Reopening/recompleting or retrying
  synchronization does not create a second award. Recovered task copies are
  excluded, including subsequent completion of that recovery copy.
- Habits: **10 XP per habit/date** after its saved occurrence target is met.
  Undo/recompletion on the same date counts once. Ambiguous duplicate active
  records or invalid quantities are not inferred as a new reward. Recovered
  history is excluded; newly recorded progress on later dates can earn normally.
- Verified habit streaks: **75 XP for 7**, **300 XP for 30** scheduled occurrences,
  once per habit/milestone. Streaks use the tested schedule/history rules. Recovered
  parent habits do not receive retrospective streak bonuses.
- Completed focus sessions: **2 XP per whole minute, capped at 120 per session**.
  Breaks, partial sessions and recovered history do not earn XP. Analytics still
  includes actual saved partial focus time, independently of rewards.
- Daily challenges: **30 XP for 3 distinct tasks**, **20 XP for 3 habit occurrences**,
  **25 XP for 25 completed focus minutes**. Each challenge is keyed by activity
  date and can be earned once. Known historical dates can qualify retrospectively.
- Level N begins at **100 × (N−1)² XP**: levels 1/2/3/4/5 begin at 0/100/400/900/1600.
  The progress bar stays below 100% until the next threshold is reached.

Rewards already earned remain after undo/deletion. If later task identity links
prove that two previously separate awards represented one task, duplicate points
are suppressed, retained for inspection and related challenges are recalculated.
Achievements are derived from eligible ledger totals, not fake unlock dates:
first/10/50 tasks, first/30 habit occurrences, a verified streak, first focus,
120 completed focus minutes and level 5.

This is personal encouragement, not an anti-cheat system or transferable currency.
Changing the device clock can affect local dates. No global rankings or shared
achievement service are implemented.

## Evidence and history limits

The observer is mounted per authenticated account, refreshes when task/focus
signals change, listens to habit/personal/progress broadcasts and refreshes on
focus/visibility or every 30 seconds. Refresh activity requests an explicit review.

Source reads inspect local task/metadata/alias/recovery records, habit/history and
focus sessions. Journal content and calendar event notes are not used. All source
records are account-scoped. The observer never rewrites source records or queues.

One additive change to the existing task writer records `task_id` and `completed`
on **new activity entries**, in the same task transaction and backup checkpoint.
This retains proof of a new local completion even if immediately reopened/deleted
before the observer runs. Existing activity entries are not rewritten; task DB
version remains 6. Existing cloud payloads do not include activity metadata.

Historical tasks with no valid completion date are credited as known completed
tasks but remain **undated**. Their first reward date is not invented. Undated
history stays outside daily charts/challenges. Old already-deleted tasks lacking
identity-bearing activity cannot be reconstructed reliably. Once completion has
been observed, its first known date is retained through later reopen/recomplete.
Reports describe records available on this device, not a complete server audit.

## Insights

- Rolling **7-day, 30-day and 90-day** reports, ending today in device-local dates.
  These are rolling windows, not calendar-month/week accounting periods.
- Daily bars for first recorded task completions, current habit completions and
  saved focus minutes. A keyboard-accessible report table exposes exact values.
- Habit consistency uses current active habits, historical schedule versions and
  active completion history, Monday-independent over the selected date range.
  Undo and habit deletion can change this metric. Recovered active habits are
  current routines, while recovered history earns no new XP.
- Focus totals include saved partial focus time; completed-session counts exclude
  breaks and recovered copies. Time is grouped by the local end/completion date.
- Current completed/pending/overdue task states are shown separately from earned
  rewards. Undated task completions are identified rather than plotted today.
- CSV and JSON exports contain aggregate daily rows, range and summary totals;
  no task titles, journal text or event notes are exported in reports.

## Storage, failure handling and recovery

New IndexedDB **myspace-progress**, version 1, contains `awards`, `bindings` and
`backups`. Account-specific identity bindings map task aliases to one reward.
New awards/links, deduplication corrections and challenge changes commit in one
strict transaction, preceded by a full owner-scoped ledger/link checkpoint.
An unchanged refresh writes no checkpoint. Old checkpoints are immutable.

A progress checkpoint/storage failure aborts progress changes. Existing task,
habit and focus mutations are independent and remain committed. The progress
page shows the error/last successful review and allows retry. Retained activity
can be reconciled after storage becomes available.

Choose **Progress backups**, then **Save progress checkpoint** to capture the
current ledger. Select a checkpoint to inspect rewards and identity links.
**Merge missing progress** restores missing identities, keeps existing progress
and deduplicates aliases. Repeating a merge does not award a second copy. Missing
bindings can be repaired, and known historical awards can be recovered even when
source records are no longer available. Recovery does not replay task/habit/focus
operations or reset existing records.

**Export progress JSON** exports the selected immutable checkpoint. Keep exports
outside this browser/Electron profile: clearing storage or device loss can remove
both the ledger and checkpoints. Automatic JSON import, retention pruning and
cloud progress backup are not implemented. Existing task/habit, calendar and
personal backup panels remain separate.

## Files

- `src/lib/progress.js`: evidence rules, levels, badges, challenges, reports/CSV.
- `src/lib/progressStore.js`: scoped source collection, ledger/link reconciliation,
  alias correction, strict checkpoints and merge recovery.
- `src/hooks/useProgress.js`: account-safe background observation and UI operations.
- `src/components/progress/ProgressPage.jsx`, `ProgressPage.css`: shared pages/themes.
- `Achievements.jsx`, `Analytics.jsx`: real totals, badges, challenges, charts/table,
  aggregate exports and current task overview.
- `ProgressBackups.jsx`, `ProgressRules.jsx`: inspect/export/merge and visible policy.
- `src/lib/db.js`: two additive fields on new local task activity entries.
- `src/App.jsx`, `src/components/sidebar/Sidebar.jsx`: authenticated observation/navigation.
- `tests/progress.test.js`, `tests/ui.cjs`: logic, preservation and browser verification.

## Verification

Logic tests cover thresholds, undated/future/recovered evidence, quantity snapshots,
streak milestones, daily reports/challenges, concurrent observations, undo/recomplete,
rapid deletion, alias merges, source/queue preservation, repeated merge recovery,
missing identity links/history, account ownership and quota rollback/retry.

The browser suite uses mock Supabase and an isolated browser partition. It checks
actual task-driven XP, repeat-completion deduplication, backup merge, badge states,
report data/table/downloads, empty-account isolation and responsive light/dark
layouts while retaining all prior authentication/task/habit/calendar/personal tests.
Logic checks and PWA/Electron smoke checks do not constitute a live cloud audit or
Windows installer certification. The inherited nonblocking bundle-size warning
remains; no dependencies, Supabase changes or Git push were introduced.
