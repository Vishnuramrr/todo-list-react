# Phase 6: local Personal Workspace and Notifications

Projects and Notifications are enabled in the existing sidebar. A bell button
shows the account's actual unread reminder count. All new records remain local.
No Supabase tables, migrations, storage uploads, push service or Git push are part
of this implementation. Existing task/habit/calendar/personal/progress stores and
their versions, theme preferences and task cloud serialization are unchanged.

## Personal Workspace

- Create multiple projects, edit descriptions and multiline notes, set an area
  and status (active/on hold/done), and filter projects by area.
- Explicit task links are stored on the local project, not inside cloud tasks.
  Local-to-cloud task aliases and recorded remote IDs resolve links after sync.
  Existing task project labels can optionally be included as a dynamic local view.
  Project progress uses actual current linked task completion states.
- Create tasks in My Tasks, then link them using Edit project. Manage tasks opens
  the existing task manager. Clicking a linked task opens its existing task editor;
  explicitly saving task edits retains the task's normal sync behavior.
- Missing task references remain preserved and are identified. Removing a project
  never deletes or modifies its tasks. Project status is independent of task state.
- Existing active project names are unique per account (case-insensitive). Editor
  revisions reject overwriting a newer project. Dirty project editors ask before
  discard and request the browser's unsaved-change prompt on reload where supported.
- Attachments are device-only binary blobs, up to 2 MB per file, 10 active files
  per project and 40 retained assets per account. Downloads are explicit and are
  not opened or rendered inline by MySpace.

New IndexedDB **myspace-workspace**, version 1, has `projects`, `files`, `assets`,
`backups` and `restores`. Every mutation checkpoints owned project/file metadata
in the same strict transaction. Asset bytes are immutable, referenced rather than
duplicated in every checkpoint. Removed projects/files are archived, and assets
are retained so earlier checkpoints remain recoverable. There is no automatic
purging to reclaim quota; the retained-asset cap includes removed files.

In **Workspace backups**, save a current checkpoint, then select one to inspect
notes and counts. Restore adds new project/file identities and reuses the owner's
retained immutable assets. Existing projects and original tasks stay unchanged.
The restore marker commits with the copies, and repeating a restore is blocked.
Names receive an available recovered suffix. Portable workspace JSON exports
include attachment bytes as base64, not empty JSON representations of Blob objects.
Automatic external JSON import is not implemented.

## Notification centre and reminder rules

Reminders default **off** per account. In Notifications, enable in-app reminders,
choose categories/time and save preferences. These preferences are separate from
Phase 2 theme/companion settings.

- Tasks: pending tasks due today and overdue tasks, at the chosen local daily
  time. Overdue reminders count once per task/deadline/day. Task aliases prevent
  repeating a reminder solely because sync changed its ID.
- Habits: scheduled, unfinished occurrences at the chosen daily time. Saved
  quantity targets, completion state and schedule history use the tested Habit
  foundation; ambiguous duplicate history is not treated as an unfinished habit.
- Events: at start time or 15/30/60 minutes beforehand; all-day events use the
  chosen daily time on their start date. Continued multi-day events are not
  re-alerted every day. Changing a start time can create a new reminder occurrence.
- Focus/breaks: completed sessions timestamped after reminders were enabled.
  Recovered sessions and older completions are excluded.

The scheduler checks on task/focus signals, relevant local broadcasts,
focus/visibility and roughly every 30 seconds while the app is open. Check
reminders requests a sweep. Relevant missed items from the last 24 hours can be
caught up; task/habit daily reminders use the current day. Timing uses the device's
local clock/timezone. Throttling, sleep and clock changes can delay reminders.
No reliable execution after the browser/Electron app is fully closed is claimed.

The inbox supports unread/all/dismissed views, mark read, mark all read, dismiss
and opening the appropriate existing module. Entries are historical reminders;
marking a task complete later does not erase its earlier inbox message.

## Browser notification consent and delivery limits

Browser permission is requested **only** by the explicit Allow browser notifications
button. Saving preferences, login, polling and recovery never request permission.
Also show browser notifications is a separate per-account opt-in. Default system
messages are generic; reminder titles appear only if previews are explicitly enabled.

