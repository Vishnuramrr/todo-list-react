# Phase 4: Focus Room and Daily Journal

Both modules are enabled in the sidebar and local-only. No Supabase tables,
API calls, cloud queues or migrations are added. Existing authentication, task
sync, habit/event storage, backups, themes, PWA and Electron remain separate.

## Focus Room

- Focus, short break and long break sessions; durations and daily focus target
  are saved per account. Whole-minute ranges: focus 1–180, short 1–60, long 1–120,
  target 1–1440. Save preferences before starting; active runs keep their duration.
- Start, pause, resume and confirmed end. An ended run saves elapsed time as a
  partial session without counting as a completed Pomodoro.
- A saved finish timestamp drives the running countdown, so navigation, reloads
  and background tab throttling do not reset it. Paused time is excluded. Clock
  changes on the device can affect running countdowns; this is a wall-clock timer,
  not a measurement of attention or activity while the app is closed.
- Completion is reconciled when the app is open/returns. An expired run completes
  before a late Pause/End. History identity equals its run ID, and strict
  transactions prevent duplicate completion across windows or retries. Breaks
  never increment focus-cycle totals. Breaks and focus sessions start explicitly;
  there is no automatic unattended chain of sessions.
- Session history includes focus and breaks, completed and partial runs. Daily
  focus minutes sum recorded focus elapsed time (floor to whole minutes) on the
  local completion/end date. Breaks and recovered historical copies are excluded.
  History shows the latest 30 records; exports retain all saved records.
- Quiet view hides the sidebar and secondary focus panels until Exit quiet view.
  A return-to-focus banner exposes a running/paused session on other pages.
- Optional soft noise uses local Web Audio and starts only after a user action.
  It stops on pause/completion, leaving Focus Room or switching accounts. Volume
  is adjustable. No audio asset download, autoplay or cloud service is used.

A timer belonging to another account remains in that account's local storage;
signing in to another account does not expose its timer/history. Returning to
the original account reconciles its saved finish time. No browser/system
notifications or background execution after app closure are claimed.

## Daily Journal

- Create multiple dated reflections/notes, edit, archive with confirmation,
  search title/content/date/mood and filter by mood. Moods are optional.
- Plain-text entries support multiline content up to 50,000 characters and
  titles up to 200 characters. Saved HTML-like text is displayed as text.
- Save is explicit. Closing a dirty editor asks whether to discard; Keep writing
  preserves the draft. Browser reload/close requests the standard unsaved-change
  prompt where supported. Workspace Ctrl K is ignored while any modal is open.
  Drafts are not automatically saved and can be lost on browser/device crashes.
- Editor revisions reject overwriting a newer entry from another window. On a
  failed mutation the hook reloads saved data, while the open editor retains its
  draft for inspection. Close/discard and reopen to edit the latest saved version.
- All reads and writes are scoped to the authenticated account ID. This is local
  application ownership isolation, not encryption of browser storage. Entries
  stay on this browser/Electron profile and are not uploaded.

## Preservation and recovery

New IndexedDB **myspace-personal**, version 1, contains `entries`, `sessions`,
`focus`, `backups` and `restores`. Existing databases are not upgraded or changed
by personal-data operations. Every write captures a full owner-scoped checkpoint
of entries, history and focus state in the same strict transaction. Storage-full
or later-write failures abort all changes; existing data remains available.
Deleted journal entries are archived, not physically removed.

Choose **Personal backups** in either module. Save a checkpoint if you want a
current snapshot, then select one to inspect entries, focus state and history.
**Restore personal records as new copies** creates new identities for active
entries and saved sessions, leaving current records unchanged. Restored focus
history is labelled recovered and excluded from totals so recovery does not
duplicate productivity credit. Active timers/settings are inspectable and
exportable but are never restarted or rolled back by recovery. The restore
marker and copies commit together; repeating a checkpoint restore is blocked.

**Export personal JSON** exports private owner-scoped records. Store the export
outside this browser profile. Clearing site data/device loss can remove data and
checkpoints together. Automatic JSON import, retention pruning, remote backup
and cross-device sync are not implemented. Task/habit **Local backups** and
calendar **Event backups** retain their existing flows.

## Changed files

- `src/lib/personal.js`: validation, countdown formatting and daily totals.
- `src/lib/personalStore.js`: isolated storage, timer state machine, journal CRUD,
  strict checkpoints and copy recovery.
- `src/hooks/usePersonal.js`: owner-safe loading, cross-window refresh, persisted
  timer reconciliation and mutation handling; mounted at App level for navigation.
- `src/components/focus/FocusRoom.jsx`, `AmbientAudio.jsx`: timer and focus UI.
- `src/components/journal/JournalPage.jsx`, `JournalEditor.jsx`: search, reading,
  mood tracking, editing, dirty-close protection and confirmed deletion.
- `src/components/personal/PersonalBackups.jsx`: inspect/export/recover.
- `src/styles/personal.css`: theme-token styles and responsive/quiet layouts.
- `src/App.jsx`, `src/components/sidebar/Sidebar.jsx`: navigation, timer banner
  and modal-aware search shortcut.
- `tests/personal.test.js`, `tests/ui.cjs`, `tests/fixtures/main.jsx`: new tests,
  offline reload fixture and asynchronous retry/renderer readiness checks.

## Verification scope

Logic tests cover duration/content validation, pause/resume accounting,
concurrent exact-once completion, late actions, partial focus credit, account
ownership, stale revisions, archival, recovery without timer restart, quota and
partial-recovery rollback, plus exact comparisons of all task/habit, calendar
and preference stores before/after Phase 4 operations.

Browser tests use mock Supabase in an isolated Electron profile. They cover
timer navigation/reload, pause/resume/finish, breaks, quiet view, journal mood
and search, literal text, unsaved drafts, stale edits, copy recovery, confirmed
deletion, account isolation and 320–1280px layouts. Existing task, habit, calendar,
authentication and theme checks remain in the suite. Sound hardware/output and
OS-level notifications are not covered by these automated checks. PWA generation
and production file loading are verified separately from Windows installer tests.

The existing nonblocking Vite bundle-size warning remains; this change does not
claim full deployment or a complete Phase 4 production certification.
