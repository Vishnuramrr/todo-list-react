# MySpace — Technical Learning Report

**Inspection date:** 1 December 2026 (Asia/Calcutta). **Location:** `D:\Week 2\todo-list-react`.

This audit uses actual source as primary evidence. Application sources are not modified, deleted, moved, renamed or refactored. Only the two requested new reports are created. No environment values, secrets, real exports or browser databases are read. No SQL, live API requests, builds, tests, commits, pushes or deployment are executed.

**Evidence labels:** implemented means present and connected in source, not freshly runtime-tested. Inspection/migration/verification means a script exists, not that it was run. Not found is limited to the inspected MySpace application/SQL/Python trees. Live state is unverified. Code presence is not proof of personal mastery.

Actual excerpts, line-by-line explanations of important operations and HTTP mappings are in [MYSPACE_PROJECT_CODE_LEARNING.md](MYSPACE_PROJECT_CODE_LEARNING.md).

## 1. Application architecture

React draws screens. Hooks coordinate actions and state. JavaScript modules validate records and calculate statistics. IndexedDB saves local changes and checkpoints; the task outbox later synchronizes through Supabase. Supabase provides managed authentication and a PostgreSQL-backed REST data API. There is no custom HTTP backend serving this app.

```text
Browser / PWA / Electron renderer
 React components → custom hooks → rules and persistence
                       ├─ IndexedDB: tasks, queues, modules, recovery
                       ├─ localStorage/sessionStorage: selected preferences
                       └─ Supabase SDK → Auth / REST data API → PostgreSQL tasks

Separate Python CLI → synthetic JSON → validate/filter/sort/count → CSV
(no React, Supabase, PostgreSQL or SQLite connection)
```

App uses activePage state, not React Router. No Redux, Next.js, Express, FastAPI, MongoDB server or ORM is implemented in these application paths. Unrelated sites/game folders and generated/third-party files do not automatically count as MySpace application technologies.

## 2. Complete technology stack

| Technology | Status | Actual location | Role |
| --- | --- | --- | --- |
| HTML / JSX | Used | [index.html:1](<D:/Week 2/todo-list-react/index.html:1>); [src/components/tasks/TaskManager.jsx:10](<D:/Week 2/todo-list-react/src/components/tasks/TaskManager.jsx:10>) | HTML page shell and JSX component UI |
| CSS3 / SVG | Used | [src/styles/tokens.css:1](<D:/Week 2/todo-list-react/src/styles/tokens.css:1>); [src/components/ui/Icon.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/Icon.jsx:1>) | Custom tokens, responsive layouts, themes, animation, SVG icons/charts; no Tailwind/Bootstrap/chart package declared |
| JavaScript / modules | Used | [src/lib/tasks.js:1](<D:/Week 2/todo-list-react/src/lib/tasks.js:1>); [src/lib/dashboard.js:1](<D:/Week 2/todo-list-react/src/lib/dashboard.js:1>) | Rules, arrays, objects, closures, async operations, data transformation |
| React 19 / React DOM | Used | [src/main.jsx:1](<D:/Week 2/todo-list-react/src/main.jsx:1>); [src/components/ui/LanguageProvider.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/LanguageProvider.jsx:1>) | Components, props, hooks, Context, createRoot, StrictMode, error boundaries |
| Vite 8 / React plugin | Used | [vite.config.js:1](<D:/Week 2/todo-list-react/vite.config.js:1>) | Development server and static frontend build |
| Supabase SDK / Auth | Used | [src/lib/supabase.js:1](<D:/Week 2/todo-list-react/src/lib/supabase.js:1>); [src/hooks/useAuth.js:62](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:62>) | Managed auth and cloud task API |
| PostgreSQL / SQL / PL/pgSQL | Targeted; live unverified | [supabase/migrations/20261111_phase1_task_details.sql:1](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:1>); [supabase/verify-task-cloud-sync.sql:1](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:1>) | Relational tasks, metadata scripts, schema guards, functions and timestamp trigger |
| REST / HTTP | Used through SDK | [src/lib/sync.js:10](<D:/Week 2/todo-list-react/src/lib/sync.js:10>) | GET/POST/PATCH/DELETE mapping verified in installed library, not captured live |
| IndexedDB / idb | Used | [src/lib/db.js:1](<D:/Week 2/todo-list-react/src/lib/db.js:1>); [src/lib/calendarStore.js:1](<D:/Week 2/todo-list-react/src/lib/calendarStore.js:1>) | Persistent local databases, transactions, indexes and recovery |
| localStorage | Used | [src/lib/viewPreferences.js:26](<D:/Week 2/todo-list-react/src/lib/viewPreferences.js:26>); [src/App.jsx:87](<D:/Week 2/todo-list-react/src/App.jsx:87>) | Owner-scoped view/layout preferences; login/legacy theme; not main task records |
| sessionStorage | Used | [src/App.jsx:58](<D:/Week 2/todo-list-react/src/App.jsx:58>); [src/hooks/useGreetingThought.js:27](<D:/Week 2/todo-list-react/src/hooks/useGreetingThought.js:27>) | Auth-screen language and greeting-quote state |
| PWA / Workbox / service workers | Configured | [vite.config.js:1](<D:/Week 2/todo-list-react/vite.config.js:1>); [src/main.jsx:1](<D:/Week 2/todo-list-react/src/main.jsx:1>) | Install manifest, asset caching and update prompts; runtime installation/offline success not retested |
| Electron / Electron Builder / NSIS | Configured | [electron/main.cjs:1](<D:/Week 2/todo-list-react/electron/main.cjs:1>); [package.json:47](<D:/Week 2/todo-list-react/package.json:47>) | Desktop window and Windows installer |
| Python standard library | Used separately | [server/task_reporting/cli.py:1](<D:/Week 2/todo-list-react/server/task_reporting/cli.py:1>); [server/task_reporting/reporting.py:1](<D:/Week 2/todo-list-react/server/task_reporting/reporting.py:1>) | dataclasses, pathlib, argparse, datetime, json, csv, io, unittest; independent reporting/exercises |
| Node.js / npm | Used | [package.json:1](<D:/Week 2/todo-list-react/package.json:1>) | Build/test/desktop tooling, scripts and lockfile; not an app API server |
| Git / GitHub | Local configuration verified | [.gitignore:1](<D:/Week 2/todo-list-react/.gitignore:1>) | Branch feature/productivity-universe; origin https://github.com/Vishnuramrr/todo-list-react.git; remote contents not inspected |
| Vercel | Reported hosting; local config unverified | No vercel.json, .vercel/project.json or .github found | dist output is deployable; current dashboard integration, production branch and deployed commit not proved |
| Testing / lint tools | Declared and test source present | [package.json:1](<D:/Week 2/todo-list-react/package.json:1>); [tests/sync.test.js:1](<D:/Week 2/todo-list-react/tests/sync.test.js:1>) | node:test/assert, fake-indexeddb, Electron UI tests; ESLint declared. Oxlint config exists without direct package/script; root eslint.config.js/mjs not found |

Declared package versions are ranges; package-lock.json records resolution. React type-definition dependencies do not make the JavaScript/JSX app TypeScript. No current build, test or lint success is claimed. The application remains AI-free; deterministic planner logic does not require an AI service.

## 3. SQL concepts actually present

