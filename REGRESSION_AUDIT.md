# MySpace regression audit

The current supported UI was tested with synthetic accounts and isolated browser storage. No live Supabase writes, production account sign-ins, environment-file edits, commits, pushes or deployments were performed.

## Result

- `npm test`: **249 passed, 0 failed**.
- `npm run test:ui`: **10 of 10 current UI suites passed**.
- `npm run build`: **passed**, including PWA service-worker generation. The existing large JavaScript chunk warning remains.
- These results do not establish that the application has no bugs. The previously confirmed calendar reminder gap is fixed as described below; the verification limits still apply.

## Fixed: calendar event reminders

Events now have their own opt-in notification preferences in the existing event editor. The removed Notifications settings page has not been restored.

- New events default to **No reminder**. Choosing **At event start** or a lead time explicitly opts that event into in-app reminders. The editor saves `reminderDelivery` with the event in the existing checkpointed calendar store; no database version or Supabase migration is needed.
- **Also notify on this device** requests browser permission only after the user checks it. Title previews have their own optional checkbox and default to off.
- Existing legacy/global-disabled preferences remain respected. Legacy records are not rewritten or silently enabled. For an existing event, edit it, choose an explicit reminder and save to use event-local notification preferences. Legacy inherited reminders continue to follow saved global settings.
- Explicit event reminders use the existing owner-scoped inbox, stable occurrence identity, deduplicated browser claims and delivery receipts. Repeated checks cannot repeatedly notify for the same occurrence.
- Dispatch rechecks the live event and current privacy/notification choices. Turning the event reminder off, archiving/deleting the event, or withdrawing device delivery prevents a pending browser claim.
- Permission denial and OS delivery exceptions leave event saving and in-app alerts functional. Failed browser attempts are recorded and are not automatically retried on every sweep. The in-app alert can be dismissed or used to open Smart Calendar.
- A refresh race was also fixed: changes arriving during an active reminder sweep schedule a follow-up sweep rather than being discarded until the next poll.
- Notification preference checkbox changes compare by value for unsaved-draft protection, so reverting a checkbox does not create a false dirty draft.

### Final verification after this fix

- `npm test`: **249 passed, 0 failed** (including four new event reminder tests).
- `npm run test:ui`: **10/10 passed**, recorded in `test-results/current-ui-regression.json`.
- `npm run build`: **passed**, including service-worker generation. Existing bundle-size warning remains.
- New unit coverage: configured lead/start/all-day times; no early alerts; disabled/archived/inherited settings; device opt-in and title privacy; ownership; OS delivery exception; preserved event/in-app records; duplicate suppression; disabling before retry.
- Calendar UI coverage: blocked notification permission does not prevent creation/editing; an explicit due event generates a dismissible in-app alert with global notifications off. Full existing event CRUD, planner, recovery and account-isolation checks also pass.
- Habit reminder, task, Projects, Journal, Focus, Preferences, PWA and Electron regressions remain passing.

### Files changed for the fix

- `src/components/calendar/EventEditor.jsx`: event-local delivery/privacy controls, default-off new events, permission handling and draft comparison.
- `src/lib/calendar.js`: validate and retain per-event notification preferences.
- `src/lib/notifications.js`: explicit event scheduling independent of hidden legacy settings, while preserving disabled/inherited behavior.
- `src/lib/notificationStore.js`: live event ownership/preferences checks before delivery and existing deduplicated claims.
- `src/hooks/useNotifications.js`: event delivery integration, fresh privacy checks and follow-up sweeps.
- `src/components/habits/HabitReminderAlert.jsx` and `src/App.jsx`: reuse the existing reminder alert for events, correct Calendar navigation and device-delivery fallback.
- `src/lib/locales/hiRemaining.js`: Hindi support for new delivery feedback.
- `tests/event-reminders.test.js`: new scheduling/delivery/disabled-state regressions.
- `tests/smart-calendar.cjs`: updated default-off draft check and added blocked-permission/in-app reminder tests.
- `REGRESSION_AUDIT.md`: this fix and final results.

### Delivery limits

Reminders are checked while MySpace runs (approximately every 30 seconds), on return/focus and after relevant saved changes. Browser throttling can delay checks. App-shutdown delivery is not implemented or guaranteed. Actual OS notification presentation is outside app control; permission/OS failures were simulated rather than claiming real OS delivery. No live Supabase configuration or data was changed, and no commits, pushes or deployments were made.

## Executed browser suites

