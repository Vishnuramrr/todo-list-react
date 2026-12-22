import test from 'node:test'
import assert from 'node:assert/strict'
import { createViewPreferenceStore } from '../src/lib/viewPreferences.js'
import { defaultDashboardLayout } from '../src/lib/dashboardLayout.js'

function fixture(initial = {}, options = {}) {
  const data = new Map(Object.entries(initial)), writes = [], listeners = new Set()
  let readError = false, writeError = false
  const store = createViewPreferenceStore({
    storage: () => ({
      getItem(key) { if (readError) throw Error('blocked'); return data.get(key) ?? null },
      setItem(key, value) { if (writeError) throw Error('quota'); writes.push(key); data.set(key, value) },
    }),
    locks: () => options.locks || null,
    events: { addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) },
  })
  return { store, data, writes, listeners, blockedRead(value) { readError = value }, blockedWrite(value) { writeError = value },
    changed(key) { for (const listener of listeners) listener({ key }) } }
}
const key = 'myspace:alice:tasks-view'
const widgets = 'myspace:alice:dashboard-widgets'
function mount(f, name = 'tasks-view', owner = 'alice') {
  const view = f.store.open(owner, name), stop = view.subscribe(() => {})
  return { view, stop }
}

test('legacy partial preferences use safe defaults, preserve future fields and never rewrite on read', async () => {
  const f = fixture({ [widgets]: '{"today":false,"future":"retain"}' }), { view } = mount(f, 'dashboard-widgets')
  assert.deepEqual(view.snapshot().value, { ...defaultDashboardLayout(), today: false })
  const snapshot = view.snapshot()
  assert.equal(view.snapshot(), snapshot)
  assert.equal(f.writes.length, 0)
  await view.update(v => ({ ...v, activity: false }))
  assert.equal(JSON.parse(f.data.get(widgets)).future, 'retain')
  assert.equal(view.snapshot().pending, false)
})

test('malformed and unsupported preferences cannot render an invalid view or rewrite saved data', () => {
  for (const raw of ['{bad', 'null', '[]', 'false', '{"view":"unknown"}']) {
    const f = fixture({ [key]: raw }), { view } = mount(f)
    assert.deepEqual(view.snapshot().value, { view: 'list' })
    assert.equal(view.snapshot().issue, 'invalid')
    assert.equal(f.data.get(key), raw)
    assert.equal(f.writes.length, 0)
  }
  const f = fixture({ [widgets]: '{"today":"false","activity":false}' }), { view } = mount(f, 'dashboard-widgets')
  assert.equal(view.snapshot().value.today, true)
  assert.equal(view.snapshot().value.activity, false)
  assert.equal(view.snapshot().issue, 'invalid')
})

test('failed writes retain temporary choices across navigation; retry only touches the exact preference key', async () => {
  const f = fixture({ [key]: '{"view":"list"}', tasks: 'unchanged', backups: 'unchanged' })
  let { view, stop } = mount(f)
  f.blockedWrite(true)
  await view.update({ view: 'board' })
  assert.equal(view.snapshot().issue, 'write')
  assert.equal(f.data.get(key), '{"view":"list"}')
  stop()
  ;({ view, stop } = mount(f))
  assert.equal(view.snapshot().value.view, 'board')
  assert.equal(view.snapshot().pending, true)
  assert.equal(mount(f, 'tasks-view', 'bob').view.snapshot().value.view, 'list')
  f.blockedWrite(false)
  await view.retry()
  assert.equal(view.snapshot().issue, null)
  assert.deepEqual(f.writes, [key])
  assert.equal(f.data.get('tasks'), 'unchanged')
  assert.equal(f.data.get('backups'), 'unchanged')
  stop()
})

