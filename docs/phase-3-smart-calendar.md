# Smart Calendar: local events and combined schedule

The sidebar calendar is now **Smart Calendar**. The Task Manager retains its
existing task-only calendar, filters and drag behavior. Authentication, task
sync, habit persistence, task/habit backups and preference storage are unchanged.

## Behavior

- Month, week and day views share a selected date. Weeks begin on Monday.
  Previous/next, Today and Go to date navigate across dates and years; month
  navigation clamps dates at month end.
- Task deadlines come from the existing task store. Drag a task to reschedule
  it, or change its deadline in the selected-day agenda and choose Save date.
  These actions use the existing task save/validation/outbox path. Invalid date
  ranges are rejected without changing the task. Undated tasks remain in My Tasks.
- Scheduled habits use the existing versioned daily/weekday rules and completion
  snapshots. The calendar does not move, complete or otherwise modify habits.
  Open Habits leads to the tested Habits page. Habit data stays local-only.
- All-day, timed and multi-day events can be created, edited and deleted.
  Multi-day end dates are inclusive. Timed events require an end after the start.
  Notes are plain text. Times use device-local wall-clock dates/times; no timezone
  conversion, external calendar integration, recurrence or reminders are included.
- Filters hide/show tasks, habits and events. A selected day's agenda exposes all
  entries when month cells truncate them. Next 7 days uses today through today+6
  and excludes completed tasks/habits. Events are plans without a completion flag.
- Invalid habit records remain preserved and are reported for review. Source
  loading/errors are visible; failed event reads are not a successful empty load.

## Event storage and recovery

Local events use separate IndexedDB **myspace-calendar**, version 1, with
`events`, `backups` and `restores` stores. This avoids any version change to
**daily-task-manager** or **myspace-preferences**. All records are account-owned;
all reads, updates, deletes, exports and restores check ownership. This is local
app isolation, not server access control or encryption of browser storage.

Every write first captures the owner's full event state, including archived
records. Checkpoint and mutations share one strict transaction. Quota or later
write failures abort both. Existing event revisions must match on edit/delete;
an obsolete editor cannot overwrite a newer event. Deleted records are archived,
not physically removed. No automatic pruning is implemented.

In Smart Calendar, choose **Event backups**, save a current checkpoint if needed,
then select a checkpoint to inspect titles, dates, notes and archived status.
**Restore events as new copies** creates fresh IDs for the active records in that
checkpoint. Current events remain unchanged; archived records remain inspectable
and exportable. The restore marker and copies commit atomically. Restoring the
same checkpoint twice is blocked. **Export event JSON** produces a portable
owner-scoped record; automatic import is not implemented.

Task/habit recovery still lives in the existing **Local backups** panel. Event
checkpoints are explicitly separate. Clearing browser/Electron site data or losing
the device can remove events and checkpoints together; export outside that profile.
Events have no Supabase tables, network worker or cloud queue in this phase.

## Files

- `src/lib/calendar.js`: date ranges, navigation, event validation, combined schedule.
- `src/lib/calendarStore.js`: isolated event persistence, checkpoints and copy recovery.
- `src/hooks/useCalendarEvents.js`: owner-scoped reads, revision-based mutations,
  late-read protection and cross-window/focus refresh.
- `src/components/calendar/SmartCalendar.jsx` and `SmartCalendar.css`: page and theme-aware layouts.
- `CalendarGrid.jsx`, `CalendarAgenda.jsx`: views, full day agenda and task rescheduling.
- `EventEditor.jsx`, `EventBackups.jsx`: validated event CRUD and inspectable recovery.
- `src/App.jsx`, `src/components/sidebar/Sidebar.jsx`: authenticated navigation.
- `tests/calendar.test.js`, `tests/ui.cjs`: logic, preservation and browser checks.

## Verification scope

Logic tests cover calendar boundaries, leap years, event dates/times, habit
scheduling, owner/revision checks, archival, immutable recovery, quota/partial
recovery rollback and an exact comparison of all pre-existing task/habit stores.
Browser tests use an isolated mock backend and temporary browser partition. They
exercise the real page, event forms, stale editors, task rescheduling, source
filters, recovery, account isolation and responsive layouts. Existing task,
authentication, habit and theme tests remain in the suite. Build/PWA generation
and Electron file-loading checks are separate from live service or installer tests.

No Supabase changes or Git push are part of this implementation.
