import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seedVersionFive } from './fixtures/legacyDb.js'

test('v6 upgrade checkpoint failure rolls back to readable unchanged v5 storage', async () => {
  await seedVersionFive()
  const original = IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add = function (...args) {
    if (this.name === 'backups') throw new DOMException('Storage full', 'QuotaExceededError')
    return original.apply(this, args)
  }
  try {
    const { dbPromise } = await import('../src/lib/db.js')
    await assert.rejects(dbPromise, { name: 'AbortError' })
  } finally { IDBObjectStore.prototype.add = original }
  const db = await openDB('daily-task-manager', 5)
  assert.equal(db.version, 5)
  assert.equal(db.objectStoreNames.contains('habits'), false)
  assert.equal((await db.get('tasks','saved')).details.notes, 'Private')
  assert.equal((await db.getAll('syncQueue'))[0].revision, 'pending')
  assert.equal(await db.get('taskAliases','alice:saved'), 'remote')
  assert.equal((await db.get('cloudSnapshots','alice:remote')).updated_at, 'baseline')
  assert.deepEqual((await db.getAll('backups')).map(b => b.payload), [{ retained: true }])
  db.close()
})
