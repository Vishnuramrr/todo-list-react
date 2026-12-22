import 'fake-indexeddb/auto'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { dbPromise, commitTaskChange, getLocalTasks, getSyncQueue,
  prepareOperation, acknowledgeOperation, reconcileTasks, saveLocalTask, resolveTaskConflict,
  beginUpload, getPreservedRecords, listLocalBackups, exportLocalBackup, stageBackupRecovery,
  restorePreservedTask, createLocalBackup } from '../src/lib/db.js'
import { syncTasks, SyncConflictError, fetchCloudTasks } from '../src/lib/sync.js'
import { cloudDetails, wireTask } from '../src/lib/taskPersistence.js'
import { getTaskOverview } from '../src/lib/dashboard.js'

const task = (id = 'local-a', extra = {}) => ({ id, user_id: 'alice', title: 'Original',
  priority: 'Medium', completed: false, deadline: null, created_at: '2026-11-11T00:00:00Z', ...extra })

beforeEach(async () => {
  const db = await dbPromise
  for (const store of db.objectStoreNames) await db.clear(store)
})

function cloud({ type = 'uuid', intercept = async () => {}, beforeWrite = async () => {} } = {}) {
  const rows = new Map()
  const writes = []
  return { rows, writes, from() {
    let mode = 'read', payload, single = false
    const filters = {}
    const matches = (row) => Object.entries(filters).every(([key, value]) => {
      if (key === 'details') return JSON.stringify(row[key] || {}) === value
      return (row[key] ?? null) === value || (key === 'id' && String(row[key]) === String(value))
    })
    const query = {
      select() { return query },
      eq(key, value) { filters[key] = value; return query },
      is(key, value) { filters[key] = value; return query },
      limit: async () => type !== 'uuid' && /[a-f-]/i.test(String(filters.id))
        ? { error: { code: '22P02', message: `invalid input syntax for type ${type}` } }
        : { data: rows.has(String(filters.id)) ? [rows.get(String(filters.id))] : [], error: null },
      insert(data) { mode = 'insert'; payload = data; return query },
      update(data) { mode = 'update'; payload = data; return query },
      delete() { mode = 'delete'; return query },
      maybeSingle() { single = true; return query },
      async then(resolve, reject) {
        try {
          const id = payload?.id ?? filters.id
          if (mode !== 'read') await beforeWrite({ mode, id, payload })
          let row = rows.get(String(id))
          if (mode === 'insert' && row) { resolve({ error: { code: '23505' } }); return }
          let data = null
          if (mode === 'read') data = row && matches(row) ? structuredClone(row) : null
          else {
            writes.push({ mode, id })
            if (mode === 'insert') { row = { ...payload }; rows.set(String(id), row); data = structuredClone(row) }
            else if (row && matches(row)) {
              data = structuredClone(row)
              if (mode === 'delete') rows.delete(String(id))
              else { Object.assign(row, payload); data = structuredClone(row) }
            }
            await intercept({ mode, id, payload })
          }
          resolve({ data: single ? data : data ? [data] : [], error: null })
        } catch (error) { reject(error) }
      },
    }
    return query
  } }
}

test('coalesces offline edits atomically and isolates users', async () => {
  await Promise.all([commitTaskChange('alice', 'local-a', task()),
    commitTaskChange('alice', 'local-a', task('local-a', { title: 'Latest' }))])
  await commitTaskChange('bob', 'local-b', task('local-b', { user_id: 'bob' }))
  assert.equal((await getSyncQueue('alice')).length, 1)
  assert.equal((await getLocalTasks('alice'))[0].title, 'Latest')
  assert.equal((await getLocalTasks('bob')).length, 1)
})

