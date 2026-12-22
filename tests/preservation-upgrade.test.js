import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('v4 upgrade checkpoints raw tasks, aliases, snapshots and outbox without changing existing records', async () => {
  const old = await openDB('daily-task-manager', 4, { upgrade(db) {
    db.createObjectStore('tasks', { keyPath: 'id' }).createIndex('user_id', 'user_id')
    db.createObjectStore('syncQueue', { keyPath: 'queueId', autoIncrement: true }).createIndex('user_id', 'user_id')
    db.createObjectStore('taskAliases')
    db.createObjectStore('cloudSnapshots')
    db.createObjectStore('activity', { keyPath: 'id' }).createIndex('user_id', 'user_id')
  } })
  const raw = { id: '42', user_id: 'alice', title: 'Legacy', _detailsLocalOnly: true,
    details: { notes: 'Unsynced', recurrence: 'daily', nextOccurrenceCreated: true } }
  await old.put('tasks', raw)
  const queueId = await old.add('syncQueue', { user_id: 'alice', task_id: '42', type: 'upsert', task: raw })
  await old.put('taskAliases', '42', 'alice:local-old')
  await old.put('cloudSnapshots', { ...raw, details: undefined }, 'alice:42')
  old.close()
  const { dbPromise, createLocalBackup, getLocalTasks } = await import('../src/lib/db.js')
  const db = await dbPromise
  const [checkpoint] = await db.getAll('backups')
  assert.equal(checkpoint.schemaVersion, 4)
  assert.deepEqual(checkpoint.payload.tasks, [raw])
  assert.equal(checkpoint.payload.operations[0].queueId, queueId)
  assert.equal(checkpoint.payload.aliases[0].value, '42')
  assert.equal(checkpoint.payload.snapshots[0].key, 'alice:42')
  assert.deepEqual(await db.get('tasks', '42'), raw)
  await createLocalBackup('alice')
  const [task] = await getLocalTasks('alice')
  assert.equal(task.localMeta.recurrence, 'daily')
  assert.equal(task.localMeta.nextOccurrenceCreated, true)
  assert.deepEqual(task.details, { notes: 'Unsynced' })
  assert.deepEqual((await db.getAll('backups'))[0], checkpoint)
  db.close()
})