| Concept | Classification | Evidence | Purpose and limits |
| --- | --- | --- | --- |
| SELECT | Explicit SQL + SDK | [supabase/inspect.sql:2](<D:/Week 2/todo-list-react/supabase/inspect.sql:2>); [src/lib/sync.js:10](<D:/Week 2/todo-list-react/src/lib/sync.js:10>) | SQL metadata reads; SDK retrieves cloud tasks |
| WHERE | Explicit SQL + SDK | [supabase/verify-task-cloud-sync.sql:66](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:66>); [src/lib/sync.js:104](<D:/Week 2/todo-list-react/src/lib/sync.js:104>) | Ownership/ID/version predicates, eq/is SDK filters |
| INSERT | Explicit verification SQL + SDK | [supabase/verify-task-cloud-sync.sql:53](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:53>); [src/lib/sync.js:94](<D:/Week 2/todo-list-react/src/lib/sync.js:94>) | Synthetic verification rows vs runtime queued task inserts |
| UPDATE | Explicit verification SQL + SDK | [supabase/verify-task-cloud-sync.sql:64](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:64>); [src/lib/sync.js:155](<D:/Week 2/todo-list-react/src/lib/sync.js:155>) | Version-guarded writes; task completion uses the same update path |
| DELETE | Explicit verification SQL + SDK | [supabase/verify-task-cloud-sync.sql:101](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:101>); [src/lib/sync.js:155](<D:/Week 2/todo-list-react/src/lib/sync.js:155>) | Isolation test vs runtime owned-task deletion |
| GROUP BY | Not found as SQL | [src/lib/progress.js:65](<D:/Week 2/todo-list-react/src/lib/progress.js:65>) | JavaScript calculates daily grouping; not a SQL GROUP BY |
| INNER JOIN | Explicit SQL: unqualified JOIN | [supabase/migrations/20261111_phase1_task_details.sql:77](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:77>); [supabase/inspect-phase7-collaboration.sql:5](<D:/Week 2/todo-list-react/supabase/inspect-phase7-collaboration.sql:5>) | Catalog relationships, not application project/task reporting |
| LEFT / RIGHT / FULL JOIN | Not found | All six SQL files searched | No outer JOIN evidence |
| COUNT | Explicit SQL + SDK exact count | [supabase/migrations/20261111_phase1_task_details.sql:93](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:93>); [src/lib/sync.js:10](<D:/Week 2/todo-list-react/src/lib/sync.js:10>) | Policy/verification counts; JS task counts separately |
| SUM / AVG / MIN / MAX aggregates | Not found as SQL | [src/lib/progress.js:69](<D:/Week 2/todo-list-react/src/lib/progress.js:69>) | JS reduce sums values; Math.min/max and SQL GREATEST are scalar operations |
| jsonb_agg / array_agg | Explicit SQL | [supabase/inspect-phase7-collaboration.sql:13](<D:/Week 2/todo-list-react/supabase/inspect-phase7-collaboration.sql:13>); [supabase/verify-task-cloud-sync.sql:166](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:166>) | Metadata JSON arrays and failed-field array |
| HAVING | Not found | Six SQL files searched | No grouped aggregate filter |
| ORDER BY | Explicit SQL + SDK | [supabase/inspect.sql:5](<D:/Week 2/todo-list-react/supabase/inspect.sql:5>); [src/lib/sync.js:11](<D:/Week 2/todo-list-react/src/lib/sync.js:11>) | Metadata ordering and stable cloud pagination |
| LIMIT | SDK; raw LIMIT not found | [src/lib/sync.js:28](<D:/Week 2/todo-list-react/src/lib/sync.js:28>); [src/hooks/useTasks.js:48](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:48>) | ID/capability probes; range pages task rows |
| DISTINCT | SELECT DISTINCT not found; comparison operator used | [supabase/migrations/20261111_phase1_task_details.sql:106](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:106>) | IS NOT DISTINCT FROM is null-safe comparison, not duplicate elimination. JS Set deduplicates tags |
| Subqueries | Explicit SQL | [supabase/migrations/20261111_phase1_task_details.sql:76](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:76>); [supabase/inspect-phase7-collaboration.sql:16](<D:/Week 2/todo-list-react/supabase/inspect-phase7-collaboration.sql:16>) | EXISTS, scalar and correlated subqueries |
| CTEs / WITH | Explicit inspection SQL | [supabase/inspect-phase7-collaboration.sql:3](<D:/Week 2/todo-list-react/supabase/inspect-phase7-collaboration.sql:3>) | WITH targets AS produces metadata report input. WITH CHECK policy wording is not a CTE |
| Window functions / OVER | Not found | Six SQL files searched | No ROW_NUMBER, RANK, DENSE_RANK or PARTITION BY query |
| Database views | No custom view definition found | System information_schema/pg views queried | Using catalog views is not implementing a CREATE VIEW |
| Primary key | Explicit validation of pre-existing key | [supabase/migrations/20261111_phase1_task_details.sql:76](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:76>) | Expected tasks.id PK and identity sequence; original CREATE TABLE absent |
| Foreign keys | No definition found; live uncertain | [supabase/verify-task-cloud-sync.sql:35](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:35>) | Verification aborts if FK exists. UUID owner column/RLS do not prove auth.users FK |
| Indexes | Explicit DDL + separate local indexes | [supabase/migrations/20261111_phase1_task_details.sql:229](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:229>); [src/lib/db.js:14](<D:/Week 2/todo-list-react/src/lib/db.js:14>) | SQL owner/deadline and owner/created B-tree indexes; local user indexes are IndexedDB |
| Constraints / defaults / identity | Explicit checks and schema DDL | [supabase/migrations/20261111_phase1_task_details.sql:59](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:59>); [supabase/migrations/20261111_phase1_task_details.sql:214](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:214>) | Expected types/nullability/PK/identity. JSON-object check is a preflight assertion, not a persisted SQL CHECK constraint |
| Transactions | Explicit SQL + IndexedDB | [supabase/migrations/20261111_phase1_task_details.sql:5](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:5>); [supabase/migrations/20261111_phase1_task_details.sql:264](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:264>); [supabase/verify-task-cloud-sync.sql:200](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:200>); [src/lib/db.js:72](<D:/Week 2/todo-list-react/src/lib/db.js:72>) | Migration BEGIN/COMMIT; verification ROLLBACK; browser transaction separate |
| RLS / policies | Explicit SQL validation; live unverified | [supabase/migrations/20261111_phase1_task_details.sql:91](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:91>); [supabase/verify-task-cloud-sync.sql:46](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:46>) | Four pre-existing owner policies checked; synthetic role/JWT tests are not actual account sign-ins |
| Stored functions / triggers | Explicit DDL | [supabase/migrations/20261111_phase1_task_details.sql:220](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:220>); [supabase/migrations/20261111_phase1_task_details.sql:226](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:226>) | Server-controlled increasing task timestamps; presence does not prove installed |

These classifications cover all six .sql files under supabase and the application task SDK. SQL in inspection/migration/verification is not necessarily a runtime feature. No scripts were executed. A keyword in a comment/string alone is not treated as a used SQL statement.

## 4. Expected schema and user ownership

The migration validates an existing public.tasks table, not its original creation. This is the expected source contract, not a live dump.

| Column | Expected type | Definition / meaning |
| --- | --- | --- |
| id | bigint / int8 | NOT NULL PK; GENERATED BY DEFAULT identity |
| user_id | uuid | NOT NULL owner ID |
| title | text | Nullable in base schema; app requires nonblank |
| priority | text | Nullable base field; migration default Medium; app validates High/Medium/Low |
| deadline | date | Optional date |
| completed | boolean | Optional base field; app normalizes status |
| created_at | timestamptz | NOT NULL creation instant |
| details | jsonb | Optional schema extension; NOT NULL DEFAULT {} |
| updated_at | timestamptz | Optional extension; NOT NULL DEFAULT now(); trigger controls writes |

Source: [supabase/migrations/20261111_phase1_task_details.sql:59](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:59>) and [supabase/migrations/20261111_phase1_task_details.sql:213](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:213>). No FOREIGN KEY to auth.users or priority CHECK is defined here. App validation and preflight checks are not database constraints.

Owner separation: Auth supplies session.user.id; tasks carry user_id; reads/writes filter user_id; expected RLS compares auth.uid() with user_id. SELECT/DELETE use USING; INSERT uses WITH CHECK; UPDATE uses both. The migration verifies existing policies rather than creating them. Local persistence uses owner indexes/keys and rejects cross-owner edits. Client filters alone are not server security.

Cloud details whitelist: status, startDate, category, project, tags, notes, subtasks and completedAt. Recurrence, revisions, aliases, queue metadata and upload witnesses stay separate. A project label in task JSON is not a relational FK to the local managed Projects module.

## 5. Authentication, API and save flow

User → AuthScreen → useAuth → Supabase Auth → session.user.id → user-scoped hooks. Code: [src/hooks/useAuth.js:62](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:62>) signup; [src/hooks/useAuth.js:77](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:77>) login; [src/hooks/useAuth.js:111](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:111>) recovery; [src/hooks/useAuth.js:148](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:148>) password update; [src/hooks/useAuth.js:178](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:178>) logout. [src/lib/authSession.js:5](<D:/Week 2/todo-list-react/src/lib/authSession.js:5>) prevents timed-out/superseded reads replacing a newer auth event. Supabase manages sessions/headers; no session values were inspected. The client supplies no custom auth-storage override. Email confirmation, token/session persistence on a specific device and delivery/redirect settings remain runtime-dependent.