test('cloud reconciliation preserves pending edits/deletes and removes stale cache', async () => {
  await saveLocalTask(task('stale'))
  await saveLocalTask(task('other', { user_id: 'bob' }))
  await commitTaskChange('alice', 'edited', task('edited', { title: 'Offline edit' }))
  await commitTaskChange('alice', 'deleted')
  await reconcileTasks('alice', [task('edited'), task('deleted'), task('fresh')])
  const local = await getLocalTasks('alice')
  assert.deepEqual(local.map((t) => t.id).sort(), ['edited', 'fresh'])
  assert.equal(local.find((t) => t.id === 'edited').title, 'Offline edit')
  assert.equal((await getLocalTasks('bob')).length, 1)
})

test('retries a committed insert after a lost response without duplication', async () => {
  let fail = true
  const client = cloud({ intercept: async () => { if (fail) { fail = false; throw new Error('lost response') } } })
  await commitTaskChange('alice', 'local-a', task())
  await assert.rejects(syncTasks(client, 'alice'), /lost response/)
  const [pending] = await getSyncQueue('alice')
  assert.ok(pending.remote_id)
  // A cloud refresh must not show both the local task and committed insert.
  await reconcileTasks('alice', [...client.rows.values()])
  assert.equal((await getLocalTasks('alice')).length, 1)
  await syncTasks(client, 'alice')
  assert.equal(client.rows.size, 1)
  assert.equal(client.writes[0].id, pending.remote_id)
  assert.equal(client.writes.length, 1)
  assert.equal((await getSyncQueue('alice')).length, 0)
})

test('an edit during an insert follows the remote ID and survives acknowledgement', async () => {
  let edited = false
  const client = cloud({ intercept: async ({ mode }) => {
    if (mode === 'insert' && !edited) {
      edited = true
      await commitTaskChange('alice', 'local-a', task('local-a', { title: 'Newer edit' }))
    }
  } })
  await commitTaskChange('alice', 'local-a', task())
  await syncTasks(client, 'alice')
  assert.equal(client.rows.size, 1)
  assert.equal([...client.rows.values()][0].title, 'Newer edit')
  assert.equal((await getLocalTasks('alice'))[0].title, 'Newer edit')
  assert.equal((await getSyncQueue('alice')).length, 0)
})

test('a delete during an insert does not resurrect the task', async () => {
  const client = cloud({ intercept: async ({ mode }) => {
    if (mode === 'insert') await commitTaskChange('alice', 'local-a')
  } })
  await commitTaskChange('alice', 'local-a', task())
  await syncTasks(client, 'alice')
  assert.equal(client.rows.size, 0)
  assert.equal((await getLocalTasks('alice')).length, 0)
  assert.equal((await getSyncQueue('alice')).length, 0)
})

test('stale UI events resolve the cloud ID after insertion', async () => {
  await commitTaskChange('alice', 'local-a', task())
  const [pending] = await getSyncQueue('alice')
  const prepared = await prepareOperation(pending, 'remote-a')
  await acknowledgeOperation(prepared, task('remote-a'))
  await commitTaskChange('alice', 'local-a', task('local-a', { completed: true }))
  assert.equal((await getLocalTasks('alice'))[0].id, 'remote-a')
  assert.equal((await getSyncQueue('alice'))[0].task_id, 'remote-a')
})

test('a never-uploaded task deleted offline sends no cloud writes', async () => {
  const client = cloud()
  await commitTaskChange('alice', 'local-a', task())
  await commitTaskChange('alice', 'local-a')
  await syncTasks(client, 'alice')
  assert.equal(client.writes.length, 0)
})

for (const type of ['uuid', 'bigint', 'integer']) {
  test(`sync supports ${type} IDs`, async () => {
    const client = cloud({ type })
    await commitTaskChange('alice', 'local-a', task())
    await syncTasks(client, 'alice')
    assert.equal(client.rows.size, 1)
    assert.equal((await getSyncQueue('alice')).length, 0)
    const id = [...client.rows.values()][0].id
    if (type !== 'uuid') assert.ok(Number.isSafeInteger(Number(id)))
    if (type === 'integer') assert.ok(id <= 2147483647)
  })
}

