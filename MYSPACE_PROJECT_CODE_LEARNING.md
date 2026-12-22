# MySpace — Actual Project Code for Learning

Inspection: **1 December 2026**, `D:\Week 2\todo-list-react`. Source excerpts below are unchanged and carry original line ranges. These are not executed SQL or live runtime evidence. No environment values, credentials or user exports were read. Configuration names and password-variable references are code, not secret values. See [technical report](PROJECT_TECHNICAL_LEARNING_REPORT.md) for classifications and limitations.


## 1. HTML and CSS


### Browser document


Source: [index.html:1](<D:/Week 2/todo-list-react/index.html:1>), original lines **1–14**.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="description" content="MySpace — Your Life. Your Space. Your Progress." />
    <title>MySpace — Your personal workspace</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```


The head configures encoding, viewport, title and icon. The root div receives React. The module script starts main.jsx. HTML is the page shell; JSX supplies the application interface.


### Shared design values


Source: [src/styles/tokens.css:1](<D:/Week 2/todo-list-react/src/styles/tokens.css:1>), original lines **1–13**.

```css
:root, .app {
  --font-sans: Inter, 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
  --bg: #f7f8fb; --surface: #ffffff; --surface-alt: #f5f6fa;
  --sidebar: #f0f1f6; --text: #242635; --muted: #737687; --faint: #9699a9;
  --border: #e8e9ef; --accent: #7661d8; --accent-strong: #654eca; --accent-soft: #efebfc;
  --green: #288367; --green-soft: #eaf7f1; --amber: #a57624; --amber-soft: #fcf4e5;
  --red: #be5161; --red-soft: #fbebee;
  --radius: 14px; --shadow: 0 3px 16px #27304b05; --transition: 160ms ease;
  color-scheme: light;
}
.app.dark {
  --bg: #151619; --surface: #1c1d22; --surface-alt: #24252c;
  --sidebar: #191a1f; --text: #eeedf3; --muted: #a09eaf; --faint: #777584;
```


CSS properties beginning -- define reusable fonts, colours, surfaces, radius and transition timing. Other styles consume them with var(...), keeping modules visually consistent.


### Reduced-motion support


Source: [src/styles/motion.css:2](<D:/Week 2/todo-list-react/src/styles/motion.css:2>), original lines **2–8**.

```css
@media (prefers-reduced-motion: no-preference) {
  .workspace-content > section { animation:ms-page-arrive 260ms ease-out both; }
  .ms-dialog[open] { animation:ms-dialog-pop 220ms cubic-bezier(.2,.8,.2,1) both; }
  .ms-dialog[open]::backdrop { animation:ms-backdrop-arrive 160ms ease-out; }
  .app :where(button,summary,input[type="checkbox"],input[type="radio"]):not(:disabled) { transition:background 160ms ease,color 160ms ease,box-shadow 160ms ease,scale 140ms ease; }
  .app :where(button,summary):not(:disabled):active { scale:.97; }
  .sidebar-link svg,.brand-icon svg { transition:rotate 200ms ease,scale 200ms ease; }
```


This media query responds to device accessibility preferences. It controls decoration, not focus-timer accuracy.


## 2. JavaScript fundamentals


### Arrays, objects, filter and sort


Source: [src/lib/dashboard.js:1](<D:/Week 2/todo-list-react/src/lib/dashboard.js:1>), original lines **1–19**.

```javascript
export function getTaskOverview(tasks, now = new Date()) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const pending = tasks.filter((task) => !task.completed)
  const completed = tasks.length - pending.length
  const todayTasks = tasks.filter((task) => task.deadline === today)
  const todayCompleted = todayTasks.filter((task) => task.completed).length
  return {
    completed,
    pending: pending.length,
    overdue: pending.filter((task) => task.deadline && task.deadline < today).length,
    dueToday: pending.filter((task) => task.deadline === today),
    todayTasks,
    todayCompleted,
    dailyProgress: todayTasks.length ? Math.round(todayCompleted / todayTasks.length * 100) : 0,
    upcoming: pending.filter((task) => task.deadline && task.deadline > today)
      .sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 5),
    progress: tasks.length ? Math.round(completed / tasks.length * 100) : 0,
  }
}
```


tasks is an array. filter creates selected arrays; length supplies counts; sort orders deadlines and slice limits displayed results. The return value is an object. These are browser JavaScript calculations, **not SQL COUNT/GROUP BY/ORDER BY**. Conditional percentages avoid dividing by zero.


### Validation and data transformation


Source: [src/lib/tasks.js:20](<D:/Week 2/todo-list-react/src/lib/tasks.js:20>), original lines **20–34**.

```javascript
export function validateTask(values) {
  if (!values.title?.trim()) throw new Error('Please enter a task name.')
  if (values.title.trim().length > 300) throw new Error('Task names must be 300 characters or fewer.')
  if (!priorities.includes(values.priority)) throw new Error('Choose a valid priority.')
  const details = taskDetails(values)
  const { meta } = splitLocalTask(values)
  if (!validDate(values.deadline) || !validDate(details.startDate)) throw new Error('Please enter a valid date.')
  if (values.deadline && details.startDate && values.deadline < details.startDate) throw new Error('Deadline must be on or after the start date.')
  if (!['none', 'daily', 'weekly', 'monthly'].includes(meta.recurrence)) throw new Error('Choose a valid repeat schedule.')
  return { ...values, title: values.title.trim(), deadline: values.deadline || null,
    completed: details.status === 'completed', localMeta: meta, details: { ...details,
      tags: [...new Set(details.tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 20),
      subtasks: details.subtasks.filter((item) => item.title.trim()).map((item) => ({ ...item, title: item.title.trim() })),
    } }
}
```


throw reports invalid input. Destructuring extracts meta. Object spread copies values. map trims tags, Set removes duplicates, filter discards empty values and slice caps tag count. The result is a validated task for persistence.


## 3. React components, props and composition


### Component, props, filters and state


Source: [src/components/tasks/TaskManager.jsx:10](<D:/Week 2/todo-list-react/src/components/tasks/TaskManager.jsx:10>), original lines **10–24**.

```jsx
export default function TaskManager({ store, userId, onCreate, onEdit, onDelete, onClear, search, setSearch, initialView }) {
  const {t}=useLanguage()
  const [options, setOptions] = useState({ status: 'All', priority: 'All', category: 'All', project: 'All', sort: 'newest' })
  const [preference, setPreference, viewStatus] = useUserPreference(userId, 'tasks-view')
  const view = initialView || preference.view
  const set = (key, value) => setOptions((current) => ({ ...current, [key]: value }))
  const tasks = filterTasks(store.tasks, { ...options, search })
  const categories = [...new Set(store.tasks.map((task) => taskDetails(task).category).filter(Boolean))]
  const projects = [...new Set(store.tasks.map((task) => taskDetails(task).project).filter(Boolean))]
  const cardProps = { onToggle: store.toggleTask, onEdit, onDuplicate: store.duplicateTask, onDelete, onStatus: store.setStatus }
  return <section className="ms-task-manager" aria-label={t("Task manager")}>
    <header className="ms-page-heading"><div><span className="ms-eyebrow">{t("MAKE ROOM FOR WHAT MATTERS")}</span><h1>{t(initialView === 'calendar' ? 'Task calendar' : 'My Tasks')}<span className="ms-count">{store.tasks.length}</span></h1><p>{t("Manage and track your daily activities.")}</p></div><button type="button" className="ms-button ms-primary" onClick={() => onCreate()}><Icon name="plus" />{t("New task")}</button></header>
    <ViewPreferenceNotice status={viewStatus}/>
    <div className="ms-task-toolbar"><label className="ms-search"><Icon name="search" /><input data-task-search aria-label={t("Search tasks")} placeholder={t("Search tasks, tags, projects…")} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {!initialView && <div className="ms-view-switch ms-task-view-switch" role="group" aria-label={t("Task view")}>{[['list', '📋'], ['board', '🗂️'], ['calendar', '📅']].map(([value, emoji]) => {
```


Props supply records and callbacks. useState stores filter options. useUserPreference supplies a saved view. The set callback replaces one options property without discarding the others. Search/view controls are composed inside the component.


### Conditional rendering, lists and events


Source: [src/components/tasks/TaskManager.jsx:33](<D:/Week 2/todo-list-react/src/components/tasks/TaskManager.jsx:33>), original lines **33–42**.

```jsx
        <select aria-label={t("Sort tasks")} value={options.sort} onChange={(event) => set('sort', event.target.value)}><option value="newest">{t("Newest first")}</option><option value="deadline">{t("Deadline")}</option><option value="priority">{t("Priority")}</option><option value="title">{t("Name")}</option></select>
      </div>
    </div>
    {store.loading ? <div className="ms-empty" role="status">{t("Loading your tasks…")}</div> : view === 'calendar' ? <TaskCalendar tasks={tasks} onEdit={onEdit} onCreate={onCreate} onReschedule={(task, deadline) => store.saveTask({ ...task, deadline }, task.id)} /> : !tasks.length ?
      <div className="ms-empty"><div className="ms-empty-icon"><Icon name="tasks" size={28} /></div><h3>{store.tasks.length ? t("No tasks match your filters") : t("A little space for your next big thing")}</h3><p>{store.tasks.length ? t("Try a different search or reset your filters.") : t("Create your first task. One small step is a great start.")}</p><button type="button" className="ms-button" onClick={() => { if (store.tasks.length) { setSearch(''); setOptions({ status: 'All', priority: 'All', category: 'All', project: 'All', sort: 'newest' }) } else onCreate() }}>{store.tasks.length ? t("Reset filters") : t("Create a task")}</button></div> :
      view === 'board' ? <div className="ms-board">{[['pending', 'To do'], ['in_progress', 'In progress'], ['completed', 'Done']].map(([status, label]) => {
        const column = tasks.filter((task) => taskDetails(task).status === status)
        return <section className={`ms-board-column ${status}`} key={status} aria-label={t(label)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const task = tasks.find((item) => String(item.id) === event.dataTransfer.getData('text/plain')); if (task) store.setStatus(task.id, status) }}><h3><span className="ms-status-dot" />{t(label)}<span>{column.length}</span></h3>{column.map((task) => <TaskCard key={task.id} task={task} {...cardProps} board />)}{!column.length && <p className="ms-board-empty">{t("Move a task here, or use the status menu on a card.")}</p>}</section>
      })}</div> : <div className="ms-task-list"><div className="ms-list-heading"><span>{t("TASK")}</span><span>{t("PRIORITY · DUE DATE")}</span></div>{tasks.map((task) => <TaskCard key={task.id} task={task} {...cardProps} />)}</div>}
    <footer className="ms-task-footer"><span>{t('{shown} shown · {remaining} remaining',{shown:tasks.length,remaining:store.tasks.filter(task=>!task.completed).length})}</span><button type="button" className="ms-text-button" disabled={!store.tasks.some((task) => task.completed)} onClick={onClear}>{t("Clear completed")}</button></footer>
```


The conditional chain chooses loading, calendar, empty, board or list UI. map renders TaskCard components with task.id keys. Drop and button handlers invoke store actions. The component does not contain raw SQL.


### Controlled form and submit


Source: [src/components/tasks/TaskEditor.jsx:36](<D:/Week 2/todo-list-react/src/components/tasks/TaskEditor.jsx:36>), original lines **36–50**.

```jsx
  }
  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      const subtasks = subtask.trim() ? [...draft.details.subtasks, { id: crypto.randomUUID(), title: subtask.trim(), completed: false }] : draft.details.subtasks
      const values = validateTask({ ...draft, details: { ...draft.details, tags: tags.split(','), subtasks } })
      setBusy(true)
      if (await onSave(values, task?.id)) onClose()
    } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }
  return <Dialog title={task?t("Edit task"):t("Create a task")} onClose={close} className="ms-task-editor">
    <form onSubmit={submit}>
      <fieldset className="ms-editor-body ms-task-fields" disabled={busy} onChange={()=>setDiscard(false)}>
        <label className="ms-field">{t("Task name")}<input aria-label={t("Task name")} data-dialog-initial-focus required maxLength={300} placeholder={t("What needs to be done?")} value={draft.title} onChange={(event) => change('title', event.target.value)} /></label>
```


preventDefault stops a page reload. Input values live in draft state. submit transforms and validates values, sets busy, awaits onSave and closes only on success. catch reports validation/save errors; finally releases busy state.


## 4. React Hooks and Context


### useState, useRef and useCallback


Source: [src/hooks/useTasks.js:10](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:10>), original lines **10–31**.

```javascript
export function useTasks(userId) {
  const [state, setState] = useState({ owner: null, tasks: [], activity: [], pending: 0, preserved: [] })
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const [syncError, setSyncError] = useState('')
  const [conflict, setConflict] = useState(null)
  const [detailsEnabled, setDetailsEnabled] = useState(null)
  const [online, setOnline] = useState(navigator.onLine)
  const activeUser = useRef(userId)
  activeUser.current = userId
  const running = useRef(null)
  const requested = useRef(false)
  const mutations = useRef(Promise.resolve())
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  const refreshLocal = useCallback(async () => {
    if (!userId) return
    const [tasks, queue, activity, preserved] = await Promise.all([getLocalTasks(userId), getSyncQueue(userId), getRecentActivity(userId), getPreservedRecords(userId)])
    if (mounted.current && activeUser.current === userId) setState({ owner: userId, tasks, pending: queue.length, activity, preserved })
  }, [userId])
```


State drives renders. Refs hold the current owner, worker and mutation chain across renders without directly triggering rendering. useCallback stabilizes refreshLocal until dependencies change. Promise.all loads independent records together; owner/mounted checks prevent stale results crossing sessions.


### useEffect and cleanup


Source: [src/hooks/useTasks.js:95](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:95>), original lines **95–109**.

```javascript
  useEffect(() => {
    const onOnline = () => { setOnline(true); void sync() }
    const onOffline = () => setOnline(false)
    const retry = () => { if (navigator.onLine && userId && !document.hidden) void sync() }
    const interval = setInterval(retry, 30000)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('todo-sync-request', retry)
    document.addEventListener('visibilitychange', retry)
    return () => {
      clearInterval(interval)
      window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline)
      window.removeEventListener('todo-sync-request', retry); document.removeEventListener('visibilitychange', retry)
    }
  }, [userId, sync])
```


The effect subscribes to connectivity and visibility changes and a retry interval. Its return function clears listeners/timer. retry is a closure capturing userId and sync. navigator.onLine is a hint; failed requests are also caught.


### useMemo, Context and custom hook


Source: [src/components/ui/LanguageProvider.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/LanguageProvider.jsx:1>), original lines **1–10**.

```jsx
import { createContext,useContext,useEffect,useMemo } from 'react'
import { translate } from '../../lib/i18n'

const LanguageContext=createContext({language:'en',locale:'en-IN',t:(text,values)=>translate('en',text,values)})
export function LanguageProvider({language,children}){
  const value=useMemo(()=>({language,locale:language==='hi'?'hi-IN':'en-IN',t:(text,values)=>translate(language,text,values)}),[language])
  useEffect(()=>{document.documentElement.lang=language;return()=>{document.documentElement.lang='en'}},[language])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}
export const useLanguage=()=>useContext(LanguageContext)
```


Context shares language and translator functions. useMemo rebuilds the shared value only for a language change. useEffect sets document language. useLanguage is a custom hook wrapping useContext.


### Class error boundary


Source: [src/components/ui/RenderBoundary.jsx:1](<D:/Week 2/todo-list-react/src/components/ui/RenderBoundary.jsx:1>), original lines **1–20**.

```jsx
import { Component } from 'react'
import { translate } from '../../lib/i18n'
import './RenderBoundary.css'

// A retry remounts UI only. This boundary never opens, clears or rewrites storage.
export default class RenderBoundary extends Component {
  state = { failed: false, language: 'en', dark: false }
  static getDerivedStateFromError() {
    return { failed: true, language: typeof document !== 'undefined' && document.documentElement.lang === 'hi' ? 'hi' : 'en', dark: typeof document !== 'undefined' && Boolean(document.querySelector('.app.dark')) }
  }
  render() {
    if (!this.state.failed) return this.props.children
    const language = ['en','hi'].includes(this.props.language) ? this.props.language : this.state.language
    const t = message => translate(language, message)
    return <section className={`ms-render-recovery ${this.props.scope === 'app' ? `app ms-app-recovery ${this.state.dark ? 'dark' : ''}` : ''}`} role="alert" lang={language}>
      <span className="ms-recovery-symbol" aria-hidden="true">!</span>
      <h1>{t('This screen could not be displayed')}</h1>
      <p>{t(this.props.scope === 'app' ? 'Try starting the app again.' : 'Try opening this screen again, or use the sidebar to open another screen.')}</p>
      <p>{t('This recovery screen does not clear saved records or backups. Unsaved edits on the affected screen may need to be entered again.')}</p>
      <button type="button" className="ms-button ms-primary" autoFocus onClick={() => { this.props.onRetry?.(); this.setState({ failed: false }) }}>{t('Try again')}</button>
```


getDerivedStateFromError changes the boundary to recovery UI. Retry remounts children without clearing saved data. Boundaries handle descendant render failures; event-handler and asynchronous failures still need explicit handling.


## 5. SQL CRUD operations — runtime SDK and explicit SQL


### SELECT and WHERE through Supabase


Source: [src/lib/sync.js:6](<D:/Week 2/todo-list-react/src/lib/sync.js:6>), original lines **6–22**.

```javascript
export async function fetchCloudTasks(client, userId, isCurrent = () => true) {
  const rows = []
  let expected = null
  while (isCurrent()) {
    const result = await client.from('tasks').select('*', { count: 'exact' }).eq('user_id', userId)
      .order('id', { ascending: true }).range(rows.length, rows.length + 499)
    if (result.error) throw result.error
    if (!isCurrent()) return null
    if (!Number.isInteger(result.count)) throw new Error('Cloud task count was unavailable. Local tasks were preserved.')
    if (expected != null && expected !== result.count) throw new Error('Cloud task list changed while loading. Retry sync; local tasks were preserved.')
    expected = result.count
    const page = result.data || []
    rows.push(...page)
    if (rows.length === expected && new Set(rows.map((row) => String(row.id))).size === expected) return rows
    if (!page.length || rows.length >= expected) throw new Error('Cloud task list was incomplete. Local tasks were preserved.')
  }
  return null
```


from selects tasks; select requests fields and exact count; eq restricts user_id; order gives stable ID order; range pages rows. Checks reject incomplete/changed cloud lists before reconciliation. This is SDK code requesting relational operations, not raw SQL text.


### Explicit SQL SELECT/WHERE


Source: [supabase/inspect.sql:1](<D:/Week 2/todo-list-react/supabase/inspect.sql:1>), original lines **1–8**.

```sql
-- Run this read-only inspection in the Supabase SQL Editor before reviewing DDL.
select table_name, column_name, data_type, udt_name, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies where schemaname = 'public' order by tablename, policyname;
```


These statements read schema columns and policies. WHERE restricts schema; ORDER BY stabilizes output. They are metadata inspection SQL, not task statistics. They were not run during this audit.


### Runtime INSERT


Source: [src/lib/sync.js:90](<D:/Week 2/todo-list-react/src/lib/sync.js:90>), original lines **90–100**.

```javascript
    const remoteId = operation.remote_id ?? operation.task_id
    if (operation.type === 'upsert' && localTaskId(operation.task_id) && !operation.confirmedInsertBase) {
      const payload = { ...wireTask(operation.task, userId, detailsEnabled, remoteId), created_at: operation.task.created_at }
      const written = await attemptWrite(operation, { kind: 'insert', payload, detailsEnabled },
        (frozen) => client.from('tasks').insert(frozen.wirePayload).select().maybeSingle())
      if (!written) continue
      operation = written.operation
      if (!written.result.error) {
        await acknowledgeOperation(operation, written.result.data)
        continue
      }
```


wireTask creates the permitted payload; created_at is added for a new task. attemptWrite records a durable upload attempt. insert creates a row. Chained select requests returned representation; maybeSingle accepts zero or one row. Exact acknowledgement follows success; duplicate errors follow the retry path.


### Columns in the upload payload


Source: [src/lib/taskPersistence.js:40](<D:/Week 2/todo-list-react/src/lib/taskPersistence.js:40>), original lines **40–44**.

```javascript
export function wireTask(task, userId, detailsEnabled, id) {
  return { ...(id != null ? { id } : {}), user_id: userId, title: task.title,
    priority: task.priority, deadline: task.deadline || null, completed: task.completed,
    ...(detailsEnabled ? { details: cloudDetails(task) } : {}) }
}
```


The owner and basic editable columns are explicit. ID is optional. details is sent only when schema support is enabled. Recurrence/local queue metadata is excluded by the payload whitelist.


### Runtime UPDATE and DELETE


Source: [src/lib/sync.js:151](<D:/Week 2/todo-list-react/src/lib/sync.js:151>), original lines **151–166**.

```javascript
    }
    const payload = operation.type === 'delete' ? null : wireTask(operation.task, userId, detailsEnabled)
    const written = await attemptWrite(operation, { kind: operation.type === 'delete' ? 'delete' : 'update', payload, detailsEnabled, base: remote.data },
      (frozen) => {
        const request = operation.type === 'delete' ? client.from('tasks').delete() : client.from('tasks').update(frozen.wirePayload)
        return guarded(request.eq('id', remoteId).eq('user_id', userId), remote.data, detailsEnabled).select().maybeSingle()
      })
    if (!written) continue
    if (written.result.error) throw written.result.error
    if (!written.result.data) {
      const latest = await client.from('tasks').select('*').eq('id', remoteId).eq('user_id', userId).maybeSingle()
      if (latest.error) throw latest.error
      await markAttempt(written.operation, 'version-conflict')
      throw new SyncConflictError(written.operation, latest.data)
    }
    await acknowledgeOperation(written.operation, operation.type === 'delete' ? undefined : written.result.data)
```


Operation type chooses delete or update. ID and user_id select the owned record. guarded adds a baseline predicate. Returned data confirms a matching write; zero rows causes a fresh read/conflict path. Task completion reaches this same update path.


### Optimistic version predicate


Source: [src/lib/sync.js:54](<D:/Week 2/todo-list-react/src/lib/sync.js:54>), original lines **54–62**.

```javascript
function guarded(request, base, detailsEnabled) {
  if (base.updated_at) return request.eq('updated_at', base.updated_at)
  for (const field of ['title', 'priority', 'completed', 'deadline']) {
    request = base[field] == null ? request.is(field, null) : request.eq(field, base[field])
  }
  if (detailsEnabled) request = request.eq('details', JSON.stringify(cloudDetails(base)))
  return request
}
async function attemptWrite(operation, options, perform) {
```


The current updated_at baseline must match when available. Legacy fallback compares basic fields and optionally details. This prevents a stale client write silently overwriting a changed cloud row.


### Explicit INSERT/UPDATE — verification only


Source: [supabase/verify-task-cloud-sync.sql:53](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:53>), original lines **53–75**.

```sql
  insert into public.tasks(id,user_id,title,priority,completed,details,updated_at)
  values(task_a,owner_a,'[MySpace verification - rolled back]','Medium',false,payload,'2000-01-01T00:00:00Z')
  returning updated_at into version_before;
  if version_before is null or version_before < test_started
     or not isfinite(version_before) then
    raise exception 'INSERT trigger did not replace the client-supplied timestamp.';
  end if;
  if not exists (select 1 from public.tasks where id = task_a and details = payload) then
    raise exception 'Advanced JSON details did not round-trip for owner A.';
  end if;

  update public.tasks set title = '[MySpace verification - timestamp changed]',
    updated_at = '1990-01-01T00:00:00Z'
  where id = task_a and updated_at = version_before
  returning updated_at into version_after;
  if version_after is null or version_after < version_before + interval '1 microsecond' then
    raise exception 'UPDATE trigger did not advance the server timestamp.';
  end if;
  update public.tasks set details = jsonb_set(details,'{notes}','"stale overwrite"')
  where id = task_a and updated_at = version_before;
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'A stale updated_at baseline unexpectedly matched.';
```


The verification script inserts a synthetic task and captures updated_at with RETURNING INTO. A version-filtered UPDATE must advance timestamp; reusing the old version must affect zero rows. GET DIAGNOSTICS checks row count. These actual SQL statements were read, not executed.


### Explicit DELETE and COUNT — isolation test


Source: [supabase/verify-task-cloud-sync.sql:96](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:96>), original lines **96–103**.

```sql
  select count(*) into found_count from public.tasks where id = task_a;
  if found_count <> 0 then raise exception 'Owner B could read owner A task.'; end if;
  update public.tasks set title = 'Cross-owner write must not succeed' where id = task_a;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Owner B could update owner A task.'; end if;
  delete from public.tasks where id = task_a;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Owner B could delete owner A test task.'; end if;
```


Under owner B context, COUNT must see zero owner-A tasks; cross-owner UPDATE and DELETE must affect zero rows. The script ends in ROLLBACK. This is test SQL, not the app deletion function.

SQL equivalents, explained rather than invented: select() requests columns; eq() provides equality predicates; insert(payload) supplies new-row values; update(payload) supplies changed fields; delete() requests deletion. Their raw SQL counterparts are separately evidenced above.


## 6. Supabase integration


### Client wiring — names only


Source: [src/lib/supabase.js:1](<D:/Week 2/todo-list-react/src/lib/supabase.js:1>), original lines **1–13**.

```javascript

import { createClient } from '@supabase/supabase-js'
import { initializeConnection } from './connectionSetup'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const connection = initializeConnection(createClient,
  supabaseUrl,
  supabasePublishableKey
)
export const supabase = connection.client
export const connectionUnavailable = connection.unavailable
```


Build-time configuration names feed one SDK client. No literal URL/key value is exposed here. React communicates with a managed API instead of opening a PostgreSQL socket with a database password.


### Defensive client initialization


Source: [src/lib/connectionSetup.js:1](<D:/Week 2/todo-list-react/src/lib/connectionSetup.js:1>), original lines **1–14**.

```javascript
// Build-time configuration only. Never return or log the supplied credentials/errors.
// A syntactically valid configuration still needs normal authentication/API checks.
export function initializeConnection(createClient, url, key) {
  if (typeof url !== 'string' || typeof key !== 'string' || !url.trim() || !key.trim()) return { client: null, unavailable: true }
  try {
    const parsed = new URL(url)
    if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password || parsed.search || parsed.hash) return { client: null, unavailable: true }
    const client = createClient(url, key)
    if (!client) return { client: null, unavailable: true }
    return { client, unavailable: false }
  } catch {
    return { client: null, unavailable: true }
  }
}
```


The wrapper rejects missing/malformed inputs and returns connection-unavailable state. createClient receives the configuration; there is no custom auth-storage override. Values/errors are not logged by this wrapper.


## 7. REST APIs and HTTP methods

Application code delegates HTTP to Supabase. The local installed PostgREST dependency confirms GET for select, POST for insert, PATCH for update and DELETE for delete. Headers/session tokens are SDK-managed; no real request or token value was inspected. Chaining select after a write requests response representation; it does not turn that write into a GET.


### Installed SDK GET mapping


Source: [node_modules/@supabase/postgrest-js/src/PostgrestQueryBuilder.ts:932](<D:/Week 2/todo-list-react/node_modules/@supabase/postgrest-js/src/PostgrestQueryBuilder.ts:932>), original lines **932–932**.

```typescript
    const method = head ? 'HEAD' : 'GET'
```


Dependency implementation, not a handwritten application fetch call. Reads return rows/count; writes request returned rows. result.error is checked before local acknowledgement. See section 5 for application call sites.


### Installed SDK POST mapping


Source: [node_modules/@supabase/postgrest-js/src/PostgrestQueryBuilder.ts:1112](<D:/Week 2/todo-list-react/node_modules/@supabase/postgrest-js/src/PostgrestQueryBuilder.ts:1112>), original lines **1112–1112**.

```typescript
    const method = 'POST'
```


Dependency implementation, not a handwritten application fetch call. Reads return rows/count; writes request returned rows. result.error is checked before local acknowledgement. See section 5 for application call sites.


### Installed SDK PATCH mapping


Source: [node_modules/@supabase/postgrest-js/src/PostgrestQueryBuilder.ts:1590](<D:/Week 2/todo-list-react/node_modules/@supabase/postgrest-js/src/PostgrestQueryBuilder.ts:1590>), original lines **1590–1590**.

```typescript
    const method = 'PATCH'
```


Dependency implementation, not a handwritten application fetch call. Reads return rows/count; writes request returned rows. result.error is checked before local acknowledgement. See section 5 for application call sites.


### Installed SDK DELETE mapping


Source: [node_modules/@supabase/postgrest-js/src/PostgrestQueryBuilder.ts:1749](<D:/Week 2/todo-list-react/node_modules/@supabase/postgrest-js/src/PostgrestQueryBuilder.ts:1749>), original lines **1749–1749**.

```typescript
    const method = 'DELETE'
```


Dependency implementation, not a handwritten application fetch call. Reads return rows/count; writes request returned rows. result.error is checked before local acknowledgement. See section 5 for application call sites.


## 8. PostgreSQL schema, intermediate and advanced SQL


### Expected base schema


Source: [supabase/migrations/20261111_phase1_task_details.sql:59](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:59>), original lines **59–75**.

```sql
    for expected in select * from (values
      ('id',         'pg_catalog.int8',        true,  'd'),
      ('user_id',    'pg_catalog.uuid',        true,  ''),
      ('title',      'pg_catalog.text',        false, ''),
      ('priority',   'pg_catalog.text',        false, ''),
      ('deadline',   'pg_catalog.date',        false, ''),
      ('completed',  'pg_catalog.bool',        false, ''),
      ('created_at', 'pg_catalog.timestamptz', true,  '')
    ) as columns(name, type_name, required, identity_mode) loop
      if not exists (select 1 from pg_attribute a where a.attrelid = task_table
        and a.attname = expected.name and a.attnum > 0 and not a.attisdropped
        and a.atttypid = expected.type_name::regtype and a.atttypmod = -1
        and a.attnotnull = expected.required and a.attidentity::text = expected.identity_mode
        and a.attgenerated = '') then
        raise exception 'Unexpected tasks.% definition. No automatic conversion allowed.', expected.name;
      end if;
    end loop;
```


This VALUES list validates existing columns; it is **not CREATE TABLE**. int8 is bigint; uuid identifies owners; date is a calendar date; timestamptz is an instant. The boolean field records expected NOT NULL and identity mode d means BY DEFAULT. Source expectations do not prove live schema state.


### Primary key, INNER JOIN and nested SELECT


Source: [supabase/migrations/20261111_phase1_task_details.sql:76](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:76>), original lines **76–83**.

```sql
    if pg_get_serial_sequence('public.tasks', 'id') is null or not exists (
      select 1 from pg_constraint c join pg_index i on i.indexrelid = c.conindid
      where c.conrelid = task_table and c.contype = 'p'
      and i.indisvalid and i.indisready and i.indislive
      and c.convalidated and c.conkey = array[(select attnum from pg_attribute
        where attrelid = task_table and attname = 'id')]::smallint[]
    ) then
      raise exception 'Expected an identity sequence and a primary key on id alone.';
```


Unqualified JOIN means INNER JOIN between pg_constraint and pg_index. EXISTS is a subquery. The nested SELECT obtains the id-column position. The code validates a pre-existing primary key and sequence; it does not create an auth.users foreign key.


### RLS and aggregate COUNT


Source: [supabase/migrations/20261111_phase1_task_details.sql:91](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:91>), original lines **91–110**.

```sql
    -- Require exactly the four inspected policies, including role and predicate.
    -- Strip formatting only; logically equivalent policies still need review.
    if (select count(*) from pg_policy where polrelid = task_table) <> 4 then
      raise exception 'Expected exactly four reviewed owner-only task policies.';
    end if;
    for expected in select * from (values
      ('users_view_own_tasks',   'r', 'auth.uid=user_id', null::text),
      ('users_insert_own_tasks', 'a', null::text,        'auth.uid=user_id'),
      ('users_update_own_tasks', 'w', 'auth.uid=user_id','auth.uid=user_id'),
      ('users_delete_own_tasks', 'd', 'auth.uid=user_id', null::text)
    ) as policies(name, command, using_expression, check_expression) loop
      if not exists (select 1 from pg_policy p where p.polrelid = task_table
        and p.polname = expected.name and p.polcmd::text = expected.command
        and p.polpermissive and p.polroles = array[authenticated_role]::oid[]
        and regexp_replace(pg_get_expr(p.polqual, p.polrelid), '[[:space:]()]', '', 'g')
            is not distinct from expected.using_expression
        and regexp_replace(pg_get_expr(p.polwithcheck, p.polrelid), '[[:space:]()]', '', 'g')
            is not distinct from expected.check_expression) then
        raise exception 'Policy % differs from the inspected ownership policy.', expected.name;
      end if;
```


The script expects four existing authenticated owner policies, checking USING/WITH CHECK expressions. count(*) explicitly aggregates policy rows. IS NOT DISTINCT FROM is null-safe comparison, not SELECT DISTINCT. No CREATE POLICY is implied.


### Schema additions, function, trigger and indexes


Source: [supabase/migrations/20261111_phase1_task_details.sql:213](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:213>), original lines **213–230**.

```sql
    if phase = 0 then
      alter table public.tasks add column if not exists details jsonb not null default '{}'::jsonb;
      alter table public.tasks add column if not exists updated_at timestamptz not null default now();
      alter table public.tasks alter column priority set default 'Medium';
      -- Also remove PUBLIC TRUNCATE. Phase 1 detects inherited grants remaining.
      revoke truncate on table public.tasks from public, anon, authenticated;
      if function_oid is null then
        execute format('create function public.myspace_touch_task() returns trigger
          language plpgsql volatile security invoker
          set search_path = pg_catalog, public as %L', expected_body);
      end if;
      if not exists (select 1 from pg_trigger where tgrelid = task_table
                     and tgname = 'myspace_task_updated_at') then
        create trigger myspace_task_updated_at before insert or update on public.tasks
          for each row execute function public.myspace_touch_task();
      end if;
      create index if not exists myspace_tasks_user_deadline on public.tasks(user_id, deadline);
      create index if not exists myspace_tasks_user_created on public.tasks(user_id, created_at desc);
```


ADD COLUMN extends tasks; NOT NULL/DEFAULT constrain added columns. TRUNCATE is revoked. A reviewed function and BEFORE INSERT OR UPDATE row trigger are created if absent. B-tree indexes support owner/deadline and owner/creation queries. This DDL was not executed.


### Timestamp function body


Source: [supabase/migrations/20261111_phase1_task_details.sql:24](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:24>), original lines **24–31**.

```sql
  expected_body constant text := $body$begin
  if tg_op = 'INSERT' then
    new.updated_at := clock_timestamp();
  else
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  end if;
  return new;
end;$body$;
```


INSERT uses server time. UPDATE uses GREATEST(server time, old timestamp plus one microsecond), ensuring advancing versions. GREATEST is scalar, not SQL aggregate MAX. PL/pgSQL IF/ELSE and RETURN NEW define row-trigger behaviour.


### CTE and JOIN in schema inspection


Source: [supabase/inspect-phase7-collaboration.sql:1](<D:/Week 2/todo-list-react/supabase/inspect-phase7-collaboration.sql:1>), original lines **1–9**.

```sql
-- READ ONLY. Review existing equivalents before proposing collaboration DDL.
-- This query does not create tables, change policies, read user content or invite anyone.
with targets as (
  select c.oid,n.nspname as schema_name,c.relname as table_name,c.relrowsecurity,c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where c.relkind in ('r','p') and n.nspname not in ('pg_catalog','information_schema','auth','storage','realtime')
    and (c.relname in ('tasks','profiles','projects','workspaces','workspace_members','workspace_invitations','invitations','comments','task_comments','shared_tasks')
      or c.relname like 'collab\_%' escape '\')
)
```


WITH targets AS creates a CTE over catalog metadata. A JOIN relates relations to schemas. Names such as projects/workspaces are lookup candidates, not proof those cloud tables exist or collaboration is implemented.


### Correlated subqueries and JSON aggregation


Source: [supabase/inspect-phase7-collaboration.sql:13](<D:/Week 2/todo-list-react/supabase/inspect-phase7-collaboration.sql:13>), original lines **13–22**.

```sql
  'tables',coalesce((select jsonb_agg(jsonb_build_object(
    'schema',t.schema_name,'table',t.table_name,
    'rls_enabled',t.relrowsecurity,'rls_forced',t.relforcerowsecurity,
    'columns',(select jsonb_agg(jsonb_build_object('name',column_name,'type',udt_name,'nullable',is_nullable,'default',column_default) order by ordinal_position) from information_schema.columns where table_schema=t.schema_name and table_name=t.table_name),
    'policies',(select jsonb_agg(jsonb_build_object('name',policyname,'roles',roles,'command',cmd,'using',qual,'with_check',with_check)) from pg_policies where schemaname=t.schema_name and tablename=t.table_name),
    'constraints',(select jsonb_agg(jsonb_build_object('name',conname,'definition',pg_get_constraintdef(oid))) from pg_constraint where conrelid=t.oid),
    'indexes',(select jsonb_agg(indexdef) from pg_indexes where schemaname=t.schema_name and tablename=t.table_name),
    'client_grants',(select jsonb_agg(jsonb_build_object('role',grantee,'privilege',privilege_type)) from information_schema.role_table_grants where table_schema=t.schema_name and table_name=t.table_name and grantee in ('anon','authenticated','PUBLIC')),
    'triggers',(select jsonb_agg(pg_get_triggerdef(oid)) from pg_trigger where tgrelid=t.oid and not tgisinternal)
  ) order by t.schema_name,t.table_name) from targets t),'[]'::jsonb)
```


Inner SELECTs reference outer t, making correlated subqueries. jsonb_agg collects metadata rows; coalesce supplies an empty fallback. ORDER BY inside the aggregate controls array order. These are schema-report aggregates, not task productivity SQL.


### Transaction opening


Source: [supabase/migrations/20261111_phase1_task_details.sql:5](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:5>), original lines **5–8**.

```sql
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
set local search_path = pg_catalog, public;
```


BEGIN opens the PostgreSQL transaction; SET LOCAL timeouts are transaction-scoped. Exceptions can abort the migration. Browser IndexedDB transactions are a different system.


### Transaction commit


Source: [supabase/migrations/20261111_phase1_task_details.sql:264](<D:/Week 2/todo-list-react/supabase/migrations/20261111_phase1_task_details.sql:264>), original lines **264–264**.

```sql
commit;
```


COMMIT is the migration ending, not evidence it has run. Verification uses BEGIN at line 7 and ROLLBACK at line 200 to undo synthetic rows.

Explicit SQL aggregate evidence also includes [supabase/verify-task-cloud-sync.sql:166](<D:/Week 2/todo-list-react/supabase/verify-task-cloud-sync.sql:166>) (array_agg). Not found in the six inspected SQL files: GROUP BY, HAVING, LEFT/RIGHT/FULL JOIN, SUM/AVG/MIN/MAX aggregate calls, SELECT DISTINCT, raw LIMIT, OVER/ROW_NUMBER/RANK/DENSE_RANK/PARTITION BY, CREATE VIEW and FOREIGN KEY/REFERENCES definitions. Foreign-key existence is checked, not established. SDK limit and JS Set/reduce operations are distinct evidence.


## 9. IndexedDB


### Creation, stores and indexes


Source: [src/lib/db.js:1](<D:/Week 2/todo-list-react/src/lib/db.js:1>), original lines **1–35**.

```javascript
import { openDB } from 'idb'
import { cloudDetails, equal, localTaskId, metadataKey, newRevision, olderVersion, sameId, splitLocalTask } from './taskPersistence.js'

const DB_NAME = 'daily-task-manager'
const DB_VERSION = 6
const STORES = ['tasks', 'syncQueue', 'taskAliases', 'cloudSnapshots', 'activity', 'taskMeta', 'preservationConflicts', 'uploadAttempts', 'syncState', 'backups', 'habits', 'habitCompletions', 'habitSyncQueue']
const key = metadataKey

export const dbPromise = openDB(DB_NAME, DB_VERSION, {
  upgrade(db, oldVersion, _newVersion, tx) {
    // openDB reports the failed upgrade; also consume idb's transaction promise
    // so an intentional preservation abort is not an unhandled rejection.
    void tx.done.catch(() => {})
    if (oldVersion < 1) db.createObjectStore('tasks', { keyPath: 'id' }).createIndex('user_id', 'user_id')
    if (oldVersion < 2) db.createObjectStore('syncQueue', { keyPath: 'queueId', autoIncrement: true }).createIndex('user_id', 'user_id')
    if (oldVersion < 3) db.createObjectStore('taskAliases')
    if (oldVersion < 4) {
      db.createObjectStore('cloudSnapshots')
      db.createObjectStore('activity', { keyPath: 'id' }).createIndex('user_id', 'user_id')
    }
    if (oldVersion < 5) {
      for (const name of ['taskMeta', 'preservationConflicts', 'uploadAttempts']) {
        db.createObjectStore(name, { keyPath: 'key' }).createIndex('user_id', 'user_id')
      }
      db.createObjectStore('syncState', { keyPath: 'user_id' })
      db.createObjectStore('backups', { keyPath: 'backupId', autoIncrement: true }).createIndex('user_id', 'user_id')
    }
    if (oldVersion < 6) {
      db.createObjectStore('habits', { keyPath: 'id' }).createIndex('user_id', 'user_id')
      db.createObjectStore('habitCompletions', { keyPath: 'id' }).createIndex('user_id', 'user_id')
      db.createObjectStore('habitSyncQueue', { keyPath: 'queueId', autoIncrement: true }).createIndex('user_id', 'user_id')
      // Capture the pre-upgrade database in the same version-change transaction.
      // If the checkpoint fails, abort the upgrade rather than risk losing local data.
      if (oldVersion > 0) void captureUpgrade(tx, oldVersion).catch(() => { try { tx.abort() } catch { /* already aborted */ } })
    }
```


idb wraps IndexedDB promises. Database daily-task-manager version 6 contains tasks, queue, metadata, checkpoints and habit stores. keyPath identifies records; the user_id index enables owner reads. Version upgrades add stores and preserve pre-upgrade data.


### Read local tasks


Source: [src/lib/db.js:167](<D:/Week 2/todo-list-react/src/lib/db.js:167>), original lines **167–181**.

```javascript
export async function getLocalTasks(owner, { includeArchived = false } = {}) {
  const db = await dbPromise
  const tx = db.transaction(['tasks', 'taskMeta'], 'readonly')
  const raw = await tx.objectStore('tasks').index('user_id').getAll(owner)
  const result = []
  for (const task of raw) {
    const item = hydrated(task, await metaFor(tx, owner, task.id))
    if (includeArchived || !item.localMeta.archived) result.push(item)
  }
  await tx.done
  return result.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
}
export async function getLocalTask(owner, taskId) {
  const db = await dbPromise
  const tx = db.transaction(['tasks', 'taskMeta', 'taskAliases'], 'readonly')
```


Local owner-scoped reads combine task records and metadata. This is not PostgreSQL SQL or HTTP.


### Task writes and pending-operation queue


Source: [src/lib/db.js:203](<D:/Week 2/todo-list-react/src/lib/db.js:203>), original lines **203–237**.

```javascript
async function changeInTransaction(tx, owner, taskId, input, action) {
  taskId = await resolveId(tx, owner, taskId)
  const tasks = tx.objectStore('tasks'), queue = tx.objectStore('syncQueue')
  const before = await tasks.get(taskId)
  if (before && before.user_id !== owner) throw new Error('Cannot change another userâ€™s local task.')
  if (input && input.user_id !== owner) throw new Error('Task ownership does not match the current user.')
  const meta = await metaFor(tx, owner, taskId)
  const pending = (await queue.index('user_id').getAll(owner)).filter((op) => sameId(op.task_id, taskId))
  const baseline = await tx.objectStore('cloudSnapshots').get(key(owner, taskId))
  const split = input ? splitLocalTask({ ...input, id: taskId,
    ...(input.details === undefined && before?.details !== undefined ? { details: before.details } : {}) }, meta) : { meta }
  const revision = newRevision()
  const nextMeta = { ...split.meta, localRevision: revision, archived: false, deleted: !input }
  if (input) {
    nextMeta.detailsLocalOnly = split.task.details !== undefined && (baseline?.details === undefined || !equal(cloudDetails(split.task), cloudDetails(baseline)))
    await tasks.put(split.task)
  } else await tasks.delete(taskId) // Explicit user CRUD; the pre-change checkpoint is retained.
  await putMeta(tx, owner, taskId, nextMeta)
  for (const op of pending) await queue.delete(op.queueId)
  await queue.add({ user_id: owner, task_id: taskId, type: input ? 'upsert' : 'delete',
    task: input ? split.task : null, revision, localRevision: revision,
    base: pending.length ? pending[0].base : baseline || null,
    requiresReview: pending.some((op) => op.requiresReview),
    remote_id: pending.find((op) => op.remote_id != null)?.remote_id ?? meta.remoteId,
    sent_task: pending.find((op) => op.sent_task)?.sent_task,
    legacyInsertUnknown: pending.some((op) => op.legacyInsertUnknown),
  })
  if (input || before) await tx.objectStore('activity').put({ id: newRevision(), user_id: owner,
    title: (input || before).title, task_id: taskId, completed: Boolean(input?.completed), created_at: new Date().toISOString(), action: action || (!input ? 'Deleted' : !before ? 'Created' :
      input.completed && !before.completed ? 'Completed' : !input.completed && before.completed ? 'Reopened' : 'Updated') })
}
export function commitTaskChanges(owner, changes) {
  return write(owner, 'before-local-change', async (tx) => {
    for (const change of changes) await changeInTransaction(tx, owner, change.taskId, change.task || null)
  })
```


Ownership is checked. put saves a task, delete handles explicit deletion, and metadata gets a new revision. Existing pending operations are folded into the new operation while retaining baseline and remote ID. Activity records reflect real mutations. commitTaskChanges wraps all changes in preservation.


### Atomic preservation wrapper


Source: [src/lib/db.js:69](<D:/Week 2/todo-list-react/src/lib/db.js:69>), original lines **69–85**.

```javascript
async function write(owner, reason, callback) {
  if (!owner || owner === '__database_upgrade__') throw new Error('A user is required for local preservation.')
  const db = await dbPromise
  const tx = db.transaction(STORES, 'readwrite', { durability: 'strict' })
  try {
    // Fail closed: no normalization/reconciliation/upload preparation without a backup.
    const backupId = await checkpoint(tx, owner, reason)
    await normalizeUser(tx, owner)
    const result = await callback(tx, backupId)
    await tx.done
    return result
  } catch (error) {
    try { tx.abort() } catch { /* transaction may already have aborted */ }
    await tx.done.catch(() => {})
    throw error
  }
}
```


readwrite opens a local transaction. checkpoint happens before mutation; tx.done confirms commit. catch aborts on failure. This is atomic across local stores, not a distributed transaction with Supabase.


## 10. Offline synchronization


### Local-first mutation


Source: [src/hooks/useTasks.js:111](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:111>), original lines **111–129**.

```javascript
  function mutate(buildChanges) {
    const owner = userId
    const job = async () => {
      if (!owner || activeUser.current !== owner) return false
      setError('')
      try {
        const changes = await buildChanges(owner)
        if (!changes.length || activeUser.current !== owner) return false
        await commitTaskChanges(owner, changes)
        await refreshLocal()
        void sync()
        return true
      } catch (failure) {
        if (activeUser.current === owner) setError(failure.message)
        return false
      }
    }
    mutations.current = mutations.current.then(job, job)
    return mutations.current
```


mutate captures the current owner, commits changes, refreshes React and requests sync. Promise chaining serializes mutations. Failures become visible errors and false return values, protecting drafts from closing on failed saves.


### Task creation and completion


Source: [src/hooks/useTasks.js:132](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:132>), original lines **132–154**.

```javascript
  function changesForCompletion(task, completed) {
    const details = taskDetails(task)
    const updated = { ...task, completed, details: { ...details,
      status: completed ? 'completed' : 'pending', completedAt: completed ? new Date().toISOString() : null } }
    const next = completed ? nextOccurrence(updated) : null
    if (next) updated.localMeta = { ...task.localMeta, nextOccurrenceCreated: true }
    return [{ taskId: task.id, task: updated }, ...(next ? [{ taskId: next.id, task: next }] : [])]
  }

  function saveTask(values, id) {
    return mutate(async (owner) => {
      const existing = id ? await getLocalTask(owner, id) : null
      if (id && !existing) throw new Error('This task was deleted. Close the editor and refresh your tasks.')
      const task = validateTask({ ...existing, ...values, id: existing?.id || `local-${crypto.randomUUID()}`,
        user_id: owner, created_at: existing?.created_at || new Date().toISOString() })
      if (task.completed && !existing?.completed) return changesForCompletion(task, true)
      return [{ taskId: task.id, task }]
    })
  }
  const toggleTask = (id) => mutate(async (owner) => {
    const task = await getLocalTask(owner, id)
    return task ? changesForCompletion(task, !task.completed) : []
  })
```


Completion sets completed, status and completedAt together. Recurrence can create another local task. A new task uses local-UUID identity and authenticated user_id; existing tasks retain their identity.


### Schema capability and reconciliation


Source: [src/hooks/useTasks.js:43](<D:/Week 2/todo-list-react/src/hooks/useTasks.js:43>), original lines **43–66**.

```javascript
      try {
        do {
          requested.current = false
          // Inspect optional fields with a read-only request. The existing task API
          // continues working until the reviewed migration has been applied.
          const capability = await supabase.from('tasks').select('details,updated_at').limit(0)
          const supportsDetails = !capability.error
          if (capability.error && !['42703', 'PGRST204'].includes(capability.error.code)) throw capability.error
          if (!isCurrent() || !navigator.onLine) return
          setDetailsEnabled(supportsDetails)
          const cloud = await fetchCloudTasks(supabase, userId, isCurrent)
          if (!isCurrent() || !cloud) return
          await reconcileTasks(userId, cloud)
          await refreshLocal()
          // A connectivity change must stop the worker from draining tasks
          // added offline while an earlier request was still in flight.
          await syncTasks(supabase, userId, () => isCurrent() && navigator.onLine, supportsDetails)
          if (!isCurrent()) return
          await refreshLocal()
        } while (requested.current && isCurrent() && navigator.onLine)
      } catch (failure) {
        if (isCurrent()) {
          if (failure instanceof SyncConflictError) setConflict(failure)
          setSyncError(failure instanceof SyncConflictError ? failure.message : `Cloud sync failed. Local changes are saved. ${failure.message}`)
```


limit(0) probes optional columns without reading task rows. Recognized missing-column errors allow legacy support. Fetch/reconcile/refresh precede uploads. Session and connectivity checks prevent a superseded worker from continuing.


### Exact uploaded-operation checks


Source: [src/lib/db.js:285](<D:/Week 2/todo-list-react/src/lib/db.js:285>), original lines **285–303**.

```javascript
export function acknowledgeOperation(operation, cloudTask) {
  if (operation.type === 'upsert' && !cloudTask) return Promise.reject(new Error('The server did not confirm the uploaded task. The operation was kept.'))
  return write(operation.user_id, 'before-sync-acknowledgement', async (tx) => {
    const owner = operation.user_id, queue = tx.objectStore('syncQueue'), tasks = tx.objectStore('tasks')
    const id = await resolveId(tx, owner, operation.task_id)
    const meta = await metaFor(tx, owner, id)
    const pending = (await queue.index('user_id').getAll(owner)).filter((op) => sameId(op.task_id, id) || sameId(op.task_id, operation.task_id))
    const exact = pending.find((op) => op.queueId === operation.queueId && (!operation.revision || op.revision === operation.revision))
    const newer = pending.filter((op) => !exact || op.queueId !== exact.queueId)
    const attempt = operation.attemptId ? await tx.objectStore('uploadAttempts').get(operation.attemptId) : null
    const sentDetails = attempt?.detailsEnabled ?? operation.sent_details_enabled ?? false
    if (cloudTask) {
      if (cloudTask.user_id !== owner || !sameId(cloudTask.id, operation.remote_id ?? id)) throw new Error('Cloud acknowledgement identity did not match the uploaded task.')
      const sentTask = attempt?.payload || operation.wirePayload || operation.task
      if (sentTask && !['title', 'priority', 'completed', 'deadline'].every((field) => (sentTask[field] ?? null) === (cloudTask[field] ?? null))) {
        throw new Error('The server did not confirm the exact task fields. The operation was kept.')
      }
      if (sentDetails && !equal(cloudDetails(cloudTask), cloudDetails({ details: attempt?.payload.details ?? operation.wirePayload?.details }))) {
        throw new Error('The server did not confirm the exact advanced details. The operation was kept.')
```


The acknowledgement compares queued revisions, owner/ID and exact returned fields. An incorrect response is not allowed to erase pending work.


### Preserve newer local edits


Source: [src/lib/db.js:310](<D:/Week 2/todo-list-react/src/lib/db.js:310>), original lines **310–336**.

```javascript
      await tx.objectStore('cloudSnapshots').put(cloudTask, key(owner, cloudTask.id))
      const before = await tasks.get(id)
      const sameHead = !operation.localRevision || operation.localRevision === meta.localRevision
      const currentDetails = before?.details
      const clean = splitLocalTask(cloudTask, meta).task
      const display = !sentDetails && currentDetails !== undefined ? { ...clean, details: currentDetails } : clean
      if (!sameId(id, cloudTask.id)) {
        await tx.objectStore('taskAliases').put(cloudTask.id, key(owner, operation.task_id))
        if (before) await tasks.delete(id) // Preserved by checkpoint; logical record moves to its remote identity.
      }
      if (before && !meta.deleted && newer.every((op) => op.type !== 'delete')) {
        await tasks.put(newer.length || !sameHead ? { ...before, id: cloudTask.id } : display)
      }
      const nextMeta = { ...meta, remoteId: cloudTask.id,
        detailsLocalOnly: currentDetails !== undefined && (!sentDetails || !equal(currentDetails, cloudDetails(cloudTask))),
        needsDetailsReview: !sentDetails && cloudTask.details !== undefined && currentDetails !== undefined && !equal(currentDetails, cloudDetails(cloudTask)) }
      await putMeta(tx, owner, cloudTask.id, nextMeta)
      for (const op of newer) {
        const canAdvance = equal(op.base || null, operation.base || null) || (localTaskId(operation.task_id) && !op.base)
        await queue.put({ ...op, task_id: cloudTask.id, remote_id: cloudTask.id,
          task: op.task ? { ...op.task, id: cloudTask.id } : null,
          ...(canAdvance ? { base: cloudTask } : {}),
          requiresReview: op.requiresReview || nextMeta.needsDetailsReview, revision: newRevision() })
      }
    }
    if (exact) await queue.delete(exact.queueId)
    if (attempt) await tx.objectStore('uploadAttempts').put({ ...attempt, state: 'acknowledged', finished_at: new Date().toISOString() })
```


Cloud snapshots and task aliases are updated. A late response retains the newer local head. Only the exact acknowledged queue item is removed; other pending edits get appropriate baseline handling. This avoids replacing local changes wholesale.

Further entry points: [src/lib/sync.js:79](<D:/Week 2/todo-list-react/src/lib/sync.js:79>) checkpoints before sync; [src/lib/sync.js:104](<D:/Week 2/todo-list-react/src/lib/sync.js:104>) reads the target row; [src/lib/sync.js:114](<D:/Week 2/todo-list-react/src/lib/sync.js:114>) uses insert witnesses for retries; [src/lib/sync.js:147](<D:/Week 2/todo-list-react/src/lib/sync.js:147>) rejects untrusted/stale baselines; [src/lib/db.js:345](<D:/Week 2/todo-list-react/src/lib/db.js:345>) reconciles cloud snapshots; [src/lib/db.js:494](<D:/Week 2/todo-list-react/src/lib/db.js:494>) restores preserved tasks as copies. Local checkpoints remain in the same device storage.


## 11. Authentication


### Signup and login


Source: [src/hooks/useAuth.js:60](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:60>), original lines **60–87**.

```javascript
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        })

        if (error) throw error

        if (data.session) {
          setAuthMessage('Account created successfully!')
        } else {
          setAuthMessage(
            'Account created! Please check your email and confirm your account before logging in.'
          )
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        })

        if (error) throw error
      }
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthSubmitting(false)
```


signUp sends entered values to Supabase Auth. A returned session permits immediate login; otherwise confirmation may be required. signInWithPassword signs in. Error results are thrown into catch for display; finally clears submitting state. Variables shown are not real credentials.


### Session event handling


Source: [src/hooks/useAuth.js:18](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:18>), original lines **18–38**.

```javascript
  useEffect(() => {
    const observer = observeAuthSession(supabase.auth, {
      onSession: session => setUser(session?.user ?? null),
      onLoading: setAuthLoading,
      onError: setAuthSessionError,
      onEvent: (event, session) => {
        if (!session && event === 'SIGNED_OUT') setAuthMode('login')
        if (event === 'PASSWORD_RECOVERY') {
          setAuthMode('reset')
          setAuthMessage('')
          setAuthError('')
        }
      },
    })
    sessionObserver.current = observer

    return () => {
      observer.unsubscribe()
      if (sessionObserver.current === observer) sessionObserver.current = null
    }
  }, [])
```


The observer copies session.user into React. SIGNED_OUT chooses login; PASSWORD_RECOVERY chooses reset. Cleanup unsubscribes. That user ID scopes task loading.


### Session timeout and race protection


Source: [src/lib/authSession.js:5](<D:/Week 2/todo-list-react/src/lib/authSession.js:5>), original lines **5–30**.

```javascript
export function observeAuthSession(auth, { onSession, onEvent, onLoading, onError }, { timeoutMs = 15000 } = {}) {
  let stopped = false, version = 0, timer
  const clear = () => { clearTimeout(timer); timer = undefined }
  async function retry() {
    if (stopped) return
    const request = ++version
    const current = () => !stopped && request === version
    clear(); onError(''); onLoading(true)
    timer = setTimeout(() => {
      if (!current()) return
      version++; clear(); onError(sessionCheckMessage); onLoading(false)
    }, timeoutMs)
    try {
      const result = await auth.getSession()
      if (!current()) return
      if (result.error) throw result.error
      clear(); onSession(result.data?.session ?? null); onLoading(false)
    } catch {
      if (!current()) return
      clear(); onError(sessionCheckMessage); onLoading(false)
    }
  }
  void retry()
  const { data: { subscription } } = auth.onAuthStateChange((event, session) => {
    if (stopped) return
    version++; clear(); onError(''); onSession(session ?? null)
```


Version counters make earlier getSession requests irrelevant after a new authentication event. current is a closure. A failure shows recovery without deleting local data.


### Forgot password


Source: [src/hooks/useAuth.js:110](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:110>), original lines **110–127**.

```javascript
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        {
          redirectTo: import.meta.env.VITE_PASSWORD_RESET_REDIRECT_URL ||
            (window.location.protocol === 'file:' ? undefined : new URL(import.meta.env.BASE_URL, window.location.href).href),
        }
      )

      if (error) throw error

      setAuthMessage(
        'Password reset link sent! Please check your email.'
      )
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthSubmitting(false)
```


resetPasswordForEmail requests email recovery with configured/fallback redirect. Configuration names are shown, not values. Actual delivery and allowed redirect settings remain unverified.


### Password update


Source: [src/hooks/useAuth.js:147](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:147>), original lines **147–167**.

```javascript
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (error) throw error

      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError

      setNewPassword('')
      setPassword('')
      setAuthMode('login')

      setAuthMessage(
        'Password updated successfully! Please login with your new password.'
      )
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthSubmitting(false)
```


updateUser changes the password for the session. signOut follows; form strings are cleared and login selected. This is Auth-service behaviour, not an UPDATE to public.tasks.


### Logout


Source: [src/hooks/useAuth.js:175](<D:/Week 2/todo-list-react/src/hooks/useAuth.js:175>), original lines **175–183**.

```javascript
  async function handleLogout() {
    setAuthError('')

    const { error } = await supabase.auth.signOut()

    if (error) {
      setAuthError(error.message)
    }
  }
```


signOut removes the SDK session; errors are surfaced. No password table or custom password hashing is implemented in React.


## 12. Advanced JavaScript and productivity rules


### Search, filter and sorting


Source: [src/lib/tasks.js:57](<D:/Week 2/todo-list-react/src/lib/tasks.js:57>), original lines **57–76**.

```javascript
export function filterTasks(tasks, options = {}) {
  const { search = '', status = 'All', priority = 'All', category = 'All', project = 'All', sort = 'newest' } = options
  const query = search.trim().toLowerCase()
  const today = localDate()
  const result = tasks.filter((task) => {
    const details = taskDetails(task)
    const matchesStatus = status === 'All' || (status === 'Pending' && !task.completed) ||
      (status === 'Completed' && task.completed) || (status === 'Today' && task.deadline === today) ||
      (status === 'Overdue' && !task.completed && task.deadline && task.deadline < today)
    return matchesStatus && (priority === 'All' || task.priority === priority) &&
      (category === 'All' || details.category === category) && (project === 'All' || details.project === project) &&
      [task.title, details.notes || '', details.project || '', details.category || '', ...details.tags].join(' ').toLowerCase().includes(query)
  })
  const rank = { High: 0, Medium: 1, Low: 2 }
  return result.sort((a, b) => {
    if (sort === 'priority') return rank[a.priority] - rank[b.priority] || (a.deadline || '9999').localeCompare(b.deadline || '9999')
    if (sort === 'deadline') return (a.deadline || '9999').localeCompare(b.deadline || '9999')
    if (sort === 'title') return a.title.localeCompare(b.title)
    return (b.created_at || '').localeCompare(a.created_at || '')
  })
```


Destructuring supplies defaults; the predicate closes over options/query. Searching combines task fields and tags. sort is a JS array operation after filtering, not a database ORDER BY.


### Map/filter/reduce for report totals


Source: [src/lib/progress.js:65](<D:/Week 2/todo-list-react/src/lib/progress.js:65>), original lines **65–73**.

```javascript
  const daily=dates.map(date=>{
    const rewards=awards.filter(row=>!row.suppressed && row.date===date),sessions=snapshot.sessions.filter(row=>!row.recovered && row.mode==='focus' && dated(row.ended_at,today)===date && Number.isFinite(row.elapsedMs) && row.elapsedMs>=0 && row.elapsedMs<=row.plannedMs)
    let scheduled=0,done=0
    for(const habit of valid){try{if(isHabitScheduled(habit,date)){scheduled++;const status=habitDayStatus(habit,snapshot.completions.filter(row=>String(row.habit_id)===String(habit.id)),date);if(status.completed && !status.needsReview)done++}}catch{/* Preserve invalid records without fabricating completion. */}}
    return {date,tasks:rewards.filter(row=>row.kind==='task').length,habitAwards:rewards.filter(row=>row.kind==='habit').length,scheduledHabits:scheduled,completedHabits:done,focusMinutes:Math.floor(sessions.reduce((sum,row)=>sum+row.elapsedMs,0)/60000),completedFocus:sessions.filter(row=>row.outcome==='completed').length,xp:rewards.reduce((sum,row)=>sum+row.xp,0)}
  })
  const totals=daily.reduce((result,row)=>{for(const key of ['tasks','scheduledHabits','completedHabits','focusMinutes','completedFocus','xp'])result[key]+=row[key];return result},{tasks:0,scheduledHabits:0,completedHabits:0,focusMinutes:0,completedFocus:0,xp:0})
  const current=snapshot.tasks.filter(task=>!task.localMeta?.archived),completed=current.filter(task=>task.completed).length
  return {format:1,from,to:today,days,daily,totals:{...totals,habitRate:totals.scheduledHabits?Math.round(totals.completedHabits/totals.scheduledHabits*100):null},backlog:{total:current.length,completed,pending:current.length-completed,overdue:current.filter(task=>!task.completed && task.deadline && task.deadline<today).length},undatedCompletions:progressTotals(awards).undated}
```


map produces daily report objects; filter selects rewards and sessions; reduce sums durations and XP. These computations do not prove SQL SUM/AVG/GROUP BY.


### JSON comparison and cloud whitelist


Source: [src/lib/taskPersistence.js:8](<D:/Week 2/todo-list-react/src/lib/taskPersistence.js:8>), original lines **8–22**.

```javascript
export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
  return JSON.stringify(value)
}
export const equal = (a, b) => stableStringify(a) === stableStringify(b)

export function cloudDetails(task) {
  const input = task?.details && typeof task.details === 'object' ? task.details : {}
  return Object.fromEntries(CLOUD_DETAIL_FIELDS.filter((key) => input[key] !== undefined).map((key) => [key,
    key === 'subtasks' && Array.isArray(input[key])
      ? input[key].map(({ id, title, completed }) => ({ id, title, completed: Boolean(completed) }))
      : structuredClone(input[key])]))
}

```


Stable recursive JSON serialization normalizes key order for comparisons. cloudDetails maps an allowlist and copies approved fields, limiting the cloud payload.


### Time-based focus calculation


Source: [src/lib/personal.js:22](<D:/Week 2/todo-list-react/src/lib/personal.js:22>), original lines **22–25**.

```javascript
export function remainingFocus(state, now=Date.now()) {
  if(!state)return 0
  return state.status==='running'?Math.max(0,Math.min(state.durationMs,state.deadline-now)):state.remainingMs
}
```


Running timer time is derived from deadline minus the current timestamp. Animation/interval ticks are not the time source, supporting recovery from tab inactivity.


### Habit scheduling


Source: [src/lib/habits.js:75](<D:/Week 2/todo-list-react/src/lib/habits.js:75>), original lines **75–82**.

```javascript
export function isHabitScheduled(habit, date) {
  if (!date || !validDate(date) || date < habitStartDate(habit, date)) return false
  const rule = habitRuleOn(habit, date)
  return rule.frequency === 'daily' || rule.weekdays.includes(new Date(`${date}T12:00:00`).getDay())
}
export function completionStatus(habit, row, date = localDate()) {
  const rule = habitRuleOn(habit, date)
  // The target/type captured when this occurrence began remains its contract.
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### Habit streaks


Source: [src/lib/habits.js:97](<D:/Week 2/todo-list-react/src/lib/habits.js:97>), original lines **97–104**.

```javascript
export function habitStreaks(habit, rows, today = localDate()) {
  requireDate(today)
  const validDates = rows.map(completionDate).filter(Boolean)
  const start = habitStartDate(habit, validDates.sort()[0] || today)
  const byDate = new Map()
  for (const row of rows.filter((item) => !item.localMeta?.archived)) {
    const date = completionDate(row); if (!date) continue
    byDate.set(date, [...(byDate.get(date) || []), row])
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### Planner capacity


Source: [src/lib/planner.js:37](<D:/Week 2/todo-list-react/src/lib/planner.js:37>), original lines **37–43**.

```javascript
export function plannerCapacity(source,input,selectedKeys,estimates={}){
  const options=plannerOptions(input),windowMinutes=minutes(options.end)-minutes(options.start)
  const busyMinutes=plannerEvents(source,options.date,options).reduce((sum,row)=>sum+row.end-row.start,0)
  const selected=plannerCandidates(source,options.date).filter(row=>selectedKeys.includes(row.key))
  const workMinutes=selected.reduce((sum,row)=>{const value=Number(estimates[row.key]??(row.kind==='task'?options.taskMinutes:options.habitMinutes));if(!Number.isInteger(value)||value<5||value>240)throw new Error('Each time estimate must be a whole number from 5 to 240 minutes.');return sum+value},0)
  return {windowMinutes,busyMinutes,availableMinutes:windowMinutes-busyMinutes,workMinutes,selectedCount:selected.length}
}
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### Project progress


Source: [src/lib/workspace.js:25](<D:/Week 2/todo-list-react/src/lib/workspace.js:25>), original lines **25–30**.

```javascript
export function projectTasks(project,tasks,aliases=[]){
  const identities=taskIdentities({tasks,aliases}),refs=new Set(project.taskRefs),linked=tasks.filter(task=>identities(task.id).some(id=>refs.has(id)) || Boolean(project.legacyLabel && task.details?.project===project.legacyLabel))
  const completed=linked.filter(task=>task.completed).length
  const missing=project.taskRefs.filter(id=>!tasks.some(task=>identities(task.id).includes(id))).length
  return {tasks:linked,completed,total:linked.length,percent:linked.length?Math.round(completed/linked.length*100):0,missing}
}
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### Journal fields


Source: [src/lib/personal.js:15](<D:/Week 2/todo-list-react/src/lib/personal.js:15>), original lines **15–20**.

```javascript
export function journalValues(input) {
  requireDate(input.date)
  if(typeof input.title!=='string' || input.title.trim().length>200)throw new Error('Use a journal title of 200 characters or fewer.')
  if(typeof input.content!=='string' || !input.content.trim() || input.content.length>50000)throw new Error('Write an entry containing 1–50,000 characters.')
  if(input.mood!=='' && !moods.includes(input.mood))throw new Error('Choose a listed mood or leave it unset.')
  return {title:input.title.trim() || 'Daily reflection',content:input.content,date:input.date,mood:input.mood}
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### XP and level formula


Source: [src/lib/progress.js:4](<D:/Week 2/todo-list-react/src/lib/progress.js:4>), original lines **4–6**.

```javascript
export const xpRules={task:20,habit:10,focusPerMinute:2,focusCap:120}
export function dated(value,today){if(typeof value!=='string' || !validDate(value.slice(0,10)))return null;if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value<=today?value:null;const time=Date.parse(value);if(!Number.isFinite(time))return null;const day=localDate(new Date(time));return day<=today?day:null}
export function levelProgress(xp){const total=Math.max(0,Number.isFinite(xp)?xp:0),level=Math.floor(Math.sqrt(total/100))+1,from=100*(level-1)**2,to=100*level**2;return {level,from,to,remaining:to-total,percent:Math.min(99,Math.round((total-from)/(to-from)*100))}}
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### Achievements


Source: [src/lib/progress.js:55](<D:/Week 2/todo-list-react/src/lib/progress.js:55>), original lines **55–59**.

```javascript
export function badges(awards){const totals=progressTotals(awards);return [
  ['first-task','First step','Complete a task.',totals.tasks,1,'tasks'],['ten-tasks','Finding momentum','Complete 10 distinct tasks.',totals.tasks,10,'tasks'],['fifty-tasks','Making space','Complete 50 distinct tasks.',totals.tasks,50,'tasks'],
  ['first-habit','A new rhythm','Complete a habit occurrence.',totals.habits,1,'repeat'],['thirty-habits','Consistency counts','Complete 30 habit occurrences.',totals.habits,30,'repeat'],['habit-streak','Keep showing up','Verify a 7-occurrence habit streak.',totals.streaks,1,'repeat'],
  ['first-focus','Room to think','Complete a focus session.',totals.focus,1,'clock'],['two-hours','Deep work','Complete 120 focus minutes.',totals.focusMinutes,120,'clock'],['level-five','Growing your space','Reach level 5.',levelProgress(totals.xp).level,5,'award']
].map(([id,title,description,value,target,icon])=>({id,title,description,value,target,icon,unlocked:value>=target}))}
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### Notification candidates


Source: [src/lib/notifications.js:9](<D:/Week 2/todo-list-react/src/lib/notifications.js:9>), original lines **9–13**.

```javascript
export function reminderCandidates(source,pref,now=Date.now()){
  if(!pref.values.enabled)return []
  const options=pref.values,today=localDate(new Date(now)),daily=new Date(`${today}T${options.time}:00`).getTime(),since=Date.parse(pref.enabledSince),rows=[],identities=taskIdentities(source)
  const add=(kind,sourceIds,occurrence,title,message,at,route)=>{if(Number.isFinite(at) && at<=now && at>=now-86400000)rows.push({kind,sourceIds,occurrence,title,message,at,route})}
  if(options.tasks && daily<=now)for(const task of source.tasks.filter(row=>!row.completed && row.deadline && row.deadline<=today))add('task',identities(task.id),`${today}:${task.deadline}`,task.title,task.deadline<today?`Overdue since ${task.deadline}`:`Task due today · ${task.deadline}`,daily,'tasks')
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### Preference save revisions


Source: [src/lib/preferenceStore.js:42](<D:/Week 2/todo-list-react/src/lib/preferenceStore.js:42>), original lines **42–55**.

```javascript
export async function savePreferences(owner, patch, expectedRevision, image = null) {
  requireOwner(owner)
  const db = await preferencesDB
  const tx = db.transaction(['accounts', 'history', 'assets'], 'readwrite', { durability: 'strict' })
  try {
    const previous = await tx.objectStore('accounts').get(owner)
    requireFormat(previous)
    if (!previous || previous.revision !== expectedRevision) throw new PreferenceConflictError()
    const unknown = Object.keys(patch).filter((key) => !['companion', 'theme', 'workspace', 'savedThemes'].includes(key))
    if (unknown.length) throw new Error('Unsupported preference section.')
    const values = validatePreferences({ ...previous.values, ...patch,...(patch.workspace?{workspace:{...previous.values.workspace,...patch.workspace}}:{}) })
    if (image) {
      if (!/^[\w-]{1,80}$/.test(image.id) || typeof image.dataUrl !== 'string' ||
          !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image.dataUrl) || image.dataUrl.length > 2800000 ||
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### Appearance/companion sections


Source: [src/components/settings/PreferencesHub.jsx:6](<D:/Week 2/todo-list-react/src/components/settings/PreferencesHub.jsx:6>), original lines **6–9**.

```jsx
export default function PreferencesHub({section,onSection,preferences,user,name,onDraftState,onHome,onPreview}){
  const {t}=useLanguage()
  return <section className="ms-preferences-hub"><div className="ms-preferences-tabs ms-view-switch" role="group" aria-label={t('Preference sections')}>{[['general','Preferences'],['appearance','Appearance'],['companion','My Companion']].map(([id,label])=><button type="button" key={id} data-preference-section={id} aria-pressed={section===id} onClick={()=>onSection(id)}>{t(label)}</button>)}</div>{section==='appearance'?<ThemeStudio preferences={preferences} onPreview={onPreview} onDraftState={onDraftState} embedded/>:section==='companion'?<CompanionStudio preferences={preferences} name={name} onDraftState={onDraftState} onHome={onHome}/>:<PreferencesPage preferences={preferences} user={user} onDraftState={onDraftState} onOpenCompanion={()=>onSection('companion')}/>}</section>
}
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


### Dashboard layout


Source: [src/hooks/useDashboardLayout.js:6](<D:/Week 2/todo-list-react/src/hooks/useDashboardLayout.js:6>), original lines **6–17**.

```javascript
export function useDashboardLayout(owner, onDraftState) {
  const [saved, , status] = useUserPreference(owner, 'dashboard-widgets')
  const [draft, setDraft] = useState(null), [baseline, setBaseline] = useState(null)
  const [busy, setBusy] = useState(false), [issue, setIssue] = useState(''), [message, setMessage] = useState('')
  const mounted = useRef(true), saving = useRef(false), opener = useRef(null)
  const wasEditing = useRef(false)
  useEffect(() => {
    if (wasEditing.current && !draft) opener.current?.focus({ preventScroll: true })
    wasEditing.current = Boolean(draft)
  }, [Boolean(draft)])
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const dirty = Boolean(draft && !sameLayout(draft, baseline.value))
```


This actual function/component connects to its module through hooks and local persistence. It is not proof of cloud synchronization for that module. See the feature table in the technical report for boundaries.


## 13. PWA, Workbox and service workers


### Build and manifest configuration


Source: [vite.config.js:1](<D:/Week 2/todo-list-react/vite.config.js:1>), original lines **1–38**.

```javascript

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',

  plugins: [
    react(),

    VitePWA({
      registerType: 'prompt',
      injectRegister: false,

      manifest: {
        name: 'MySpace',
        short_name: 'MySpace',
        description: 'Your Life. Your Space. Your Progress.',
        theme_color: '#7661d8',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: './',
        icons: [
          { src: 'myspace-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'myspace-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'myspace-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },

      workbox: {
        skipWaiting: false,
        clientsClaim: false,
        navigateFallback: 'index.html',
      },
    }),
  ],
})
```


The React plugin builds JSX. VitePWA configures app identity/icons and Workbox caching. Prompt registration, skipWaiting false and clientsClaim false avoid silently replacing the active worker. Navigation fallback serves the app shell; it is not data synchronization.


### React mounting and worker registration


Source: [src/main.jsx:1](<D:/Week 2/todo-list-react/src/main.jsx:1>), original lines **1–18**.

```jsx
import RenderBoundary from './components/ui/RenderBoundary'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { registerSW } from 'virtual:pwa-register'
import { pwaUpdates } from './lib/pwaUpdates'

// Electron file:// builds and the development server do not register a worker.
if(import.meta.env.PROD&&['http:','https:'].includes(window.location.protocol)&&'serviceWorker' in navigator){
  pwaUpdates.start(registerSW)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RenderBoundary scope="app"><App /></RenderBoundary>
  </StrictMode>,
)
```


Only production HTTP(S) registers a worker; development and Electron file:// do not. createRoot mounts App inside StrictMode and an error boundary.


### Update lifecycle


Source: [src/lib/pwaUpdates.js:1](<D:/Week 2/todo-list-react/src/lib/pwaUpdates.js:1>), original lines **1–22**.

```javascript
// No activation or reload action is exposed: updates wait for all old clients to close.
export function createPwaUpdateStore(){
  let state='idle',started=false
  const listeners=new Set()
  const set=next=>{if(state!==next){state=next;for(const listener of listeners)listener()}}
  return {
    getSnapshot:()=>state,
    subscribe:listener=>{listeners.add(listener);return()=>listeners.delete(listener)},
    dismiss:()=>set('idle'),
    start(register){
      if(started)return
      started=true
      try{register({
        onNeedRefresh:()=>set('ready'),
        // Another tab may activate a worker. Never let the library reload this tab.
        onNeedReload:()=>set('ready'),
        onRegisterError:()=>set('error'),
      })}catch{set('error')}
    },
  }
}
export const pwaUpdates=createPwaUpdateStore()
```


The shared store tracks update/offline readiness and subscribers. User-facing notices request reload safely. Cached app assets and IndexedDB user records are separate storage concerns.


## 14. Electron


### Desktop main process


Source: [electron/main.cjs:1](<D:/Week 2/todo-list-react/electron/main.cjs:1>), original lines **1–32**.

```javascript

const { app, BrowserWindow } = require("electron");
const path = require("path");

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: "MySpace",
    icon: path.join(__dirname, app.isPackaged ? "../dist/myspace.ico" : "../public/myspace.ico"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (app.isPackaged) {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  } else {
    mainWindow.loadURL("http://127.0.0.1:5173");
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
```


CommonJS main-process code creates BrowserWindow. Development loads Vite; packaged mode loads dist/index.html. contextIsolation and disabled nodeIntegration separate renderer from Node privileges. No backend database server is started here.

Installer configuration: [package.json:47](<D:/Week 2/todo-list-react/package.json:47>) defines app identity, MySpace name, release output and NSIS. No desktop packaging/build was run in this review.


## 15. Python


### Dataclass and methods


Source: [server/task_reporting/models.py:20](<D:/Week 2/todo-list-react/server/task_reporting/models.py:20>), original lines **20–32**.

```python

@dataclass(frozen=True)
class Task:
    """A small immutable representation, independent of the React application."""

    id: str
    title: str
    priority: str
    completed: bool
    deadline: date | None

    def is_overdue(self, as_of: date) -> bool:
        return not self.completed and self.deadline is not None and self.deadline < as_of
```


This frozen Python dataclass represents a local task; None means no deadline. It is not an ORM/database model. is_overdue requires incomplete state and a deadline before the reporting date.


### JSON reading and exception handling


Source: [server/task_reporting/reader.py:13](<D:/Week 2/todo-list-react/server/task_reporting/reader.py:13>), original lines **13–35**.

```python
def read_tasks(path: Path) -> list[Task]:
    try:
        # utf-8-sig also accepts UTF-8 exports with a byte-order mark.
        with path.open(encoding="utf-8-sig") as source:
            records = json.load(source)
    except json.JSONDecodeError as error:
        raise TaskReadError(f"Invalid JSON at line {error.lineno}, column {error.colno}.") from error
    except (OSError, UnicodeError) as error:
        raise TaskReadError("Cannot read the input file. Check its path, permissions and UTF-8 encoding.") from error
    if not isinstance(records, list):
        raise TaskReadError("The JSON root must be an array of task objects.")
    tasks = []
    seen_ids = set()
    for position, record in enumerate(records, start=1):
        try:
            task = validate_task(record)
        except TaskValidationError as error:
            raise TaskReadError(f"Task record {position}: {error}") from error
        if task.id in seen_ids:
            raise TaskReadError(f"Task record {position}: duplicate id.")
        seen_ids.add(task.id)
        tasks.append(task)
    return tasks
```


with closes files. json.load produces lists/dictionaries. enumerate tracks positions; set detects duplicate IDs. Invalid data stops with a clear exception. No Supabase/PostgreSQL/SQLite driver is involved.


### Filtering and sorting


Source: [server/task_reporting/reporting.py:14](<D:/Week 2/todo-list-react/server/task_reporting/reporting.py:14>), original lines **14–41**.

```python
def filter_tasks(tasks: list[Task], as_of: date, status: str = "all",
                 priority: str | None = None) -> list[Task]:
    if status not in ("all", "completed", "pending", "overdue"):
        raise ValueError("Unknown status filter.")
    if priority is not None and priority not in PRIORITY_ORDER:
        raise ValueError("Unknown priority filter.")
    result = []
    for task in tasks:
        matches_status = (status == "all"
                          or status == "completed" and task.completed
                          or status == "pending" and not task.completed
                          or status == "overdue" and task.is_overdue(as_of))
        if matches_status and (priority is None or task.priority == priority):
            result.append(task)
    return result


def sort_tasks(tasks: list[Task], by: str = "deadline") -> list[Task]:
    # Tuple keys provide deterministic tie-breakers. Missing deadlines sort last.
    keys = {
        "deadline": lambda task: (task.deadline or date.max, task.title.casefold(), task.id),
        "priority": lambda task: (PRIORITY_ORDER[task.priority], task.title.casefold(), task.id),
        "title": lambda task: (task.title.casefold(), task.id),
    }
    if by not in keys:
        raise ValueError("Unknown sort field.")
    return sorted(tasks, key=keys[by])

```


Functions select records in memory. Tuple keys order rows consistently. sorted returns a new list rather than changing input.


### Counts and CSV output


Source: [server/task_reporting/reporting.py:43](<D:/Week 2/todo-list-react/server/task_reporting/reporting.py:43>), original lines **43–70**.

```python
def summarize(tasks: list[Task], as_of: date) -> dict[str, int]:
    completed = sum(task.completed for task in tasks)
    return {"total": len(tasks), "completed": completed,
            "pending": len(tasks) - completed,
            "overdue": sum(task.is_overdue(as_of) for task in tasks)}


def spreadsheet_safe(value: str) -> str:
    """Prevent task text from being interpreted as a spreadsheet formula."""
    stripped = value.lstrip()
    if value.startswith(("\t", "\r", "\n")) or stripped.startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def write_csv(tasks: list[Task], path: Path, as_of: date) -> None:
    # Prepare the entire report before creating a file. 'x' never overwrites.
    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(buffer, fieldnames=CSV_FIELDS)
    writer.writeheader()
    for task in tasks:
        writer.writerow({"id": spreadsheet_safe(task.id), "title": spreadsheet_safe(task.title),
                         "priority": task.priority, "completed": str(task.completed).lower(),
                         "deadline": task.deadline.isoformat() if task.deadline else "",
                         "overdue": str(task.is_overdue(as_of)).lower(), "as_of": as_of.isoformat()})
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8", newline="") as destination:
        destination.write(buffer.getvalue())
```


Generators and sum calculate totals. StringIO prepares CSV; DictWriter handles quoting. x mode refuses overwrites. Formula-like text is escaped; source input is untouched. A disk failure may leave a partial newly created output, so retry with a different filename.


### CLI and directory restrictions


Source: [server/task_reporting/cli.py:15](<D:/Week 2/todo-list-react/server/task_reporting/cli.py:15>), original lines **15–50**.

```python
def server_path(value: str) -> Path:
    """Resolve relative paths under server and reject paths outside it."""
    path = Path(value)
    resolved = (path if path.is_absolute() else SERVER_ROOT / path).resolve()
    if not resolved.is_relative_to(SERVER_ROOT):
        raise ValueError("Input and output paths must stay inside the server directory.")
    return resolved


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Offline MySpace task reporting; no network or database access.")
    parser.add_argument("--input", default="data/sample_tasks.json", help="Task JSON path inside server")
    parser.add_argument("--output", default="reports/tasks.csv", help="New CSV path inside server; existing files are preserved")
    parser.add_argument("--as-of", type=parse_date, default=date.today(), help="Reporting date YYYY-MM-DD; default: today")
    parser.add_argument("--status", choices=("all", "completed", "pending", "overdue"), default="all")
    parser.add_argument("--priority", choices=("High", "Medium", "Low"))
    parser.add_argument("--sort", choices=("deadline", "priority", "title"), default="deadline")
    args = parser.parse_args(argv)
    try:
        source, output = server_path(args.input), server_path(args.output)
        tasks = read_tasks(source)
        selected = sort_tasks(filter_tasks(tasks, args.as_of, args.status, args.priority), args.sort)
        counts = summarize(selected, args.as_of)
        write_csv(selected, output, args.as_of)
    except FileExistsError:
        print("Error: Output already exists. Choose a new --output filename; nothing was overwritten.", file=sys.stderr)
        return 1
    except (TaskReadError, OSError, ValueError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    print(f"Reporting date: {args.as_of.isoformat()}")
    print("Selected tasks: " + ", ".join(f"{key}={value}" for key, value in counts.items()))
    print(f"CSV created: {output}")
    return 0


```


argparse parses filters/dates/output. Resolved paths must stay in server. The tool reads/validates/filters/sorts/counts/exports and handles expected errors. It does not start FastAPI or serve React.

Exercises: [server/exercises/practice.py:8](<D:/Week 2/todo-list-react/server/exercises/practice.py:8>) contains intentional TODOs; [server/exercises/solutions.py:9](<D:/Week 2/todo-list-react/server/exercises/solutions.py:9>) contains reference solutions; [server/exercises/check.py:15](<D:/Week 2/todo-list-react/server/exercises/check.py:15>) builds unittest checks. This proves exercise material exists, not that personal mastery or Python/database integration is complete.

## Learning order

HTML/CSS → JavaScript arrays/objects → React component/form/hook → local transaction → SDK CRUD/HTTP → auth and RLS → inspection JOIN/CTE/subqueries → conflict/recovery → PWA/Electron → Python equivalents. No builds, tests, SQL execution or live API requests were performed for these reports.