REST mappings verified in installed node_modules/@supabase/postgrest-js/src/PostgrestQueryBuilder.ts: select → GET (L932), insert → POST (L1112), update → PATCH (L1590), delete → DELETE (L1749). These are SDK internals, not explicit application fetch methods. select chained to mutation requests a returned representation. SDK results include data/error and optional count; failures stop acknowledgement/reconciliation.

Creating a task follows this actual sequence:

1. React holds the editor draft and validates title/priority/dates/details.
2. saveTask assigns owner and a local-UUID identity for a new task.
3. commitTaskChanges captures a checkpoint and atomically writes the local task, metadata, activity and outbox operation.
4. React refreshes from IndexedDB immediately.
5. Online worker probes optional columns and paginates cloud rows, then reconciles without silently dropping preserved local details.
6. Inserts use stable prepared identity and durable upload witness; update/delete requests carry ID, owner and cloud version baseline.
7. Conflict stops require review. Exact uploaded-operation acknowledgement keeps newer local edits queued.
8. Reconnect, visibility and a 30-second running-app check request sync.

Evidence: [src/hooks/useTasks.js:111](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:111>), [src/hooks/useTasks.js:141](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:141>), [src/lib/db.js:69](<D:/Week 2/todo-list-react/src/lib/db.js:69>), [src/lib/db.js:203](<D:/Week 2/todo-list-react/src/lib/db.js:203>), [src/lib/sync.js:79](<D:/Week 2/todo-list-react/src/lib/sync.js:79>), [src/lib/db.js:285](<D:/Week 2/todo-list-react/src/lib/db.js:285>).

PostgreSQL and IndexedDB do not share one transaction. navigator.onLine is a hint, not a guarantee. No active task Realtime subscription was found; sync uses request/retry logic. Offline local use is not offline signup. Recovery checkpoints share device storage and can be lost when it is cleared.

## 6. Local databases and browser storage

| Database | Stored records | Source |
| --- | --- | --- |
| daily-task-manager v6 | tasks, outbox, aliases, snapshots, metadata, activity, conflicts, attempts, backups; habits/completions/queue | [src/lib/db.js:1](<D:/Week 2/todo-list-react/src/lib/db.js:1>) |
| myspace-calendar v1 | events/backups/restores | [src/lib/calendarStore.js:1](<D:/Week 2/todo-list-react/src/lib/calendarStore.js:1>) |
| myspace-planning v1 | plans/requests/backups/restores | [src/lib/planningStore.js:1](<D:/Week 2/todo-list-react/src/lib/planningStore.js:1>) |
| myspace-personal v1 | journal entries, focus state/sessions, backups/restores | [src/lib/personalStore.js:1](<D:/Week 2/todo-list-react/src/lib/personalStore.js:1>) |
| myspace-workspace v1 | projects, attachment files/assets, backups/restores | [src/lib/workspaceStore.js:1](<D:/Week 2/todo-list-react/src/lib/workspaceStore.js:1>) |
| myspace-progress v1 | awards/bindings/backups/restores | [src/lib/progressStore.js:1](<D:/Week 2/todo-list-react/src/lib/progressStore.js:1>) |
| myspace-notifications v1 | preferences/inbox/deliveries/backups | [src/lib/notificationStore.js:1](<D:/Week 2/todo-list-react/src/lib/notificationStore.js:1>) |
| myspace-preferences v1 | accounts/history/background assets/meta | [src/lib/preferenceStore.js:1](<D:/Week 2/todo-list-react/src/lib/preferenceStore.js:1>) |

localStorage stores owner-specific views/layout and login/legacy theme. sessionStorage stores auth language and greeting state; see [src/lib/viewPreferences.js:26](<D:/Week 2/todo-list-react/src/lib/viewPreferences.js:26>), [src/App.jsx:87](<D:/Week 2/todo-list-react/src/App.jsx:87>), [src/App.jsx:58](<D:/Week 2/todo-list-react/src/App.jsx:58>). Supabase also manages its own session persistence. Owner-scoped local records are not encryption or protection from a person controlling that browser profile.

## 7. Features implemented in source

| Feature | Important functions/components | Source | Status | Data boundary |
| --- | --- | --- | --- | --- |
| Authentication/recovery | useAuth; AuthScreen | [src/hooks/useAuth.js:1](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:1>) | Source implemented; delivery/live configuration unverified | Supabase Auth |
| Task add/edit/delete/complete | TaskEditor; saveTask/toggleTask/deleteTask | [src/components/tasks/TaskEditor.jsx:1](<D:/Week 2/todo-list-react/src/components/tasks/TaskEditor.jsx:1>) | Source implemented | IndexedDB + task cloud outbox |
| Priority/deadlines/subtasks/notes/tags/duplicate/recurrence | validateTask; taskDetails; duplicateTask | [src/lib/tasks.js:1](<D:/Week 2/todo-list-react/src/lib/tasks.js:1>) | Source implemented; details cloud support probed | Basic tasks cloud; allowed details conditional; recurrence local |
| Search/filters/sorting/list/board/calendar | TaskManager; filterTasks | [src/components/tasks/TaskManager.jsx:1](<D:/Week 2/todo-list-react/src/components/tasks/TaskManager.jsx:1>) | Source implemented | View calculations local; task edits sync |
| Dashboard/progress/recent activity/widget customization | Dashboard; getTaskOverview; useDashboardLayout | [src/components/dashboard/Dashboard.jsx:1](<D:/Week 2/todo-list-react/src/components/dashboard/Dashboard.jsx:1>) | Source implemented; real supplied task data | Task cloud/local; activity local; layout localStorage |
| Smart Calendar/events/reminders/ICS | SmartCalendar; saveCalendarEvent; EventEditor | [src/components/calendar/SmartCalendar.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/SmartCalendar.jsx:1>) | Source implemented | Events local; task reschedules use task sync |
| Plan My Day/capacity/conflicts/locks/saved plans/recovery | DailyPlanner; generatePlan/reflowPlan | [src/components/planning/DailyPlanner.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/DailyPlanner.jsx:1>) | Embedded in Calendar; deterministic | Local-only plans |
| Habits/quantity/streaks/schedules/history | useHabits; habitStreaks/habitDayStatus | [src/hooks/useHabits.js:1](<D:/Week 2/todo-list-react/src/hooks/useHabits.js:1>) | Source implemented; a queue store does not establish cloud sync | Local-only |
| Focus timer/styles/session history/task-project links | FocusRoom; remainingFocus | [src/components/focus/FocusRoom.jsx:1](<D:/Week 2/todo-list-react/src/components/focus/FocusRoom.jsx:1>) | Source implemented; accuracy not retested | Local-only |
| Journal/search/date filters/mood/create/edit/delete | JournalPage; journalValues | [src/components/journal/JournalPage.jsx:1](<D:/Week 2/todo-list-react/src/components/journal/JournalPage.jsx:1>) | Source implemented | Local-only |
| Projects/progress/dates/notes/task links/attachments | WorkspacePage; saveProject/projectTasks | [src/components/workspace/WorkspacePage.jsx:1](<D:/Week 2/todo-list-react/src/components/workspace/WorkspacePage.jsx:1>) | Source implemented; preserves task identities | Local projects/assets |
| XP/levels/achievements/challenges | ProgressPage; badges/progressTotals | [src/components/progress/ProgressPage.jsx:1](<D:/Week 2/todo-list-react/src/components/progress/ProgressPage.jsx:1>) | Source implemented | Local awards/progress |
| Insights/date comparisons/project/overdue reports/exports | Analytics; insightsReport | [src/components/progress/Analytics.jsx:1](<D:/Week 2/todo-list-react/src/components/progress/Analytics.jsx:1>) | JavaScript reports; observed history has coverage limits | Local calculations |
| Notifications/preferences/history | NotificationsPage; reminderCandidates/sweepNotifications | [src/components/notifications/NotificationsPage.jsx:1](<D:/Week 2/todo-list-react/src/components/notifications/NotificationsPage.jsx:1>) | In-app/browser code; shutdown delivery unverified | Local records/preferences |
| Appearance/backgrounds/saved themes/companion | PreferencesHub; ThemeStudio; CompanionStudio | [src/components/settings/PreferencesHub.jsx:1](<D:/Week 2/todo-list-react/src/components/settings/PreferencesHub.jsx:1>) | Embedded settings; optional dashboard companion | Local account-specific IDB/assets |
| English/Hindi/accessibility/draft protection | LanguageProvider; Dialog; useSettingsDraftGuard | [src/components/ui/LanguageProvider.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/LanguageProvider.jsx:1>) | Source implemented; no fresh accessibility test | Bundled translations/device motion preference |
| Offline/checkpoints/conflicts/recovery | write/reconcileTasks; module Store restore functions | [src/lib/db.js:1](<D:/Week 2/todo-list-react/src/lib/db.js:1>) | Source implemented; recovery UI varies by module | Local checkpoints; cloud tasks only |
| PWA/install/update notices | VitePWA; pwaUpdates | [vite.config.js:1](<D:/Week 2/todo-list-react/vite.config.js:1>) | Configured; not runtime verified here | Cached app assets; IDB data separately |
| Electron/Windows packaging | BrowserWindow; electron-builder | [electron/main.cjs:1](<D:/Week 2/todo-list-react/electron/main.cjs:1>) | Configured; not freshly built/tested | Desktop local profile + task API |
| Python CLI/exercises | read_tasks/filter_tasks/write_csv; exercises | [server/task_reporting/cli.py:1](<D:/Week 2/todo-list-react/server/task_reporting/cli.py:1>) | Tool implemented; practice TODOs intentionally unfinished | Synthetic/copied JSON, no database |