test('failed update keeps the local task and queue entry', async () => {
  const client = cloud()
  await commitTaskChange('alice', 'missing', task('missing'))
  await assert.rejects(syncTasks(client, 'alice'), /changed in the cloud/)
  assert.equal((await getSyncQueue('alice')).length, 1)
  assert.equal((await getLocalTasks('alice')).length, 1)
})

test('overview uses local calendar dates and excludes completed tasks from overdue', () => {
  const tasks = [task('today', { deadline: '2026-11-11' }),
    task('overdue', { deadline: '2026-11-10' }),
    task('done', { deadline: '2026-11-09', completed: true }), task('no-date')]
  const overview = getTaskOverview(tasks, new Date(2026, 10, 11, 0, 5))
  assert.equal(overview.completed, 1)
  assert.equal(overview.pending, 3)
  assert.equal(overview.overdue, 1)
  assert.equal(overview.progress, 25)
  assert.equal(overview.dueToday[0].id, 'today')
  assert.equal(getTaskOverview([], new Date()).progress, 0)
})

test('cloud edits made since the last load cause a conflict and remain untouched', async () => {
  const client = cloud()
  client.rows.set('existing', task('existing'))
  await reconcileTasks('alice', [...client.rows.values()])
  await commitTaskChange('alice', 'existing', task('existing', { title: 'Offline version' }))
  client.rows.get('existing').title = 'Newer cloud version'
  let conflict
  try { await syncTasks(client, 'alice') } catch (error) { conflict = error }
  assert.ok(conflict instanceof SyncConflictError)
  assert.equal(client.rows.get('existing').title, 'Newer cloud version')
  assert.equal((await getSyncQueue('alice')).length, 1)
  await resolveTaskConflict('alice', conflict.operation, conflict.cloudTask, false)
  assert.equal((await getLocalTasks('alice'))[0].title, 'Newer cloud version')
  assert.equal((await getSyncQueue('alice')).length, 0)
})

test('keeping a local version explicitly rebases the queued edit', async () => {
  const client = cloud()
  client.rows.set('existing', task('existing'))
  await reconcileTasks('alice', [...client.rows.values()])
  await commitTaskChange('alice', 'existing', task('existing', { title: 'My version' }))
  client.rows.get('existing').title = 'Other version'
  let conflict
  try { await syncTasks(client, 'alice') } catch (error) { conflict = error }
  await resolveTaskConflict('alice', conflict.operation, conflict.cloudTask, true)
  await syncTasks(client, 'alice')
  assert.equal(client.rows.get('existing').title, 'My version')
})

test('local-only task details survive cloud acknowledgement and refresh', async () => {
  const client = cloud()
  await commitTaskChange('alice', 'local-a', task('local-a', { details: { project: 'Personal', tags: ['work'] } }))
  await syncTasks(client, 'alice')
  await reconcileTasks('alice', [...client.rows.values()])
  const [local] = await getLocalTasks('alice')
  assert.equal(local.details.project, 'Personal')
  assert.equal(local.localMeta.detailsLocalOnly, true)
})

test('local-only details are queued for upload when the optional cloud fields become available', async () => {
  const client = cloud()
  await commitTaskChange('alice', 'local-a', task('local-a', { details: { notes: 'Keep me' } }))
  await syncTasks(client, 'alice')
  for (const row of client.rows.values()) row.details = {}
  await reconcileTasks('alice', [...client.rows.values()])
  assert.equal((await getSyncQueue('alice')).length, 1)
  let conflict
  try { await syncTasks(client, 'alice', () => true, true) } catch (error) { conflict = error }
  assert.ok(conflict instanceof SyncConflictError)
  await resolveTaskConflict('alice', conflict.operation, conflict.cloudTask, true)
  await syncTasks(client, 'alice', () => true, true)
  assert.equal([...client.rows.values()][0].details.notes, 'Keep me')
  assert.equal((await getLocalTasks('alice'))[0].localMeta.detailsLocalOnly, false)
})