When permission is granted and browser delivery is enabled, the existing active
service-worker registration's `showNotification` is used if available. Otherwise
the Notification constructor is used. The PWA service worker/configuration is not
modified, no push subscription is created, and the app uses no notification server.
Browser/OS permissions, focus policies and platform support can still prevent
display. In-app reminders remain available when browser delivery fails.

A durable attempt is claimed before calling the browser API. Concurrent tabs
cannot claim the same reminder twice. Receipts acknowledge only their exact
attempt token. **Accepted** means the API call returned successfully; it is not
proof the OS displayed it or the user saw it. Failed/cancelled attempts can be
retried explicitly; they are not automatically replayed. A crash between claim
and API call can leave an uncertain attempting receipt and a missed system alert:
at-most-once attempts favor avoiding duplicates over guaranteed delivery.

Visible notifications created by this app are closed on account switch/logout or
when browser reminders are disabled, where the browser exposes that control.
Already-in-flight OS behavior remains best-effort. Constructor notifications can
focus the current window on click; custom service-worker notification-click routing
is not added. Use the inbox to open the corresponding module.

## Notification preservation and recovery

New IndexedDB **myspace-notifications**, version 1, has `preferences`, `inbox`,
`deliveries` and `backups`. New inbox records, alias corrections, preferences and
read/dismiss/delivery changes are checkpointed before the write in strict
transactions. Quota failures abort those changes; other modules remain independent.
An unchanged reminder sweep does not generate a checkpoint.

Notification backups let users inspect reminders, preferences and receipt records
and export owner-scoped JSON. Restore merges only missing inbox identities as
**read, historical** records. Current inbox records and preferences stay unchanged;
browser permission, enabled state and delivery receipts are not replayed. New
genuinely due items can still arrive normally during a recovery operation.

All local databases/checkpoints share the browser/Electron profile's lifetime.
Clearing site data or device loss can remove data and checkpoints together. Export
outside that profile. There is no automatic retention pruning or external JSON
import. Existing task/habit Local backups, Event backups, Personal backups and
Progress backups retain their separate working flows.

## Files

- `src/lib/workspace.js`, `workspaceStore.js`: project validation, alias-aware task
  views, strict storage, immutable attachment assets, export and copy recovery.
- `src/lib/taskLinks.js`: account-scoped read-only task alias collection.
- `src/hooks/useWorkspace.js`: owner-safe project state and revisions.
- `src/components/workspace/WorkspacePage.jsx`, `ProjectEditor.jsx`,
  `WorkspaceBackups.jsx`: projects, notes, task links, attachments and recovery UI.
- `src/lib/notifications.js`, `notificationStore.js`: scheduling, preferences,
  inbox identity deduplication, delivery claims/receipts and read-history recovery.
- `src/lib/browserReminders.js`: consent request, optional browser delivery and cleanup.
- `src/hooks/useNotifications.js`: account-scoped scheduler and mutation handling.
- `src/components/notifications/NotificationsPage.jsx`, `NotificationBackups.jsx`:
  opt-in settings, permission state, inbox and checkpoint controls.
- `src/styles/phase6.css`: theme tokens, project layouts and mobile inbox-first view.
- `src/App.jsx`, `src/components/sidebar/Sidebar.jsx`, `src/components/ui/Icon.jsx`:
  authenticated navigation, unread bell and professional icon.
- `tests/phase6.test.js`, `tests/browser-reminders.test.js`, `tests/ui.cjs`: new logic/browser coverage and bounded
  screenshot capture retries for transient Electron compositor failures.

## Verification scope

Logic checks include project validation/ownership/revisions, name collisions,
alias/label task links, attachment size/count limits, immutable byte preservation,
portable export, recovery/rollback, reminder scheduling, duplicate sweeps, browser
claim races, stale receipt tokens, missing-history recovery, preference revisions,
quota failures and exact preservation of all source data/database versions.

Browser checks use isolated mock Supabase and a mocked Notification API. They
exercise actual project/task/attachment flows, stale notes, recovery, opt-in and
permission requests, generic previews, repeat-delivery prevention, read/dismiss,
account cleanup and 320–1280px light/dark layouts. They never show real system
notifications or request actual OS permission. PWA generation and Electron
production loading are separate checks. Real OS notification behavior and Windows
installer behavior require manual platform testing; the inherited nonblocking
bundle-size warning remains.