test('read failures are retryable without clearing or replacing existing values', async () => {
  const f = fixture({ [key]: '{"view":"calendar"}' })
  f.blockedRead(true)
  const { view } = mount(f)
  assert.equal(view.snapshot().issue, 'read')
  await view.update({ view: 'board' })
  assert.equal(view.snapshot().issue, 'write')
  f.blockedRead(false)
  await view.retry()
  assert.equal(view.snapshot().issue, 'conflict')
  view.reload()
  assert.equal(view.snapshot().value.view, 'calendar')
  assert.equal(f.writes.length, 0)
})

test('clean views follow storage events; pending edits require explicit conflict resolution', async () => {
  const f = fixture({ [key]: '{"view":"list"}' }), { view, stop } = mount(f)
  f.data.set(key, '{"view":"calendar"}'); f.changed(key)
  assert.equal(view.snapshot().value.view, 'calendar')
  f.blockedWrite(true); await view.update({ view: 'board' })
  f.data.set(key, '{"view":"list","future":7}'); f.changed(key)
  assert.equal(view.snapshot().issue, 'conflict')
  assert.equal(view.snapshot().value.view, 'board')
  f.blockedWrite(false); await view.retry()
  assert.equal(f.writes.length, 0)
  await view.keep()
  assert.deepEqual(JSON.parse(f.data.get(key)), { view: 'board', future: 7 })
  f.blockedWrite(true); await view.update({ view: 'calendar' })
  f.data.set(key, '{"view":"list"}'); f.changed(key); view.reload()
  assert.equal(view.snapshot().value.view, 'list')
  assert.equal(view.snapshot().pending, false)
  stop(); assert.equal(f.listeners.size, 0)
})

test('queued writes cannot overwrite newer edits or commit after account/page departure', async () => {
  const callbacks = [], f = fixture({}, { locks: { request: (_, fn) => new Promise(resolve => callbacks.push(() => resolve(fn()))) } })
  const { view, stop } = mount(f)
  const first = view.update({ view: 'board' }), second = view.update({ view: 'calendar' })
  callbacks.shift()(); await first
  assert.equal(f.writes.length, 0)
  callbacks.shift()(); await second
  assert.equal(JSON.parse(f.data.get(key)).view, 'calendar')
  const third = view.update({ view: 'board' })
  stop(); callbacks.shift()(); await third
  assert.equal(JSON.parse(f.data.get(key)).view, 'calendar')
  assert.equal(view.snapshot().pending, true)
  assert.equal(view.snapshot().issue, 'write')
})

test('invalid writes and unknown preference names are rejected without touching storage', () => {
  const f = fixture(), { view } = mount(f)
  assert.throws(() => view.update({ view: 'bogus' }))
  assert.throws(() => f.store.open('alice', 'tasks'))
  assert.throws(() => f.store.open('', 'tasks-view'))
  assert.equal(f.writes.length, 0)
})

test('explicit layout commits keep the previous saved value and snapshot on quota failure, then retry atomically', async () => {
  const original = JSON.stringify({ today: false, unknown: 'retain' }), f = fixture({ [widgets]: original, tasks: 'unchanged' })
  const { view } = mount(f, 'dashboard-widgets'), initial = view.snapshot()
  const draft = { ...initial.value, today: true, order: ['activity','progress','upcoming','today','companion'], locked: { ...initial.value.locked, progress: true } }
  f.blockedWrite(true)
  assert.deepEqual(await view.commit(draft, initial.version), { ok: false, issue: 'write' })
  assert.equal(f.data.get(widgets), original)
  assert.equal(view.snapshot(), initial)
  f.blockedWrite(false)
  assert.deepEqual(await view.commit(draft, initial.version), { ok: true })
  assert.equal(JSON.parse(f.data.get(widgets)).unknown, 'retain')
  assert.deepEqual(view.snapshot().value, draft)
  assert.equal(f.data.get('tasks'), 'unchanged')
  const reopened = fixture(Object.fromEntries(f.data))
  assert.deepEqual(mount(reopened, 'dashboard-widgets').view.snapshot().value, draft)
})