test('a stale delete never removes a newer cloud task', async () => {
  const client = cloud()
  client.rows.set('existing', task('existing'))
  await reconcileTasks('alice', [...client.rows.values()])
  await commitTaskChange('alice', 'existing')
  client.rows.get('existing').priority = 'High'
  await assert.rejects(syncTasks(client, 'alice'), SyncConflictError)
  assert.equal(client.rows.size, 1)
})

test('the write guard catches a change made between comparison and update', async () => {
  const client = cloud({ beforeWrite: async ({ mode }) => {
    if (mode === 'update') client.rows.get('existing').updated_at = '2026-11-11T12:01:00Z'
  } })
  client.rows.set('existing', task('existing', { updated_at: '2026-11-11T12:00:00Z' }))
  await reconcileTasks('alice', [...client.rows.values()])
  await commitTaskChange('alice', 'existing', task('existing', { title: 'Local edit' }))
  await assert.rejects(syncTasks(client, 'alice'), SyncConflictError)
  assert.equal(client.rows.get('existing').title, 'Original')
  assert.equal((await getSyncQueue('alice')).length, 1)
})

test('a lost delete response can be retried without restoring the task', async () => {
  let fail = true
  const client = cloud({ intercept: async ({ mode }) => {
    if (mode === 'delete' && fail) { fail = false; throw new Error('lost delete response') }
  } })
  client.rows.set('existing', task('existing'))
  await reconcileTasks('alice', [...client.rows.values()])
  await commitTaskChange('alice', 'existing')
  await assert.rejects(syncTasks(client, 'alice'), /lost delete response/)
  await syncTasks(client, 'alice')
  assert.equal((await getSyncQueue('alice')).length, 0)
  assert.equal(client.rows.size, 0)
  assert.equal((await getLocalTasks('alice')).length, 0)
})

test('newer cloud metadata is not overwritten when upgrading local-only details', async () => {
  const client = cloud()
  await commitTaskChange('alice', 'local-a', task('local-a', { details: { notes: 'Local notes' } }))
  await syncTasks(client, 'alice')
  for (const row of client.rows.values()) row.details = { notes: 'Newer cloud notes' }
  await reconcileTasks('alice', [...client.rows.values()])
  await assert.rejects(syncTasks(client, 'alice', () => true, true), SyncConflictError)
  assert.equal([...client.rows.values()][0].details.notes, 'Newer cloud notes')
})

test('stopping an active worker leaves newly queued offline tasks unsent', async () => {
  let connected = true
  const client = cloud({ intercept: async ({ mode }) => {
    if (mode === 'insert') {
      connected = false
      await commitTaskChange('alice', 'local-offline', task('local-offline', { title: 'Added offline' }))
    }
  } })
  await commitTaskChange('alice', 'local-a', task())
  await syncTasks(client, 'alice', () => connected)
  assert.equal(client.rows.size, 1)
  const pending = await getSyncQueue('alice')
  assert.equal(pending.length, 1)
  assert.equal(pending[0].task.title, 'Added offline')
})