The code-learning document contains actual operational excerpts or entry points for these modules. Source wiring in App is the evidence, not a roadmap claim. This does not certify every edge case or current production state.

## 8. React and JavaScript concepts

| Concept | Actual location | Explanation |
| --- | --- | --- |
| Components/props/composition | [src/components/tasks/TaskManager.jsx:10](<D:/Week 2/todo-list-react/src/components/tasks/TaskManager.jsx:10>) | Inputs and callbacks compose TaskCard/TaskCalendar |
| State/useState | [src/hooks/useTasks.js:10](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:10>) | State drives rendered values |
| useEffect | [src/hooks/useTasks.js:95](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:95>) | Connectivity lifecycle and cleanup |
| useRef | [src/hooks/useTasks.js:19](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:19>) | Current owner/request survives rerenders |
| useCallback | [src/hooks/useTasks.js:27](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:27>) | Stable async refresh callback |
| useMemo/Context/custom hook | [src/components/ui/LanguageProvider.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/LanguageProvider.jsx:1>) | Memoized language value and useLanguage |
| Conditional/list rendering | [src/components/tasks/TaskManager.jsx:33](<D:/Week 2/todo-list-react/src/components/tasks/TaskManager.jsx:33>) | UI branches and map with task.id keys |
| Forms/events/error handling | [src/components/tasks/TaskEditor.jsx:36](<D:/Week 2/todo-list-react/src/components/tasks/TaskEditor.jsx:36>) | Controlled draft, submit validation, try/catch/finally |
| Error boundary | [src/components/ui/RenderBoundary.jsx:6](<D:/Week 2/todo-list-react/src/components/ui/RenderBoundary.jsx:6>) | Render-failure fallback without clearing data |
| Arrays/objects/map/filter/sort | [src/lib/tasks.js:57](<D:/Week 2/todo-list-react/src/lib/tasks.js:57>) | In-memory selection and ordering |
| reduce | [src/lib/progress.js:69](<D:/Week 2/todo-list-react/src/lib/progress.js:69>) | Sum durations/XP in JavaScript |
| find | [src/lib/db.js:226](<D:/Week 2/todo-list-react/src/lib/db.js:226>) | Find a pending operation carrying remote identity |
| Destructuring/spread | [src/lib/tasks.js:25](<D:/Week 2/todo-list-react/src/lib/tasks.js:25>) | Extract metadata and copy updated records |
| Async/await/Promise.all | [src/hooks/useTasks.js:27](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:27>) | Read independent local data concurrently |
| Closures | [src/lib/authSession.js:5](<D:/Week 2/todo-list-react/src/lib/authSession.js:5>) | Capture request version for race protection |
| Dates/JSON/validation | [src/lib/taskPersistence.js:8](<D:/Week 2/todo-list-react/src/lib/taskPersistence.js:8>) | Stable serialization and allowed data transformation |

These are JavaScript/React concepts. Array filter/reduce and Set uniqueness are not evidence of SQL WHERE/SUM/DISTINCT implementation. The separate code guide explains the important statements in context.

## 9. Week 2 comparison and extra learning

| Topic | Week 2 or extra | Used or not used | Actual project example/location |
| --- | --- | --- | --- |
| SELECT/WHERE/INSERT/UPDATE/DELETE | Week 2 | Used: SDK runtime + raw verification SQL | [src/lib/sync.js:10](<D:/Week 2/todo-list-react/src/lib/sync.js:10>); [supabase/verify-task-cloud-sync.sql:53](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:53>) |
| GROUP BY/HAVING | Week 2 | Not found in SQL | [src/lib/progress.js:65](<D:/Week 2/todo-list-react/src/lib/progress.js:65>) is JavaScript |
| INNER JOIN | Week 2 | Used in metadata SQL | [supabase/migrations/20261111_phase1_task_details.sql:77](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:77>) |
| Outer JOINs | Week 2 | Not found | No LEFT/RIGHT/FULL JOIN in SQL |
| COUNT/JSON-array aggregates | Week 2 | Used in schema/test SQL | [supabase/migrations/20261111_phase1_task_details.sql:93](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:93>); [supabase/verify-task-cloud-sync.sql:166](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:166>) |
| SUM/AVG/MIN/MAX aggregates | Week 2 | Not found as SQL | [src/lib/progress.js:69](<D:/Week 2/todo-list-react/src/lib/progress.js:69>) uses JS reduce |
| Subqueries | Week 2 | Used | [supabase/inspect-phase7-collaboration.sql:16](<D:/Week 2/todo-list-react/supabase/inspect-phase7-collaboration.sql:16>) |
| CTEs | Week 2 | Used: inspection only | [supabase/inspect-phase7-collaboration.sql:3](<D:/Week 2/todo-list-react/supabase/inspect-phase7-collaboration.sql:3>) |
| Window functions | Week 2 | Not found | No OVER/ROW_NUMBER/RANK/DENSE_RANK/PARTITION BY |
| NoSQL document database | Week 2 | No dedicated database server/driver | [src/lib/db.js:9](<D:/Week 2/todo-list-react/src/lib/db.js:9>) IndexedDB; relational PostgreSQL jsonb is not MongoDB |
| REST/HTTP methods | Week 2 | Used through SDK | [src/lib/sync.js:94](<D:/Week 2/todo-list-react/src/lib/sync.js:94>); local SDK mappings in code guide |
| Python-to-database integration | Week 2 | Not implemented | [server/task_reporting/reader.py:13](<D:/Week 2/todo-list-react/server/task_reporting/reader.py:13>) reads JSON |
| Auth/RLS/authorization | Extra | Used in source/schema checks | [supabase/migrations/20261111_phase1_task_details.sql:91](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:91>); [src/hooks/useAuth.js:18](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:18>) |
| Transactions/indexes/triggers/PLpgSQL | Extra | Used | [supabase/migrations/20261111_phase1_task_details.sql:213](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:213>); [src/lib/db.js:69](<D:/Week 2/todo-list-react/src/lib/db.js:69>) |
| Offline outbox/retries/aliases | Extra | Used | [src/lib/db.js:203](<D:/Week 2/todo-list-react/src/lib/db.js:203>); [src/lib/sync.js:79](<D:/Week 2/todo-list-react/src/lib/sync.js:79>) |
| Optimistic concurrency/exact acknowledgements | Extra | Used | [src/lib/sync.js:54](<D:/Week 2/todo-list-react/src/lib/sync.js:54>); [src/lib/db.js:285](<D:/Week 2/todo-list-react/src/lib/db.js:285>) |
| Recovery/checkpoints/versioned preferences | Extra | Used; UI varies | [src/lib/db.js:494](<D:/Week 2/todo-list-react/src/lib/db.js:494>); [src/lib/preferenceStore.js:42](<D:/Week 2/todo-list-react/src/lib/preferenceStore.js:42>) |
| React hooks/component architecture | Extra | Used | [src/hooks/useTasks.js:10](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:10>) |
| PWA/Electron/packaging | Extra | Configured | [src/main.jsx:9](<D:/Week 2/todo-list-react/src/main.jsx:9>); [electron/main.cjs:6](<D:/Week 2/todo-list-react/electron/main.cjs:6>) |
| Localization/accessibility/unsaved protection | Extra | Used | [src/hooks/useSettingsDraftGuard.js:1](<D:/Week 2/todo-list-react/src/hooks/useSettingsDraftGuard.js:1>) |
| Unit/UI tests and fixtures | Extra | Test source present; not run | [tests/sync.test.js:1](<D:/Week 2/todo-list-react/tests/sync.test.js:1>); [server/tests/test_task_reporting.py:1](<D:/Week 2/todo-list-react/server/tests/test_task_reporting.py:1>) |
| Python CLI/dataclasses/file handling | Week 1/extra practice | Used separately | [server/task_reporting/cli.py:24](<D:/Week 2/todo-list-react/server/task_reporting/cli.py:24>) |

