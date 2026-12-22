# Architecture and implementation map

## Inspection before implementation

The existing app used state-based navigation with no routing dependency. App.jsx
owned session checks, all auth forms/handlers, task loading/mutations, sync,
filters, the task UI, and workspace layout. Sidebar and Dashboard were separate
components. Tasks used Supabase Authentication and a user-filtered tasks table.
IndexedDB v3 stored tasks, a coalesced outbox, and local-to-cloud aliases. Sync
already persisted retry IDs but did not protect existing rows against newer
cloud edits. The PWA used relative Vite assets and auto-updating Workbox caching.
Electron used isolated BrowserWindow rendering with Node integration disabled,
loading Vite in development and dist/index.html in the package.

Reusable functionality: account flows, task ownership filters, local caching,
outbox coalescing, retry identities, alias handling, responsive navigation,
real task statistics, PWA setup, and the desktop entrypoint.

Missing Phase 1 pieces: modular task logic, rich task editor, duplicate,
metadata/checklists/recurrence, sorting and advanced filters, board/calendar,
upcoming deadlines, local activity, configurable widgets, consistent design
variables/icons, and cloud conflict handling.

The initial OpenAPI schema request returned 401 because that endpoint requires
an admin key. Follow-up checks confirmed that the frontend publishable key works
with Auth and the basic task API. Read-only column probes confirmed that the
optional `details` and `updated_at` fields were missing before migration.
Use `npm run check:supabase` for application endpoint checks instead of OpenAPI.

## Current structure

- `src/App.jsx`: composition, navigation, global editor/dialogs and theme toggle.
- `src/hooks/useAuth.js`: existing Supabase authentication/session calls.
- `src/components/auth/AuthScreen.jsx`: existing auth screens, extracted.
- `src/hooks/useTasks.js`: user-scoped loading, serialized local mutations,
  recurring task creation, connectivity, synchronization and conflict choices.
- `src/lib/db.js`: IndexedDB transactions, aliases, snapshots and activity.
- `src/lib/sync.js`: retry-safe inserts and guarded updates/deletes.
- `src/lib/tasks.js`: validation, metadata normalization, filters and recurrence.
- `src/lib/dashboard.js`: actual date-aware task metrics.
- `src/components/tasks/`: TaskManager, TaskCard, TaskEditor, TaskCalendar.
- `src/components/dashboard/`: dashboard widgets and their layout.
- `src/components/sidebar/`: navigation and actual user information.
- `src/components/ui/`: reusable SVG icons and accessible native dialogs.
- `src/hooks/useUserPreference.js`: per-user device preferences.
- `src/styles/tokens.css`: shared light/dark palette and design values.
- `src/styles/workspace.css`: workspace, task views, forms and responsive rules.
- `src/App.css`: global and authentication styling.
- `supabase/inspect.sql`: read-only schema/policy/index inventory.
- `supabase/migrations/`: reviewed, manually applied optional task extension.
- `tests/`: logic, UI fixtures and packaged production smoke tests.

Navigation remains state-based deliberately: adding a router is unnecessary for
these pages and would require additional file:// and PWA fallback handling.
Supabase auth calls, project identity, IndexedDB name, Electron isolation,
relative assets, and the existing Git branch were retained.

## Safe next phases

1. Phase 1: dashboard/task interface and offline task capabilities. The approved
   migration and live advanced-field sync are verified (see
   `live-cloud-verification.md`). Timestamp/stale-write and SQL role/JWT isolation
   tests passed. Validate two actual account sessions before claiming complete
   authentication-to-RLS isolation coverage.
2. Phase 2: companion personalization, Theme Studio, profile/preferences schema,
   and synchronized preferences. Do not duplicate equivalent existing tables.
3. Phase 3: habit/completion records, calendar events, recurrence schedules and
   event permissions; extend the outbox only after those schemas are reviewed.
4. Phase 4: focus sessions and journal with owned records and offline support.
5. Phase 5: persisted completion events, XP/achievement rules, and analytics from
   recorded history. Never infer historical performance from current booleans.
6. Phase 6: managed project records/relationships, attachments with storage
   policies, and notification preferences/delivery infrastructure.
7. Phase 7: shared workspace membership/roles, invitations, assignments/comments,
   then rule-based planner workflows backed by real permissions and data.

Future work must preserve ownership and migration paths and include real backend
validation. Disabled navigation is an explicit roadmap, not implemented modules.