test('persistent checkpoints retain raw legacy details, outbox, aliases and snapshots before normalization', async () => {
  const db = await dbPromise
  const raw = task('local-a', { _detailsLocalOnly: true, details: { notes: 'Private', recurrence: 'weekly', nextOccurrenceCreated: true, extra: 'Preserve' } })
  await db.put('tasks', raw)
  await db.add('syncQueue', { user_id: 'alice', task_id: raw.id, task: raw, type: 'upsert' })
  await db.put('taskAliases', 'remote-old', 'alice:local-old')
  await db.put('cloudSnapshots', task('remote-old'), 'alice:remote-old')
  const id = await createLocalBackup('alice')
  const backup = await exportLocalBackup('alice', id)
  assert.deepEqual(backup.payload.tasks, [raw])
  assert.equal(backup.payload.operations[0].task.details.extra, 'Preserve')
  assert.equal(backup.payload.aliases[0].value, 'remote-old')
  assert.equal(backup.payload.snapshots[0].value.id, 'remote-old')
  const [local] = await getLocalTasks('alice')
  assert.equal(local.localMeta.recurrence, 'weekly')
  assert.equal(local.localMeta.nextOccurrenceCreated, true)
  assert.equal(local.localMeta.unsupportedDetails.extra, 'Preserve')
  assert.equal(local.details.recurrence, undefined)
  await commitTaskChange('alice', raw.id, { ...local, title: 'Changed' })
  assert.deepEqual((await exportLocalBackup('alice', id)).payload, backup.payload)
  await assert.rejects(exportLocalBackup('bob', id), /another user/)
  assert.equal((await listLocalBackups('bob')).length, 0)
})

test('missing cloud records are retained physically and exposed for recovery; pending work is untouched', async () => {
  await saveLocalTask(task('missing', { details: { notes: 'Only local copy' } }))
  await commitTaskChange('alice', 'pending', task('pending', { title: 'Unsent' }))
  await commitTaskChange('alice', 'deleted')
  const before = await getSyncQueue('alice')
  await reconcileTasks('alice', [])
  assert.equal((await getLocalTasks('alice', { includeArchived: true })).length, 2)
  assert.equal((await getPreservedRecords('alice'))[0].task.details.notes, 'Only local copy')
  assert.deepEqual(await getSyncQueue('alice'), before)
})

test('recovery stages copies without replacing current tasks or replaying old deletions', async () => {
  await commitTaskChange('alice', 'local-a', task('local-a', { details: { notes: 'Saved', recurrence: 'daily' } }))
  const [op] = await getSyncQueue('alice')
  const prepared = await prepareOperation(op, 'remote-original')
  await beginUpload(prepared, { kind: 'insert', payload: wireTask(op.task, 'alice', false, 'remote-original'), detailsEnabled: false })
  await commitTaskChange('alice', 'deleted')
  const id = await createLocalBackup('alice')
  await commitTaskChange('alice', 'local-a', task('local-a', { title: 'Current' }))
  const queue = await getSyncQueue('alice')
  await stageBackupRecovery('alice', id)
  assert.deepEqual(await getSyncQueue('alice'), queue)
  assert.equal((await getLocalTasks('alice'))[0].title, 'Current')
  const records = await getPreservedRecords('alice')
  assert.ok(records.some((record) => record.kind === 'backup-operation'))
  const recovery = records.find((record) => record.task?.details.notes === 'Saved')
  const restoredId = await restorePreservedTask('alice', recovery.key)
  assert.notEqual(restoredId, 'local-a')
  const restored = (await getLocalTasks('alice')).find((row) => row.id === restoredId)
  assert.equal(restored.localMeta.recurrence, 'daily')
  assert.equal(restored.localMeta.remoteId, undefined)
  assert.equal(restored.localMeta.insertWitness, undefined)
  assert.equal(restored.details.notes, 'Saved')
  assert.equal((await getLocalTasks('alice')).find((row) => row.id === 'local-a').title, 'Current')
  await assert.rejects(restorePreservedTask('bob', recovery.key), /No recoverable task/)
})