Personal learning should be demonstrated by explaining and reproducing the code. It is accurate to describe offline-first React, SDK CRUD and schema/security SQL work. It is not accurate to claim Python database integration or production SQL window-function reporting from this code.

## 10. Structure, Git and deployment

| Important folder/file | Purpose |
| --- | --- |
| index.html | Browser document/root/module entry |
| src/main.jsx | Mount React/StrictMode/error boundary and production worker registration |
| src/App.jsx | Shared hooks, authentication gating, navigation and screen composition |
| src/components/ | Auth, tasks, dashboard, calendar/planning, habits, focus, journal, workspace, progress, settings, notifications, shared UI |
| src/hooks/ | React-facing persistence, actions, lifecycle, draft guards and preferences |
| src/lib/ | Business rules, sync, local Store modules, serialization, translation and recovery |
| src/styles/ | Tokens, responsive layout, themes, animation and module styles |
| public/ and src/assets/ | Icons/images; existence does not prove every asset is imported |
| supabase/ | Six SQL files: inspection, migration and controlled verification |
| tests/ | Node unit tests, Electron UI runners, isolated synthetic fixtures |
| server/task_reporting/ | Standard-library Python models, reader, reporting and CLI |
| server/exercises/ and server/tests/ | Workbook/starter/reference answers and Python unittest source |
| docs/ | Historical implementation notes; not current runtime evidence |
| vite.config.js | Build base and React/PWA/Workbox configuration |
| electron/main.cjs | Desktop main process |
| package.json / package-lock.json | Commands/dependencies/installer options and resolved versions |
| .gitignore / .oxlintrc.json | Ignored output/secrets and declared Oxlint rules |
| dist/ / release/ / test-results/ | Generated web build, installer artifacts and UI test output |

npm run dev starts Vite; npm run build produces dist; electron:dev coordinates Vite and Electron; dist:win builds the frontend then invokes Electron Builder. These are configured commands, not newly executed checks. Git branch is feature/productivity-universe; origin is https://github.com/Vishnuramrr/todo-list-react.git. Nothing was committed/pushed. No vercel.json, .vercel/project.json or .github directory was found. Vercel integration/deployment branch/environment values remain dashboard facts, not proved by package scripts. A React deployment does not move Supabase PostgreSQL into Vercel.

## 11. Incomplete, unused or unverified

- Live schema, RLS/trigger installation, API availability, email redirects/delivery and two-real-account isolation were not tested. SQL role/JWT simulation source is not proof of real logins.
- Local-only module cloud sync is absent; a user_id field or habit queue store does not establish delivery.
- No FastAPI, Python database driver/integration, SQLite, MongoDB, working collaboration, Google Calendar API/OAuth or active AI provider integration was found in inspected MySpace paths.
- DailyPlanner and ThemeStudio remain active components embedded in Calendar and Preferences; no separate sidebar entry is needed.
- db.phase2-backup.js appears unimported; LocalRecovery.jsx has no source import found. Task checkpoints/restore functions exist, but the old task Local backups panel is not thereby visible.
- Python practice.py has deliberate NotImplementedError exercises; reference answers are separate.
- Some early README descriptions predate implemented modules. Historical test counts are not current results. No build/test success is claimed here.
- No verified reminder delivery after app shutdown or universal PWA/Electron support is established by source review.
- Local checkpoints share the same storage failure/clearing boundary as local records.
- ESLint script/dependency exists but no root ESLint config was found; Oxlint config alone does not prove tool execution.

## 12. Recommended learning order

1. index.html → main.jsx → App: startup/navigation.
2. TaskManager → TaskEditor → tasks.js: props, state, forms, validation.
3. dashboard.js and Python reporting.py: in-memory calculations in two languages.
4. useTasks → db.js: local commit/checkpoint/outbox transaction.
5. sync.js → taskPersistence.js: SDK CRUD, HTTP response handling, payload boundaries.
6. useAuth → authSession: session identity, recovery, races.
7. inspect.sql → inspect-phase7-collaboration.sql: SELECT, WHERE, JOIN, correlated subqueries, CTE.
8. Migration/verification SQL: RLS, constraints/indexes, trigger, transactions, stale versions. Read as learning material, not instructions to run production SQL.
9. PWA/Electron and isolated test fixtures.
10. Learn missing GROUP BY/HAVING, numeric SQL aggregates, windows and Python database integration before claiming implementation.

The companion code guide contains actual excerpts, never fabricated queries labelled as project code.

## Appendix — source symbol index

This index makes important files discoverable. An exported symbol alone does not prove reachability or runtime correctness. Core wiring/legacy limits are described above.

| File | Exported components/functions or Python definitions |
|---|---|

| [src/components/auth/AuthScreen.jsx:1](<D:/Week 2/todo-list-react/src/components/auth/AuthScreen.jsx:1>) | AuthScreen (L2) |

| [src/components/auth/ConnectionSetupNotice.jsx:1](<D:/Week 2/todo-list-react/src/components/auth/ConnectionSetupNotice.jsx:1>) | ConnectionSetupNotice (L23) |

| [src/components/auth/SignOutDialog.jsx:1](<D:/Week 2/todo-list-react/src/components/auth/SignOutDialog.jsx:1>) | SignOutDialog (L5) |

| [src/components/calendar/CalendarAgenda.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/CalendarAgenda.jsx:1>) | CalendarAgenda (L19) |

| [src/components/calendar/CalendarAvailability.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/CalendarAvailability.jsx:1>) | CalendarAvailability (L6) |

| [src/components/calendar/CalendarDailyPlan.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/CalendarDailyPlan.jsx:1>) | CalendarDailyPlan (L8) |

| [src/components/calendar/CalendarDaySummary.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/CalendarDaySummary.jsx:1>) | CalendarDaySummary (L5) |

| [src/components/calendar/CalendarGrid.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/CalendarGrid.jsx:1>) | CalendarGrid (L4) |

| [src/components/calendar/EventBackups.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/EventBackups.jsx:1>) | EventBackups (L5) |

| [src/components/calendar/EventEditor.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/EventEditor.jsx:1>) | EventEditor (L7) |

| [src/components/calendar/EventOverlapPreview.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/EventOverlapPreview.jsx:1>) | EventOverlapPreview (L4) |

| [src/components/calendar/SmartCalendar.jsx:1](<D:/Week 2/todo-list-react/src/components/calendar/SmartCalendar.jsx:1>) | SmartCalendar (L20) |

| [src/components/companion/CompanionAvatar.jsx:1](<D:/Week 2/todo-list-react/src/components/companion/CompanionAvatar.jsx:1>) | CompanionAvatar (L1) |

| [src/components/companion/CompanionCard.jsx:1](<D:/Week 2/todo-list-react/src/components/companion/CompanionCard.jsx:1>) | CompanionCard (L4) |

| [src/components/companion/CompanionWidget.jsx:1](<D:/Week 2/todo-list-react/src/components/companion/CompanionWidget.jsx:1>) | CompanionWidget (L4) |

| [src/components/dashboard/Dashboard.jsx:1](<D:/Week 2/todo-list-react/src/components/dashboard/Dashboard.jsx:1>) | Dashboard (L14) |

| [src/components/dashboard/DashboardLayoutEditor.jsx:1](<D:/Week 2/todo-list-react/src/components/dashboard/DashboardLayoutEditor.jsx:1>) | DashboardLayoutEditor (L5) |

