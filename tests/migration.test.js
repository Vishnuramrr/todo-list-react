import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('upgrading the existing v2 database retains offline tasks and queued edits', async () => {
  const old = await openDB('daily-task-manager', 2, {
    upgrade(db) {
      db.createObjectStore('tasks', { keyPath: 'id' }).createIndex('user_id', 'user_id')
      db.createObjectStore('syncQueue', { keyPath: 'queueId', autoIncrement: true }).createIndex('user_id', 'user_id')
    },
  })
  const task = { id: 'local-existing', user_id: 'alice', title: 'Saved before upgrade' }
  await old.put('tasks', task)
  await old.add('syncQueue', { user_id: 'alice', task_id: task.id, type: 'upsert', task })
  old.close()
  const { dbPromise, getLocalTasks, getSyncQueue } = await import('../src/lib/db.js')
  const upgraded = await dbPromise
  assert.equal(upgraded.version, 6)
  assert.equal(upgraded.objectStoreNames.contains('taskAliases'), true)
  assert.equal((await getLocalTasks('alice'))[0].title, task.title)
  const [backup] = await upgraded.getAll('backups')
  assert.deepEqual(backup.payload.tasks, [task])
  assert.equal(backup.payload.operations.length, 1)
  assert.equal((await getSyncQueue('alice')).length, 1)
  upgraded.close()
  const reopened = await openDB('daily-task-manager', 6)
  assert.deepEqual((await reopened.getAll('backups'))[0].payload.tasks, [task])
  assert.equal((await reopened.getAll('syncQueue')).length, 1)
  reopened.close()
})