| Suite | Verified behavior |
| --- | --- |
| auth-ui | Synthetic sign-in/signup, invalid credentials, network-error guidance, recovery/reset, password visibility, themes, Hindi, small screens and reduced motion. |
| startup | Missing/malformed configuration recovery, blocked-storage handling, preserved tasks/queue/checkpoints and no external requests. |
| dashboard | Task-based statistics, task completion and progress updates, reload persistence, removed customization controls, empty/new-account state and responsive layout. |
| current-workflows | Task create/edit/complete/duplicate/delete with confirmation; offline queue and reload; reconnect with advanced details synchronized to the fake cloud; Projects dates, task links, notes, attachments, deletion/recovery and ownership. |
| preferences-layout | Larger task typography; Preferences save/discard/reload; local theme storage; Focus controls; compact habits; reminder modes, intervals, Custom times, permission opt-in, simulated browser delivery/dismissal; responsive layouts and preserved task data. |
| journal | Create/edit/delete, date/search/mood filters, Hindi mood labels, draft protection, plain-text rendering, restore-as-copy, account isolation and preserved paused timer. |
| focus-room | Preset/custom durations, Classic/Digital dropdown, timer persistence/accuracy, pause/resume, reload, completion, reset cancellation, partial sessions, recovery APIs, Hindi and ownership. |
| smart-calendar | Event create/edit/delete, selected-day task creation, confirmed deletion, recovery APIs, month/week/day navigation, filtered conflict calculations, Plan My Day drafts/saves/links/recovery, Hindi and ownership. |
| packaged | Production assets load using file URLs with Electron context isolation and Node integration disabled; PWA manifest/icons/service worker exist. |
| pwa-update | Real second service worker, update notice/dismissal, multiple clients, no forced reload, offline reopening and preserved IndexedDB task. |

Detailed current UI results are in `test-results/current-ui-regression.json`.

## Changes made during this audit

The original audit changed only testing; the later reminder fix changed the application files listed above. Original test maintenance for the requested UI removals included:

- `package.json`: `npm run test:ui` now runs the current supported regression suite.
- `tests/run-current-ui.cjs`: new sequential runner with timeouts, output validation, failure exit codes and a JSON result artifact.
- `tests/current-workflows.cjs`: new current-UI task and Projects regression.
- `tests/dashboard.cjs`: replaced obsolete drag/customization tests with checks for the simplified dashboard.
- `tests/journal.cjs`: updated mood names; recovery tested through existing APIs because its panel was removed.
- `tests/focus-room.cjs`: updated for removed controls and the style dropdown; recovery tested through existing APIs; repaired test-only clock setup after reload.
- `tests/smart-calendar.cjs`: updated for removed tools and empty planner panel; waits for requested planning date; recovery tested through existing APIs.
- `tests/preferences-layout.cjs`: reliable runner lifecycle; included in the current suite.
- Modified Electron runners stay alive until cleanup/assertions set their final exit code. Previously some failures could end with process exit code 0 when the last window closed.
- Vite-based current tests use `envDir: false`, local fixture services and blocked external requests. Test data is isolated from the user's actual browser profile.

## Limits and remaining observations

- Live Supabase login, reset-email delivery, live cloud synchronization and live two-account RLS isolation were not tested here. Authentication/cloud flows in these checks use a fake service. Existing unit tests exercise synchronization baselines, retries, conflicts and exact acknowledgements locally.
- Browser notification delivery was simulated. Real OS permission/presentation, mobile OS behavior and delivery after shutdown were not proved. Timed checks occur while the app runs or returns; this is not an always-on background scheduling service.
- Electron asset loading was tested; a Windows installer was not generated, installed or upgraded.
- PWA service-worker behavior was tested in Electron Chromium on loopback; installation through each browser's native installation UI was not tested.
- Keyboard/focus, Hindi, reduced-motion and responsive checks cover selected flows, not a formal screen-reader/accessibility certification.
- Removed Insights/Achievements/Companion standalone UI tests remain historical. Their old individual package scripts are not proof of current UI support; use the updated `npm run test:ui` command.
- The production bundle is about 1 MB before compression. This is a performance warning rather than a failed build; code splitting could be reviewed separately.

## Verification before GitHub main update

The latest local project passed the complete JavaScript unit suite (251 tests), all 10 current UI suites, and the production/PWA build. The Python reporting tool passed 20 tests using `python -m unittest discover -s tests` from `server/`. The repository-root Python invocation is not supported because the tool modules are scoped to `server/`. No live database changes were made.