| [src/components/dashboard/DashboardWidgets.jsx:1](<D:/Week 2/todo-list-react/src/components/dashboard/DashboardWidgets.jsx:1>) | DashboardWidgets (L5) |

| [src/components/dashboard/WidgetEmptyState.jsx:1](<D:/Week 2/todo-list-react/src/components/dashboard/WidgetEmptyState.jsx:1>) | WidgetEmptyState (L2) |

| [src/components/focus/AmbientAudio.jsx:1](<D:/Week 2/todo-list-react/src/components/focus/AmbientAudio.jsx:1>) | AmbientAudio (L4) |

| [src/components/focus/FocusRoom.jsx:1](<D:/Week 2/todo-list-react/src/components/focus/FocusRoom.jsx:1>) | FocusRoom (L16) |

| [src/components/focus/FocusVisual.jsx:1](<D:/Week 2/todo-list-react/src/components/focus/FocusVisual.jsx:1>) | FocusVisual (L5) |

| [src/components/habits/HabitCard.jsx:1](<D:/Week 2/todo-list-react/src/components/habits/HabitCard.jsx:1>) | HabitCard (L7) |

| [src/components/habits/HabitEditor.jsx:1](<D:/Week 2/todo-list-react/src/components/habits/HabitEditor.jsx:1>) | HabitEditor (L8) |

| [src/components/habits/HabitHistory.jsx:1](<D:/Week 2/todo-list-react/src/components/habits/HabitHistory.jsx:1>) | HabitHistory (L8) |

| [src/components/habits/HabitsPage.jsx:1](<D:/Week 2/todo-list-react/src/components/habits/HabitsPage.jsx:1>) | HabitsPage (L11) |

| [src/components/journal/JournalEditor.jsx:1](<D:/Week 2/todo-list-react/src/components/journal/JournalEditor.jsx:1>) | JournalEditor (L7) |

| [src/components/journal/JournalPage.jsx:1](<D:/Week 2/todo-list-react/src/components/journal/JournalPage.jsx:1>) | JournalPage (L10) |

| [src/components/notifications/NotificationBackups.jsx:1](<D:/Week 2/todo-list-react/src/components/notifications/NotificationBackups.jsx:1>) | NotificationBackups (L5) |

| [src/components/notifications/NotificationsPage.jsx:1](<D:/Week 2/todo-list-react/src/components/notifications/NotificationsPage.jsx:1>) | NotificationsPage (L10) |

| [src/components/personal/PersonalBackups.jsx:1](<D:/Week 2/todo-list-react/src/components/personal/PersonalBackups.jsx:1>) | PersonalBackups (L5) |

| [src/components/planning/DailyPlanner.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/DailyPlanner.jsx:1>) | DailyPlanner (L21) |

| [src/components/planning/PlanCopyDialog.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/PlanCopyDialog.jsx:1>) | PlanCopyDialog (L6) |

| [src/components/planning/PlanEventConflicts.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/PlanEventConflicts.jsx:1>) | PlanEventConflicts (L6) |

| [src/components/planning/PlanLibrary.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/PlanLibrary.jsx:1>) | PlanLibrary (L7) |

| [src/components/planning/PlannerCapacity.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/PlannerCapacity.jsx:1>) | PlannerCapacity (L5) |

| [src/components/planning/PlannerWorkFilters.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/PlannerWorkFilters.jsx:1>) | PlannerWorkFilters (L4) |

| [src/components/planning/PlanningBackups.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/PlanningBackups.jsx:1>) | PlanningBackups (L6) |

| [src/components/planning/PlanReflowPreview.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/PlanReflowPreview.jsx:1>) | PlanReflowPreview (L6) |

| [src/components/planning/PlanSourceProgress.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/PlanSourceProgress.jsx:1>) | PlanSourceStatus (L5), PlanSourceProgress (L12) |

| [src/components/planning/PlanUnplacedWork.jsx:1](<D:/Week 2/todo-list-react/src/components/planning/PlanUnplacedWork.jsx:1>) | PlanUnplacedWork (L4) |

| [src/components/progress/AchievementCard.jsx:1](<D:/Week 2/todo-list-react/src/components/progress/AchievementCard.jsx:1>) | AchievementCard (L4) |

| [src/components/progress/Achievements.jsx:1](<D:/Week 2/todo-list-react/src/components/progress/Achievements.jsx:1>) | Achievements (L8) |

| [src/components/progress/Analytics.jsx:1](<D:/Week 2/todo-list-react/src/components/progress/Analytics.jsx:1>) | Analytics (L9) |

| [src/components/progress/InsightPanels.jsx:1](<D:/Week 2/todo-list-react/src/components/progress/InsightPanels.jsx:1>) | PeriodComparison (L4), ProjectInsights (L9), OverdueInsights (L13) |

| [src/components/progress/ProgressBackups.jsx:1](<D:/Week 2/todo-list-react/src/components/progress/ProgressBackups.jsx:1>) | ProgressBackups (L5) |

| [src/components/progress/ProgressPage.jsx:1](<D:/Week 2/todo-list-react/src/components/progress/ProgressPage.jsx:1>) | ProgressPage (L10) |

| [src/components/progress/ProgressRules.jsx:1](<D:/Week 2/todo-list-react/src/components/progress/ProgressRules.jsx:1>) | ProgressRules (L2) |

| [src/components/settings/CompanionStudio.jsx:1](<D:/Week 2/todo-list-react/src/components/settings/CompanionStudio.jsx:1>) | CompanionStudio (L9) |

| [src/components/settings/PreferencesHub.jsx:1](<D:/Week 2/todo-list-react/src/components/settings/PreferencesHub.jsx:1>) | PreferencesHub (L6) |

| [src/components/settings/PreferencesPage.jsx:1](<D:/Week 2/todo-list-react/src/components/settings/PreferencesPage.jsx:1>) | PreferencesPage (L7) |

| [src/components/settings/StorageHealth.jsx:1](<D:/Week 2/todo-list-react/src/components/settings/StorageHealth.jsx:1>) | StorageHealth (L6) |

| [src/components/settings/ThemeStudio.jsx:1](<D:/Week 2/todo-list-react/src/components/settings/ThemeStudio.jsx:1>) | ThemeStudio (L10) |

| [src/components/sidebar/Sidebar.jsx:1](<D:/Week 2/todo-list-react/src/components/sidebar/Sidebar.jsx:1>) | Sidebar (L11) |

| [src/components/tasks/LocalRecovery.jsx:1](<D:/Week 2/todo-list-react/src/components/tasks/LocalRecovery.jsx:1>) | LocalRecovery (L46) |

| [src/components/tasks/TaskCalendar.jsx:1](<D:/Week 2/todo-list-react/src/components/tasks/TaskCalendar.jsx:1>) | TaskCalendar (L6) |

| [src/components/tasks/TaskCard.jsx:1](<D:/Week 2/todo-list-react/src/components/tasks/TaskCard.jsx:1>) | TaskCard (L5) |

| [src/components/tasks/TaskEditor.jsx:1](<D:/Week 2/todo-list-react/src/components/tasks/TaskEditor.jsx:1>) | TaskEditor (L7) |

| [src/components/tasks/TaskManager.jsx:1](<D:/Week 2/todo-list-react/src/components/tasks/TaskManager.jsx:1>) | TaskManager (L10) |

| [src/components/ui/Dialog.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/Dialog.jsx:1>) | Dialog (L5), ConfirmDialog (L30) |

| [src/components/ui/Icon.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/Icon.jsx:1>) | Icon (L28) |

| [src/components/ui/LanguagePicker.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/LanguagePicker.jsx:1>) | LanguagePicker (L3) |

| [src/components/ui/LanguageProvider.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/LanguageProvider.jsx:1>) | LanguageProvider (L5) |

| [src/components/ui/PwaUpdateNotice.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/PwaUpdateNotice.jsx:1>) | PwaUpdateNotice (L6) |

| [src/components/ui/RenderBoundary.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/RenderBoundary.jsx:1>) | RenderBoundary (L6) |

| [src/components/ui/TimeWindows.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/TimeWindows.jsx:1>) | TimeWindows (L5) |

| [src/components/ui/ViewPreferenceNotice.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/ViewPreferenceNotice.jsx:1>) | ViewPreferenceNotice (L3) |

| [src/components/workspace/ProjectEditor.jsx:1](<D:/Week 2/todo-list-react/src/components/workspace/ProjectEditor.jsx:1>) | ProjectEditor (L6) |