test('reviewing an identical checkpoint exposes its saved task and restores one separate copy', async () => {
  await commitTaskChange('alice', 'local-a', task('local-a', { details: { notes: 'Inspect these notes', recurrence: 'weekly',
    tags: ['saved'], subtasks: [{ id: 'sub-a', title: 'Saved checklist', completed: true }] } }))
  const id = await createLocalBackup('alice')
  const currentTasks = await getLocalTasks('alice')
  const currentQueue = await getSyncQueue('alice')
  const review = await stageBackupRecovery('alice', id)
  assert.equal(review.backupId, id)
  assert.equal(review.records.length, 1) // matching queued upsert isn't duplicated
  assert.equal(review.records[0].state, 'needs-review')
  assert.equal(review.records[0].task.details.notes, 'Inspect these notes')
  assert.deepEqual(await getLocalTasks('alice'), currentTasks)
  assert.deepEqual(await getSyncQueue('alice'), currentQueue)
  assert.deepEqual((await stageBackupRecovery('alice', id)).records, review.records)
  const restoredId = await restorePreservedTask('alice', review.records[0].key)
  const tasks = await getLocalTasks('alice')
  assert.equal(tasks.length, 2)
  assert.deepEqual(tasks.find((item) => item.id === 'local-a'), currentTasks[0])
  assert.equal(tasks.find((item) => item.id === restoredId).title, 'Original (recovered)')
  assert.deepEqual(tasks.find((item) => item.id === restoredId).details, currentTasks[0].details)
  assert.equal(tasks.find((item) => item.id === restoredId).localMeta.recurrence, 'weekly')
  await assert.rejects(restorePreservedTask('alice', review.records[0].key), /already been restored/)
  assert.equal((await getLocalTasks('alice')).length, 2)
  const reopened = await stageBackupRecovery('alice', id)
  assert.equal(reopened.records[0].state, 'restored-as-copy')
  assert.equal(reopened.records[0].restored_id, restoredId)
})

test('reviewing an empty checkpoint reports no records without changing tasks or outbox', async () => {
  const id = await createLocalBackup('alice')
  const review = await stageBackupRecovery('alice', id)
  assert.deepEqual(review, { backupId: id, records: [] })
  assert.equal((await getLocalTasks('alice')).length, 0)
  assert.equal((await getSyncQueue('alice')).length, 0)
})

test('checkpoint failure aborts local edits and prevents sync network requests', async () => {
  const add = IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add = function (...args) {
    if (this.name === 'backups') throw new DOMException('Storage full', 'QuotaExceededError')
    return add.apply(this, args)
  }
  let requests = 0
  try {
    await assert.rejects(commitTaskChange('alice', 'local-a', task()), /Storage full/)
    await assert.rejects(syncTasks({ from() { requests++; throw new Error('Unexpected network') } }, 'alice'), /Storage full/)
    assert.equal(requests, 0)
    assert.equal((await getLocalTasks('alice')).length, 0)
    assert.equal((await getSyncQueue('alice')).length, 0)
  } finally { IDBObjectStore.prototype.add = add }
})

test('acknowledgement checks operation revision even if the queue key is unchanged', async () => {
  const db = await dbPromise
  const base = task('existing', { details: {}, updated_at: '2026-11-11T12:00:00.000001Z' })
  await reconcileTasks('alice', [base])
  await commitTaskChange('alice', base.id, { ...base, title: 'Uploaded' })
  const [op] = await getSyncQueue('alice')
  const frozen = await beginUpload(op, { kind: 'update', payload: wireTask(op.task, 'alice', true), detailsEnabled: true, base })
  const newer = { ...op, revision: 'new-version', localRevision: 'new-head', task: { ...op.task, title: 'Newer local' } }
  await db.put('syncQueue', newer)
  await db.put('tasks', newer.task)
  const meta = await db.get('taskMeta', 'alice:existing')
  await db.put('taskMeta', { ...meta, localRevision: 'new-head' })
  await acknowledgeOperation(frozen, { ...op.task, updated_at: '2026-11-11T12:00:00.000002Z' })
  assert.equal((await getSyncQueue('alice')).length, 1)
  assert.equal((await getLocalTasks('alice'))[0].title, 'Newer local')
})

