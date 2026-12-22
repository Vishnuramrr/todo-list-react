import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('a failed upgrade checkpoint aborts the version change and retains the original database', async () => {
  const old = await openDB('daily-task-manager', 2, { upgrade(db) {
    db.createObjectStore('tasks', { keyPath: 'id' }).createIndex('user_id', 'user_id')
    db.createObjectStore('syncQueue', { keyPath: 'queueId', autoIncrement: true }).createIndex('user_id', 'user_id')
  } })
  const task = { id: 'local-existing', user_id: 'alice', title: 'Keep this data' }
  await old.put('tasks', task)
  await old.add('syncQueue', { user_id: 'alice', task_id: task.id, type: 'upsert', task })
  old.close()
  const add = IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add = function (...args) {
    if (this.name === 'backups') throw new DOMException('No room for checkpoint', 'QuotaExceededError')
    return add.apply(this, args)
  }
  try {
    const { dbPromise } = await import('../src/lib/db.js')
    await assert.rejects(dbPromise, { name: 'AbortError' })
  } finally { IDBObjectStore.prototype.add = add }
  const unchanged = await openDB('daily-task-manager', 2)
  assert.equal(unchanged.version, 2)
  assert.deepEqual(await unchanged.getAll('tasks'), [task])
  assert.equal((await unchanged.getAll('syncQueue')).length, 1)
  assert.equal(unchanged.objectStoreNames.contains('backups'), false)
  unchanged.close()
})
