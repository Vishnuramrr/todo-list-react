import 'fake-indexeddb/auto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seedVersionFive } from './fixtures/legacyDb.js'

test('v5 to v6 preserves task data, aliases, snapshots, pending writes and earlier backups', async () => {
  await seedVersionFive()
  const { dbPromise } = await import('../src/lib/db.js')
  const db = await dbPromise
  assert.equal(db.version, 6)
  for (const name of ['habits','habitCompletions','habitSyncQueue']) {
    assert.deepEqual(await db.getAll(name), [])
    assert.equal(db.transaction(name).store.indexNames.contains('user_id'), true)
  }
  assert.equal((await db.get('tasks', 'saved')).details.notes, 'Private')
  assert.equal((await db.getAll('syncQueue'))[0].revision, 'pending')
  assert.equal(await db.get('taskAliases','alice:saved'), 'remote')
  assert.equal((await db.get('cloudSnapshots','alice:remote')).updated_at, 'baseline')
  const backups = await db.getAll('backups')
  assert.deepEqual(backups[0].payload, { retained: true })
  assert.equal(backups[1].schemaVersion, 5)
  assert.equal(backups[1].payload.tasks[0].id, 'saved')
  assert.equal(backups[1].payload.operations[0].revision, 'pending')
  assert.equal(backups[1].payload.aliases.length, 1)
  assert.equal(backups[1].payload.snapshots.length, 1)
  db.close()
})