test('late responses cannot replace a newer microsecond cloud version or acknowledge its queue', async () => {
  const db = await dbPromise
  const base = task('existing', { details: {}, updated_at: '2026-11-11T12:00:00.000001Z' })
  await reconcileTasks('alice', [base])
  await commitTaskChange('alice', base.id, { ...base, title: 'My edit' })
  const [op] = await getSyncQueue('alice')
  const frozen = await beginUpload(op, { kind: 'update', payload: wireTask(op.task, 'alice', true), detailsEnabled: true, base })
  await reconcileTasks('alice', [{ ...base, title: 'New cloud', updated_at: '2026-11-11T12:00:00.000003Z' }])
  await acknowledgeOperation(frozen, { ...op.task, updated_at: '2026-11-11T12:00:00.000002Z' })
  assert.equal((await db.get('cloudSnapshots', 'alice:existing')).title, 'New cloud')
  assert.equal((await getSyncQueue('alice')).length, 1)
  assert.equal((await getLocalTasks('alice'))[0].title, 'My edit')
})

test('updated_at changes detect conflicts even when the cloud fields were changed back', async () => {
  const client = cloud()
  const base = task('existing', { details: {}, updated_at: '2026-11-11T12:00:00.000001Z' })
  client.rows.set(base.id, base)
  await reconcileTasks('alice', [base])
  await commitTaskChange('alice', base.id, { ...base, title: 'My edit' })
  client.rows.get(base.id).updated_at = '2026-11-11T12:00:00.000002Z'
  await assert.rejects(syncTasks(client, 'alice', () => true, true), SyncConflictError)
  assert.equal(client.writes.length, 0)
})

test('a lost old-schema insert response crossing schema versions retains details and requires review', async () => {
  let fail = true
  const client = cloud({ intercept: async ({ mode }) => {
    if (mode === 'insert' && fail) { fail = false; throw new Error('lost response') }
  } })
  await commitTaskChange('alice', 'local-a', task('local-a', { details: { notes: 'Keep me', recurrence: 'weekly', nextOccurrenceCreated: true } }))
  await assert.rejects(syncTasks(client, 'alice'), /lost response/)
  for (const row of client.rows.values()) Object.assign(row, { details: {}, updated_at: '2026-11-11T12:00:00Z' })
  let conflict
  try { await syncTasks(client, 'alice', () => true, true) } catch (error) { conflict = error }
  assert.ok(conflict instanceof SyncConflictError)
  assert.equal((await getLocalTasks('alice'))[0].details.notes, 'Keep me')
  await resolveTaskConflict('alice', conflict.operation, conflict.cloudTask, true)
  await syncTasks(client, 'alice', () => true, true)
  assert.equal(client.rows.size, 1)
  assert.deepEqual([...client.rows.values()][0].details, { notes: 'Keep me' })
  assert.equal((await getLocalTasks('alice'))[0].localMeta.nextOccurrenceCreated, true)
})

test('cloud serialization excludes recurrence, sync controls and unsupported fields', () => {
  const input = task('local-a', { localMeta: { remoteId: 'secret', recurrence: 'daily' }, _detailsLocalOnly: true,
    details: { notes: 'Allowed', recurrence: 'daily', nextOccurrenceCreated: true, unknown: 'Local', subtasks: [{ id: 'sub', title: 'Check', completed: false, internal: true }] } })
  assert.deepEqual(cloudDetails(input), { notes: 'Allowed', subtasks: [{ id: 'sub', title: 'Check', completed: false }] })
  assert.equal(wireTask(input, 'alice', false).details, undefined)
  assert.equal(wireTask(input, 'alice', true).localMeta, undefined)
})

test('a mismatched or empty server acknowledgement retains the outbox', async () => {
  await commitTaskChange('alice', 'local-a', task())
  const [op] = await getSyncQueue('alice')
  const prepared = await prepareOperation(op, 'remote-a')
  const frozen = await beginUpload(prepared, { kind: 'insert', payload: wireTask(op.task, 'alice', true, 'remote-a'), detailsEnabled: true })
  await assert.rejects(acknowledgeOperation(frozen), /did not confirm/)
  await assert.rejects(acknowledgeOperation(frozen, task('remote-a', { title: 'Wrong' })), /exact task fields/)
  await assert.rejects(acknowledgeOperation(frozen, task('remote-a', { details: { notes: 'Wrong' } })), /exact advanced details/)
  assert.equal((await getSyncQueue('alice')).length, 1)
})

