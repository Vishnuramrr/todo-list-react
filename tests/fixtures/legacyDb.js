import { openDB } from 'idb'

export async function seedVersionFive() {
  const db = await openDB('daily-task-manager', 5, {
    upgrade(db) {
      for (const [name, keyPath] of [['tasks','id'],['syncQueue','queueId'],['activity','id'],['taskMeta','key'],['preservationConflicts','key'],['uploadAttempts','key'],['syncState','user_id'],['backups','backupId']]) {
        const store = db.createObjectStore(name, { keyPath, ...(['queueId','backupId'].includes(keyPath) ? { autoIncrement: true } : {}) })
        store.createIndex('user_id', 'user_id')
      }
      db.createObjectStore('taskAliases'); db.createObjectStore('cloudSnapshots')
    },
  })
  await db.put('tasks', { id: 'saved', user_id: 'alice', title: 'Keep offline', details: { notes: 'Private' } })
  await db.add('syncQueue', { user_id: 'alice', task_id: 'saved', type: 'upsert', revision: 'pending' })
  await db.put('taskAliases', 'remote', 'alice:saved')
  await db.put('cloudSnapshots', { id: 'remote', updated_at: 'baseline' }, 'alice:remote')
  await db.add('backups', { user_id: 'alice', payload: { retained: true } })
  db.close()
}