| [src/components/workspace/ProjectSummary.jsx:1](<D:/Week 2/todo-list-react/src/components/workspace/ProjectSummary.jsx:1>) | ProjectSummary (L6), ProjectActivity (L17) |

| [src/components/workspace/WorkspaceBackups.jsx:1](<D:/Week 2/todo-list-react/src/components/workspace/WorkspaceBackups.jsx:1>) | WorkspaceBackups (L5) |

| [src/components/workspace/WorkspacePage.jsx:1](<D:/Week 2/todo-list-react/src/components/workspace/WorkspacePage.jsx:1>) | WorkspacePage (L12) |

| [src/hooks/useAuth.js:1](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:1>) | useAuth (L5) |

| [src/hooks/useCalendarEvents.js:1](<D:/Week 2/todo-list-react/src/hooks/useCalendarEvents.js:1>) | useCalendarEvents (L4) |

| [src/hooks/useDashboardLayout.js:1](<D:/Week 2/todo-list-react/src/hooks/useDashboardLayout.js:1>) | useDashboardLayout (L6) |

| [src/hooks/useGreetingThought.js:1](<D:/Week 2/todo-list-react/src/hooks/useGreetingThought.js:1>) | useGreetingThought (L22) |

| [src/hooks/useHabits.js:1](<D:/Week 2/todo-list-react/src/hooks/useHabits.js:1>) | useHabits (L6) |

| [src/hooks/useNotifications.js:1](<D:/Week 2/todo-list-react/src/hooks/useNotifications.js:1>) | useNotifications (L5) |

| [src/hooks/usePersonal.js:1](<D:/Week 2/todo-list-react/src/hooks/usePersonal.js:1>) | usePersonal (L5) |

| [src/hooks/usePlanning.js:1](<D:/Week 2/todo-list-react/src/hooks/usePlanning.js:1>) | planningSources (L9), usePlanning (L10) |

| [src/hooks/usePlayfulMotion.js:1](<D:/Week 2/todo-list-react/src/hooks/usePlayfulMotion.js:1>) | usePlayfulMotion (L4) |

| [src/hooks/usePreferenceDraft.js:1](<D:/Week 2/todo-list-react/src/hooks/usePreferenceDraft.js:1>) | usePreferenceDraft (L2) |

| [src/hooks/usePreferences.js:1](<D:/Week 2/todo-list-react/src/hooks/usePreferences.js:1>) | usePreferences (L5) |

| [src/hooks/useProgress.js:1](<D:/Week 2/todo-list-react/src/hooks/useProgress.js:1>) | useProgress (L4) |

| [src/hooks/useSettingsDraftGuard.js:1](<D:/Week 2/todo-list-react/src/hooks/useSettingsDraftGuard.js:1>) | useSettingsDraftGuard (L5), useSettingsDraftProtection (L46) |

| [src/hooks/useSystemTheme.js:1](<D:/Week 2/todo-list-react/src/hooks/useSystemTheme.js:1>) | useSystemTheme (L2) |

| [src/hooks/useTasks.js:1](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:1>) | useTasks (L10) |

| [src/hooks/useUserPreference.js:1](<D:/Week 2/todo-list-react/src/hooks/useUserPreference.js:1>) | useUserPreference (L4) |

| [src/hooks/useViewSession.js:1](<D:/Week 2/todo-list-react/src/hooks/useViewSession.js:1>) | useViewSession (L4) |

| [src/hooks/useWorkspace.js:1](<D:/Week 2/todo-list-react/src/hooks/useWorkspace.js:1>) | useWorkspace (L5) |

| [src/lib/achievements.js:1](<D:/Week 2/todo-list-react/src/lib/achievements.js:1>) | achievementDetails (L11) |

| [src/lib/authSession.js:1](<D:/Week 2/todo-list-react/src/lib/authSession.js:1>) | observeAuthSession (L5) |

| [src/lib/backgroundImage.js:1](<D:/Week 2/todo-list-react/src/lib/backgroundImage.js:1>) | readBackgroundImage (L1) |

| [src/lib/browserReminders.js:1](<D:/Week 2/todo-list-react/src/lib/browserReminders.js:1>) | browserPermission (L2), requestBrowserReminders (L3), displayBrowserReminder (L4), closeBrowserReminders (L13) |

| [src/lib/calendar.js:1](<D:/Week 2/todo-list-react/src/lib/calendar.js:1>) | calendarDays (L5), moveCalendar (L14), calendarReminder (L24), validateCalendarEvent (L29), eventsOnDay (L44), eventOverlapPreview (L48), timedEventSummary (L62), calendarEntries (L86) |

| [src/lib/calendarExport.js:1](<D:/Week 2/todo-list-react/src/lib/calendarExport.js:1>) | exportPlanCalendar (L19), exportEventCalendar (L24), downloadCalendar (L35) |

| [src/lib/calendarStore.js:1](<D:/Week 2/todo-list-react/src/lib/calendarStore.js:1>) | readCalendar (L23), saveCalendarEvent (L34), deleteCalendarEvent (L46), exportCalendarBackup (L57), checkpointCalendar (L64), restoreCalendarBackup (L65) |

| [src/lib/connectionSetup.js:1](<D:/Week 2/todo-list-react/src/lib/connectionSetup.js:1>) | initializeConnection (L3) |

| [src/lib/dashboard.js:1](<D:/Week 2/todo-list-react/src/lib/dashboard.js:1>) | getTaskOverview (L1) |

| [src/lib/dashboardLayout.js:1](<D:/Week 2/todo-list-react/src/lib/dashboardLayout.js:1>) | defaultDashboardLayout (L3), decodeDashboardLayout (L6), movableWidgets (L32), moveWidget (L35), stepWidget (L43) |

| [src/lib/db.js:1](<D:/Week 2/todo-list-react/src/lib/db.js:1>) | withLocalPreservation (L88), createLocalBackup (L141), listLocalBackups (L144), exportLocalBackup (L160), getLocalTasks (L167), getLocalTask (L179), getSyncQueue (L188), getRecentActivity (L192), getPreservedRecords (L197), commitTaskChanges (L234), commitTaskChange (L239), prepareOperation (L241), beginUpload (L255), getInsertWitness (L272), markAttempt (L277), acknowledgeOperation (L285), reconcileTasks (L345), resolveTaskConflict (L411), stageBackupRecovery (L443), restorePreservedTask (L494), saveLocalTask (L510), deleteLocalTask (L518), clearLocalTasks (L523), addToSyncQueue (L528), removeFromSyncQueue (L531), clearSyncQueue (L536) |

| [src/lib/db.phase2-backup.js:1](<D:/Week 2/todo-list-react/src/lib/db.phase2-backup.js:1>) | createLocalBackup (L127), listLocalBackups (L130), exportLocalBackup (L144), getLocalTasks (L151), getLocalTask (L163), getSyncQueue (L172), getRecentActivity (L176), getPreservedRecords (L181), commitTaskChanges (L218), commitTaskChange (L223), prepareOperation (L225), beginUpload (L239), getInsertWitness (L256), markAttempt (L261), acknowledgeOperation (L269), reconcileTasks (L329), resolveTaskConflict (L395), stageBackupRecovery (L427), restorePreservedTask (L456), saveLocalTask (L472), deleteLocalTask (L480), clearLocalTasks (L485), addToSyncQueue (L490), removeFromSyncQueue (L493), clearSyncQueue (L498) |

| [src/lib/focusContext.js:1](<D:/Week 2/todo-list-react/src/lib/focusContext.js:1>) | resolveFocusContext (L8) |

| [src/lib/habitPersistence.js:1](<D:/Week 2/todo-list-react/src/lib/habitPersistence.js:1>) | queueHabitOperation (L10), getLocalHabits (L24), getLocalHabit (L29), getHabitSnapshot (L34), saveLocalHabit (L43), putHabitCompletion (L68), saveHabitCompletion (L105), recordHabitProgress (L112), deleteLocalHabit (L138), getHabitCompletions (L151), deleteHabitCompletion (L160), undoHabitDay (L169), getHabitSyncQueue (L177), removeHabitSyncOperation (L178) |

| [src/lib/habitRecovery.js:1](<D:/Week 2/todo-list-react/src/lib/habitRecovery.js:1>) | habitRecoveryDuplicates (L7), restorePreservedHabit (L16) |