test('a cloud refresh with another owner aborts without reconciling any tasks', async () => {
  await commitTaskChange('alice', 'local-a', task())
  await assert.rejects(reconcileTasks('alice', [task('new'), task('bob-task', { user_id: 'bob' })]), /different task owner/)
  assert.equal((await getLocalTasks('alice')).length, 1)
})

test('cloud pagination handles server caps and rejects incomplete or changing counts', async () => {
  const all = Array.from({ length: 7 }, (_, index) => task(String(index)))
  const client = (count, cap = 2) => ({ from() { const q = { select() { return q }, eq() { return q }, order() { return q },
    async range(start) { return { data: all.slice(start, start + cap), count: typeof count === 'function' ? count(start) : count } } }; return q } })
  assert.equal((await fetchCloudTasks(client(7), 'alice')).length, 7)
  await assert.rejects(fetchCloudTasks(client(8), 'alice'), /incomplete/)
  await assert.rejects(fetchCloudTasks(client((start) => start ? 8 : 7), 'alice'), /changed while loading/)
  await assert.rejects(fetchCloudTasks(client(null), 'alice'), /count was unavailable/)
})

test('an unversioned delayed response never replaces a timestamped cloud snapshot', async () => {
  const db = await dbPromise
  await reconcileTasks('alice', [task('existing')])
  await commitTaskChange('alice', 'existing', task('existing', { title: 'Local edit' }))
  const [op] = await getSyncQueue('alice')
  const frozen = await beginUpload(op, { kind: 'update', payload: wireTask(op.task, 'alice', false), detailsEnabled: false })
  await reconcileTasks('alice', [task('existing', { title: 'Versioned', details: {}, updated_at: '2026-11-11T12:00:00Z' })])
  await acknowledgeOperation(frozen, op.task)
  assert.equal((await db.get('cloudSnapshots', 'alice:existing')).title, 'Versioned')
  assert.equal((await getSyncQueue('alice')).length, 1)
})

test('old pending inserts without a durable wire witness require explicit review', async () => {
  const db = await dbPromise
  const local = task('local-a', { details: { notes: 'Uncertain old upload' } })
  await db.put('tasks', local)
  await db.add('syncQueue', { user_id: 'alice', type: 'upsert', task_id: local.id, task: local,
    remote_id: 'remote-a', sent_task: local })
  const client = cloud()
  client.rows.set('remote-a', task('remote-a'))
  let conflict
  try { await syncTasks(client, 'alice') } catch (error) { conflict = error }
  assert.ok(conflict instanceof SyncConflictError)
  assert.match(conflict.message, /no durable upload witness/)
  assert.equal(client.writes.length, 0)
  await resolveTaskConflict('alice', conflict.operation, conflict.cloudTask, true)
  await syncTasks(client, 'alice')
  assert.equal(client.rows.size, 1)
  assert.equal((await getLocalTasks('alice'))[0].details.notes, 'Uncertain old upload')
})

test('legacy details without a dirty marker or snapshot are preserved for explicit review', async () => {
  const db = await dbPromise
  await db.put('tasks', task('existing', { details: { notes: 'Unmarked old local notes' } }))
  await reconcileTasks('alice', [task('existing', { details: { notes: 'Cloud notes' }, updated_at: '2026-11-11T12:00:00Z' })])
  assert.equal((await getLocalTasks('alice'))[0].details.notes, 'Unmarked old local notes')
  assert.equal((await getSyncQueue('alice'))[0].requiresReview, true)
})