test('layout conflicts retain the other saved layout until explicitly reviewed, including repeat conflicts', async () => {
  const f = fixture(), { view } = mount(f, 'dashboard-widgets'), baseline = view.snapshot()
  const draft = { ...baseline.value, today: false }
  f.data.set(widgets, JSON.stringify({ activity: false }))
  assert.deepEqual(await view.commit(draft, baseline.version), { ok: false, issue: 'conflict' })
  assert.equal(view.snapshot().value.activity, false)
  const reviewed = view.snapshot().version
  f.data.set(widgets, JSON.stringify({ upcoming: false }))
  assert.equal((await view.commit(draft, reviewed)).issue, 'conflict')
  assert.equal((await view.commit(draft, view.snapshot().version)).ok, true)
  assert.equal(view.snapshot().value.today, false)
})

test('a delayed layout commit cannot write after unsubscription or overwrite a newer operation', async () => {
  const callbacks = [], f = fixture({}, { locks: { request: (_, fn) => new Promise(resolve => callbacks.push(() => resolve(fn()))) } })
  const { view, stop } = mount(f, 'dashboard-widgets'), baseline = view.snapshot()
  const first = view.commit({ ...baseline.value, today: false }, baseline.version)
  const second = view.commit({ ...baseline.value, activity: false }, baseline.version)
  callbacks.shift()(); assert.equal((await first).issue, 'cancelled')
  callbacks.shift()(); assert.equal((await second).ok, true)
  const saved = f.data.get(widgets), third = view.commit(baseline.value, view.snapshot().version)
  stop(); callbacks.shift()(); assert.equal((await third).issue, 'cancelled')
  assert.equal(f.data.get(widgets), saved)
})

test('layout reads reject malformed order and locks without rewriting; frozen snapshots and account boundaries remain intact', async () => {
  const raw = '{"today":false,"order":["today","today"],"locked":{"today":"true"}}'
  const f = fixture({ [widgets]: raw }), { view } = mount(f, 'dashboard-widgets')
  assert.equal(view.snapshot().issue, 'invalid')
  assert.equal(view.snapshot().value.today, false)
  assert.deepEqual(view.snapshot().value.order, defaultDashboardLayout().order)
  assert.equal(f.data.get(widgets), raw)
  assert.throws(() => view.snapshot().value.order.reverse())
  assert.throws(() => { view.snapshot().value.locked.today = true })
  const bob = mount(f, 'dashboard-widgets', 'bob').view
  assert.equal((await bob.commit({ ...bob.snapshot().value, activity: false }, bob.snapshot().version)).ok, true)
  assert.equal(f.data.get(widgets), raw)
  f.blockedRead(true)
  assert.equal((await view.commit(view.snapshot().value, view.snapshot().version)).issue, 'write')
  assert.equal(f.data.get(widgets), raw)
})


test('focus styles are account scoped, preserve prior storage on failure and reject invalid saved styles',async()=>{
  const key='myspace:alice:focus-view',f=fixture({[key]:'{"style":"classic","future":"keep"}'}),{view}=mount(f,'focus-view')
  assert.equal(view.snapshot().value.style,'classic')
  await view.update({style:'cute'});assert.equal(JSON.parse(f.data.get(key)).future,'keep')
  f.blockedWrite(true);await view.update({style:'digital'})
  assert.equal(view.snapshot().value.style,'digital');assert.equal(view.snapshot().pending,true)
  assert.equal(JSON.parse(f.data.get(key)).style,'cute')
  assert.equal(mount(f,'focus-view','bob').view.snapshot().value.style,'digital')
  f.blockedWrite(false);await view.retry();assert.equal(JSON.parse(f.data.get(key)).style,'digital')
  const broken=fixture({[key]:'{"style":"missing"}'}),bad=mount(broken,'focus-view').view
  assert.equal(bad.snapshot().value.style,'digital');assert.equal(bad.snapshot().issue,'invalid');assert.equal(broken.writes.length,0)
})