| [src/lib/habits.js:1](<D:/Week 2/todo-list-react/src/lib/habits.js:1>) | validateOwner (L3), validateId (L6), requireDate (L10), shiftHabitDate (L14), completionDate (L19), habitStartDate (L25), habitQuantity (L30), habitRule (L39), validateHabit (L50), habitRuleOn (L70), isHabitScheduled (L75), completionStatus (L80), habitDayStatus (L91), habitStreaks (L97), habitWeekStats (L115) |

| [src/lib/insights.js:1](<D:/Week 2/todo-list-react/src/lib/insights.js:1>) | taskReview (L5), validTaskReview (L10), taskReviewHistory (L14), insightsReport (L23) |

| [src/lib/notifications.js:1](<D:/Week 2/todo-list-react/src/lib/notifications.js:1>) | notificationValues (L7), sameReminder (L8), reminderCandidates (L9) |

| [src/lib/notificationStore.js:1](<D:/Week 2/todo-list-react/src/lib/notificationStore.js:1>) | readNotifications (L15), saveNotificationPreferences (L16), notificationSources (L17), sweepNotifications (L18), changeNotification (L27), markNotificationsRead (L28), claimBrowserDelivery (L29), finishBrowserDelivery (L30), checkpointNotifications (L31), exportNotificationBackup (L32), restoreNotificationBackup (L33) |

| [src/lib/personal.js:1](<D:/Week 2/todo-list-react/src/lib/personal.js:1>) | focusSettings (L6), journalValues (L15), remainingFocus (L22), formatFocus (L26), focusSummary (L30) |

| [src/lib/personalStore.js:1](<D:/Week 2/todo-list-react/src/lib/personalStore.js:1>) | readPersonal (L25), saveJournal (L33), deleteJournal (L43), changeFocus (L58), checkpointPersonal (L89), exportPersonalBackup (L90), restorePersonalBackup (L91) |

| [src/lib/planEventConflicts.js:1](<D:/Week 2/todo-list-react/src/lib/planEventConflicts.js:1>) | planEventConflicts (L5) |

| [src/lib/planLibrary.js:1](<D:/Week 2/todo-list-react/src/lib/planLibrary.js:1>) | filterSavedPlans (L4) |

| [src/lib/planner.js:1](<D:/Week 2/todo-list-react/src/lib/planner.js:1>) | validatePlanName (L6), planLabel (L10), copyPlan (L11), planFormState (L17), minutes (L22), clock (L23), plannerOptions (L24), plannerCandidates (L25), plannerEvents (L26), eventSignature (L27), plannerFreeSlots (L28), plannerCapacity (L37), refreshPlanCalendar (L44), planValidationMessage (L47), reviewReflowPlan (L50), generatePlan (L69), reflowPlan (L75), unplacePlanBlock (L93), placeUnplannedWork (L102), validatePlan (L110), findPlannedTask (L111), planWarnings (L112) |

| [src/lib/planningStore.js:1](<D:/Week 2/todo-list-react/src/lib/planningStore.js:1>) | readPlanning (L10), savePlan (L11), archivePlan (L12), checkpointPlanning (L13), exportPlanningBackup (L15), restorePlanningBackup (L16) |

| [src/lib/planSourceStatus.js:1](<D:/Week 2/todo-list-react/src/lib/planSourceStatus.js:1>) | planSourceStatus (L4), planSourceSummary (L28) |

| [src/lib/preferences.js:1](<D:/Week 2/todo-list-react/src/lib/preferences.js:1>) | validateTheme (L21), validatePreferences (L29), luminance (L47), contrast (L51), themeStyle (L52), companionMessage (L69), completionMessage (L75) |

| [src/lib/preferenceStore.js:1](<D:/Week 2/todo-list-react/src/lib/preferenceStore.js:1>) | PreferenceConflictError (L11), readPreferences (L16), readPreferenceAssets (L36), savePreferences (L42), preferenceHistory (L75), restorePreferenceHistory (L79), exportPreferences (L86) |

| [src/lib/progress.js:1](<D:/Week 2/todo-list-react/src/lib/progress.js:1>) | dated (L5), levelProgress (L6), taskIdentities (L7), observations (L13), progressTotals (L49), dayChallenges (L54), badges (L55), analyticsReport (L60), reportCSV (L75) |

| [src/lib/progressStore.js:1](<D:/Week 2/todo-list-react/src/lib/progressStore.js:1>) | progressSources (L12), readProgress (L22), refreshProgress (L63), progressBackups (L64), exportProgressBackup (L65), checkpointProgress (L66), restoreProgressBackup (L70) |

| [src/lib/pwaUpdates.js:1](<D:/Week 2/todo-list-react/src/lib/pwaUpdates.js:1>) | createPwaUpdateStore (L2) |

| [src/lib/scheduleFilters.js:1](<D:/Week 2/todo-list-react/src/lib/scheduleFilters.js:1>) | filterScheduleItems (L3), selectVisibleWork (L8) |

| [src/lib/storageHealth.js:1](<D:/Week 2/todo-list-react/src/lib/storageHealth.js:1>) | readStorageHealth (L4), storageBytes (L25) |

| [src/lib/sync.js:1](<D:/Week 2/todo-list-react/src/lib/sync.js:1>) | fetchCloudTasks (L6), SyncConflictError (L45), syncTasks (L79) |

| [src/lib/taskLinks.js:1](<D:/Week 2/todo-list-react/src/lib/taskLinks.js:1>) | taskAliasesFor (L4) |

| [src/lib/taskPersistence.js:1](<D:/Week 2/todo-list-react/src/lib/taskPersistence.js:1>) | stableStringify (L8), cloudDetails (L15), splitLocalTask (L24), wireTask (L40), sameFields (L46), sameBaseline (L51), olderVersion (L63) |

| [src/lib/tasks.js:1](<D:/Week 2/todo-list-react/src/lib/tasks.js:1>) | localDate (L4), validDate (L7), taskDetails (L13), validateTask (L20), nextOccurrence (L35), filterTasks (L57), sameCloudTask (L78) |

| [src/lib/viewPreferences.js:1](<D:/Week 2/todo-list-react/src/lib/viewPreferences.js:1>) | createViewPreferenceStore (L26) |

| [src/lib/viewSession.js:1](<D:/Week 2/todo-list-react/src/lib/viewSession.js:1>) | createViewSessionMemory (L2) |

| [src/lib/workspace.js:1](<D:/Week 2/todo-list-react/src/lib/workspace.js:1>) | projectValues (L6), projectRecentActivity (L18), projectTasks (L25) |

| [src/lib/workspaceStore.js:1](<D:/Week 2/todo-list-react/src/lib/workspaceStore.js:1>) | readWorkspace (L10), saveProject (L11), archiveProject (L12), addProjectFile (L13), removeProjectFile (L17), projectFile (L18), checkpointWorkspace (L19), inspectWorkspaceBackup (L20), exportWorkspaceBackup (L21), restoreWorkspaceBackup (L22) |

| [server/task_reporting/cli.py:1](<D:/Week 2/todo-list-react/server/task_reporting/cli.py:1>) | server_path (L15), main (L24) |

| [server/task_reporting/models.py:1](<D:/Week 2/todo-list-react/server/task_reporting/models.py:1>) | TaskValidationError (L7), parse_date (L11), Task (L22), validate_task (L35) |

| [server/task_reporting/reader.py:1](<D:/Week 2/todo-list-react/server/task_reporting/reader.py:1>) | TaskReadError (L9), read_tasks (L13) |

| [server/task_reporting/reporting.py:1](<D:/Week 2/todo-list-react/server/task_reporting/reporting.py:1>) | filter_tasks (L14), sort_tasks (L31), summarize (L43), spreadsheet_safe (L50), write_csv (L58) |

| [server/exercises/check.py:1](<D:/Week 2/todo-list-react/server/exercises/check.py:1>) | build_suite (L15), main (L73) |

| [server/exercises/practice.py:1](<D:/Week 2/todo-list-react/server/exercises/practice.py:1>) | count_completed (L8), pending_titles (L13), priority_counts (L18), priority_overview (L23), TaskOverview (L28), load_task_count (L39) |

| [server/exercises/solutions.py:1](<D:/Week 2/todo-list-react/server/exercises/solutions.py:1>) | count_completed (L9), pending_titles (L17), priority_counts (L25), priority_overview (L32), TaskOverview (L39), load_task_count (L50) |
