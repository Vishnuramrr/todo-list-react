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
  },
  blocking() { void dbPromise.then((db) => db.close()) },
})

async function entries(store) {
  const [keys, values] = await Promise.all([store.getAllKeys(), store.getAll()])
  return keys.map((entryKey, index) => ({ key: entryKey, value: values[index] }))
}
async function captureState(tx, owner) {
  const scoped = async (name) => owner == null ? tx.objectStore(name).getAll() : tx.objectStore(name).index('user_id').getAll(owner)
  const keyed = async (name) => (await entries(tx.objectStore(name))).filter((entry) => owner == null || String(entry.key).startsWith(`${owner}:`))
  const [tasks, operations, aliases, snapshots, metadata, conflicts, attempts, activity, syncState,
    habits, habitCompletions, habitOperations] = await Promise.all([
    scoped('tasks'), scoped('syncQueue'), keyed('taskAliases'), keyed('cloudSnapshots'), scoped('taskMeta'),
    scoped('preservationConflicts'), scoped('uploadAttempts'), scoped('activity'),
    owner == null ? tx.objectStore('syncState').getAll() : tx.objectStore('syncState').get(owner),
    scoped('habits'), scoped('habitCompletions'), scoped('habitSyncQueue'),
  ])
  return { tasks, operations, aliases, snapshots, metadata, conflicts, attempts, activity,
    syncState: syncState || null, habits, habitCompletions, habitOperations }
}
async function captureUpgrade(tx, oldVersion) {
  await tx.objectStore('backups').add({ user_id: '__database_upgrade__', format: 1,
    schemaVersion: oldVersion, created_at: new Date().toISOString(), reason: `schema-upgrade-v${oldVersion}-v6`,
    payload: await captureState(tx, null) })
}
async function checkpoint(tx, owner, reason) {
  const payload = await captureState(tx, owner)
  const latest = await tx.objectStore('backups').index('user_id').openCursor(owner, 'prev')
  if (latest && equal(latest.value.payload, payload)) return latest.value.backupId
  return tx.objectStore('backups').add({ user_id: owner, format: 1, schemaVersion: DB_VERSION,
    created_at: new Date().toISOString(), reason, payload })
}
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
// Shared transaction wrapper for separately maintained local modules.
// Reuses the existing checkpoint + normalization + rollback safeguards.
export function withLocalPreservation(owner, reason, callback) {
  return write(owner, reason, callback)
}

async function resolveId(tx, owner, taskId) {
  const seen = new Set()
  for (;;) {
    if (seen.has(String(taskId))) throw new Error('A task alias cycle needs recovery review.')
    seen.add(String(taskId))
    const next = await tx.objectStore('taskAliases').get(key(owner, taskId))
    if (next == null || sameId(next, taskId)) return taskId
    taskId = next
  }
}
async function metaFor(tx, owner, taskId) {
  return (await tx.objectStore('taskMeta').get(key(owner, taskId))) || { key: key(owner, taskId), user_id: owner, task_id: taskId }
}
async function putMeta(tx, owner, taskId, meta) {
  await tx.objectStore('taskMeta').put({ ...meta, key: key(owner, taskId), user_id: owner, task_id: taskId })
}
function hydrated(task, meta = {}) {
  const split = splitLocalTask(task, meta)
  return { ...split.task, localMeta: split.meta }
}
async function normalizeUser(tx, owner) {
  const state = await tx.objectStore('syncState').get(owner)
  if (state?.localFormat === 1) return
  const tasks = tx.objectStore('tasks')
  for (const raw of await tasks.index('user_id').getAll(owner)) {
    const previous = await metaFor(tx, owner, raw.id)
    const split = splitLocalTask(raw, previous)
    const baseline = await tx.objectStore('cloudSnapshots').get(key(owner, raw.id))
    if (raw.details !== undefined && (baseline?.details === undefined || !equal(cloudDetails(raw), cloudDetails(baseline)))) {
      split.meta.detailsLocalOnly = true
    }
    split.meta.localRevision ||= newRevision()
    await tasks.put(split.task)
    await putMeta(tx, owner, raw.id, split.meta)
  }
  const queue = tx.objectStore('syncQueue')
  for (const op of await queue.index('user_id').getAll(owner)) {
    const previous = await metaFor(tx, owner, op.task_id)
    const split = op.task ? splitLocalTask(op.task, previous) : { meta: previous }
    const meta = { ...previous, ...split.meta, localRevision: previous.localRevision || newRevision() }
    await putMeta(tx, owner, op.task_id, meta)
    await queue.put({ ...op, task: op.task ? split.task : null,
      revision: op.revision || newRevision(), localRevision: op.localRevision || meta.localRevision,
      legacyInsertUnknown: Boolean(op.remote_id != null && !previous.insertWitness && op.sent_task),
    })
  }
  await tx.objectStore('syncState').put({ ...state, user_id: owner, localFormat: 1 })
}

export function createLocalBackup(owner, reason = 'manual-checkpoint') {
  return write(owner, reason, async (_tx, backupId) => backupId)
}
export async function listLocalBackups(owner) {
  const db = await dbPromise
  const tx = db.transaction('backups', 'readonly')
  const result = []
  let cursor = await tx.store.index('user_id').openCursor(owner, 'prev')
  while (cursor) {
    const b = cursor.value
    result.push({ backupId: b.backupId, created_at: b.created_at, reason: b.reason,
      tasks: b.payload.tasks.length, operations: b.payload.operations.length,
      habits: (b.payload.habits || []).length, habitCompletions: (b.payload.habitCompletions || []).length,
      habitOperations: (b.payload.habitOperations || []).length })
    cursor = await cursor.continue()
  }
  await tx.done
  return result
}
export async function exportLocalBackup(owner, backupId) {
  const db = await dbPromise
  const backup = await db.get('backups', backupId)
  if (!backup || backup.user_id !== owner) throw new Error('This backup belongs to another user or is unavailable.')
  return { product: 'MySpace', ...backup }
}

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
  const id = await resolveId(tx, owner, taskId)
  const task = await tx.objectStore('tasks').get(id)
  const result = task?.user_id === owner ? hydrated(task, await metaFor(tx, owner, id)) : null
  await tx.done
  return result
}
export async function getSyncQueue(owner) {
  const db = await dbPromise
  return db.getAllFromIndex('syncQueue', 'user_id', owner)
}
export async function getRecentActivity(owner) {
  const db = await dbPromise
  const events = await db.getAllFromIndex('activity', 'user_id', owner)
  return events.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8)
}
export async function getPreservedRecords(owner) {
  const db = await dbPromise
  return (await db.getAllFromIndex('preservationConflicts', 'user_id', owner))
    .filter((record) => record.state === 'needs-review').sort((a, b) => b.created_at.localeCompare(a.created_at))
}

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
}
export function commitTaskChange(owner, taskId, task = null) { return commitTaskChanges(owner, [{ taskId, task }]) }

export function prepareOperation(operation, remoteId) {
  return write(operation.user_id, 'before-insert-identity', async (tx) => {
    const queue = tx.objectStore('syncQueue')
    const current = await queue.get(operation.queueId)
    if (!current || (operation.revision && current.revision !== operation.revision)) return null
    const meta = await metaFor(tx, operation.user_id, current.task_id)
    const id = current.remote_id ?? meta.remoteId ?? remoteId
    const prepared = { ...current, remote_id: id }
    await queue.put(prepared)
    await putMeta(tx, operation.user_id, current.task_id, { ...meta, remoteId: id })
    return prepared
  })
}

export function beginUpload(operation, { kind, payload, detailsEnabled, base }) {
  return write(operation.user_id, 'before-upload', async (tx) => {
    const current = await tx.objectStore('syncQueue').get(operation.queueId)
    if (!current || (operation.revision && current.revision !== operation.revision)) return null
    const attemptId = newRevision()
    const attempt = { key: attemptId, user_id: operation.user_id, task_id: current.task_id,
      queueId: current.queueId, operationRevision: current.revision, localRevision: current.localRevision,
      kind, payload: structuredClone(payload), detailsEnabled, base: structuredClone(base || null),
      remote_id: current.remote_id ?? current.task_id, created_at: new Date().toISOString(), state: 'prepared' }
    await tx.objectStore('uploadAttempts').put(attempt)
    if (kind === 'insert') {
      const meta = await metaFor(tx, operation.user_id, current.task_id)
      if (!meta.insertWitness) await putMeta(tx, operation.user_id, current.task_id, { ...meta, insertWitness: attempt })
    }
    return { ...current, attemptId, wirePayload: attempt.payload, sent_details_enabled: detailsEnabled }
  })
}
export async function getInsertWitness(operation) {
  const db = await dbPromise
  const meta = await db.get('taskMeta', key(operation.user_id, operation.task_id))
  return meta?.insertWitness || null
}
export function markAttempt(operation, state) {
  if (!operation.attemptId) return Promise.resolve()
  return write(operation.user_id, 'before-attempt-state', async (tx) => {
    const attempt = await tx.objectStore('uploadAttempts').get(operation.attemptId)
    if (attempt) await tx.objectStore('uploadAttempts').put({ ...attempt, state, finished_at: new Date().toISOString() })
  })
}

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
      }
      const existingSnapshot = await tx.objectStore('cloudSnapshots').get(key(owner, cloudTask.id))
      if (olderVersion(cloudTask, existingSnapshot)) {
        if (attempt) await tx.objectStore('uploadAttempts').put({ ...attempt, state: 'stale-response' })
        return // Never let a late response replace a newer version or clear its queue.
      }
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
  })
}

async function preserve(tx, owner, recordId, record) {
  const existing = await tx.objectStore('preservationConflicts').get(key(owner, recordId))
  if (!existing) await tx.objectStore('preservationConflicts').put({ ...record, key: key(owner, recordId),
    user_id: owner, state: record.state || 'needs-review', created_at: new Date().toISOString() })
}
export function reconcileTasks(owner, cloudTasks, { complete = true } = {}) {
  return write(owner, 'before-cloud-reconciliation', async (tx) => {
    const tasks = tx.objectStore('tasks'), snapshots = tx.objectStore('cloudSnapshots'), queueStore = tx.objectStore('syncQueue')
    const queue = await queueStore.index('user_id').getAll(owner)
    const local = await tasks.index('user_id').getAll(owner)
    const cloudIds = new Set()
    for (const row of cloudTasks) {
      if (row.user_id !== owner) throw new Error('Cloud data contained a different task owner. Local data was not reconciled.')
      cloudIds.add(String(row.id))
      const previous = await snapshots.get(key(owner, row.id))
      if (olderVersion(row, previous)) continue
      const before = await tasks.get(row.id)
      const meta = await metaFor(tx, owner, row.id)
      const pending = queue.some((op) => sameId(op.task_id, row.id) || sameId(op.remote_id, row.id))
      await snapshots.put(row, key(owner, row.id))
      if (pending) continue
      let display = splitLocalTask(row, meta).task
      let nextMeta = { ...meta, archived: false }
      // Also protect old/imported records lacking the historical dirty marker.
      const localDetailsDirty = meta.detailsLocalOnly || (before?.details !== undefined &&
        (previous?.details === undefined || !equal(cloudDetails(before), cloudDetails(previous))))
      if (before?.details !== undefined && row.details === undefined) {
        display = { ...display, details: before.details }
        nextMeta.detailsLocalOnly = true
      } else if (before && localDetailsDirty && row.details !== undefined) {
        if (equal(cloudDetails(before), cloudDetails(row))) nextMeta.detailsLocalOnly = false
        else {
          const revision = newRevision()
          const migrated = { ...display, details: cloudDetails(before) }
          const trusted = previous?.details !== undefined && !meta.needsDetailsReview
          const operation = { user_id: owner, task_id: row.id, type: 'upsert', task: migrated,
            revision, localRevision: meta.localRevision || revision, detailsOnly: true,
            base: trusted ? previous : row, requiresReview: !trusted }
          operation.queueId = await queueStore.add(operation)
          queue.push(operation)
          display = migrated
          nextMeta.detailsLocalOnly = true
        }
      }
      await tasks.put(display)
      await putMeta(tx, owner, row.id, nextMeta)
    }
    // Preserve missing cloud records; never sweep/delete the entire local cache.
    for (const task of complete ? local : []) {
      if (cloudIds.has(String(task.id)) || queue.some((op) => sameId(op.task_id, task.id) || sameId(op.remote_id, task.id))) continue
      const meta = await metaFor(tx, owner, task.id)
      if (meta.archived) continue
      await preserve(tx, owner, `missing:${task.id}:${newRevision()}`, { kind: 'cloud-missing', task, localMeta: meta,
        message: 'This local task was absent from a complete cloud refresh. It has been archived for review, not deleted.' })
      await putMeta(tx, owner, task.id, { ...meta, archived: true })
    }
    // Pending local data always overlays cloud data, including deletes.
    for (const op of queue) {
      if (op.type === 'upsert') {
        await tasks.put(op.task)
        const meta = await metaFor(tx, owner, op.task_id)
        await putMeta(tx, owner, op.task_id, { ...meta, archived: false })
      }
      if (op.remote_id != null && !sameId(op.remote_id, op.task_id)) {
        const meta = await metaFor(tx, owner, op.remote_id)
        await putMeta(tx, owner, op.remote_id, { ...meta, archived: true })
      }
    }
  }).then(() => getLocalTasks(owner))
}

export function resolveTaskConflict(owner, operation, cloudTask, keepLocal) {
  return write(owner, 'before-conflict-resolution', async (tx) => {
    const queue = tx.objectStore('syncQueue'), tasks = tx.objectStore('tasks')
    const id = await resolveId(tx, owner, operation.task_id)
    const pending = (await queue.index('user_id').getAll(owner)).filter((op) => sameId(op.task_id, id))
    const meta = await metaFor(tx, owner, id)
    const revision = newRevision()
    await preserve(tx, owner, `choice:${newRevision()}`, { kind: 'conflict-choice', state: 'resolved',
      task: await tasks.get(id), cloudTask, operation, message: 'Version before an explicit conflict choice.' })
    for (const entry of pending) {
      if (keepLocal) await queue.put({ ...entry, revision: newRevision(), base: cloudTask,
        requiresReview: false, recreate: !cloudTask, localRevision: revision,
        ...(cloudTask ? { confirmedInsertBase: cloudTask } : {}) })
      else await queue.delete(entry.queueId)
    }
    await putMeta(tx, owner, id, { ...meta, localRevision: revision })
    if (!keepLocal) {
      const previous = await tasks.get(id)
      if (previous) await putMeta(tx, owner, id, { ...meta, localRevision: revision, archived: true })
      if (cloudTask) {
        if (cloudTask.user_id !== owner) throw new Error('Conflict owner mismatch.')
        await tasks.put(splitLocalTask(cloudTask, meta).task)
        await snapshotsPut(tx, owner, cloudTask)
        await putMeta(tx, owner, cloudTask.id, { ...meta, localRevision: revision, archived: false, detailsLocalOnly: false })
        if (!sameId(cloudTask.id, id)) await tx.objectStore('taskAliases').put(cloudTask.id, key(owner, id))
      }
    }
  })
}
async function snapshotsPut(tx, owner, task) { await tx.objectStore('cloudSnapshots').put(task, key(owner, task.id)) }

// Recovery is staged: active records and existing queue entries are not overwritten.
export async function stageBackupRecovery(owner, backupId) {
  const backup = await exportLocalBackup(owner, backupId)
  return write(owner, 'before-recovery-staging', async (tx) => {
    for (const task of backup.payload.tasks) {
      if (task.user_id !== owner) throw new Error('Invalid backup task owner.')
      const metadata = backup.payload.metadata.find((item) => sameId(item.task_id, task.id)) || {}
      // Review includes matching snapshots too: choosing a checkpoint must not
      // claim success while silently hiding all of its saved tasks.
      await preserve(tx, owner, `backup:${backupId}:${task.id}`, {
        kind: 'backup-task', task, localMeta: metadata, backupId,
        message: 'Saved task available for recovery as a new copy. Current tasks remain unchanged.' })
    }
    for (const habit of (backup.payload.habits || [])) {
      if (habit.user_id !== owner) throw new Error('Invalid backup habit owner.')
      const completions = (backup.payload.habitCompletions || []).filter((row) => sameId(row.habit_id, habit.id))
      await preserve(tx, owner, `backup-habit:${backupId}:${habit.id}`, {
        kind: 'backup-habit', habit, completions, backupId,
        message: 'Saved habit and its history can be restored as a new local copy. Existing records remain unchanged.' })
      const recordKey = key(owner, `backup-habit:${backupId}:${habit.id}`)
      const existing = await tx.objectStore('preservationConflicts').get(recordKey)
      if (existing.completions === undefined) await tx.objectStore('preservationConflicts').put({ ...existing, completions })
    }
    for (const completion of (backup.payload.habitCompletions || [])) {
      if (completion.user_id !== owner) throw new Error('Invalid backup habit-completion owner.')
      await preserve(tx, owner, `backup-habit-completion:${backupId}:${completion.id}`, {
        kind: 'backup-habit-completion', completion, backupId,
        message: 'Saved habit completion preserved for recovery. Current records remain unchanged.' })
    }
    for (const operation of (backup.payload.habitOperations || [])) {
      if (operation.user_id !== owner) throw new Error('Invalid backup habit-operation owner.')
      await preserve(tx, owner, `backup-habit-operation:${backupId}:${operation.queueId}`, {
        kind: 'backup-habit-operation', operation, backupId,
        message: 'Pending habit sync operation preserved; it will not be replayed automatically.' })
    }
    for (const operation of backup.payload.operations.filter((op) => op.type === 'delete')) {
      await preserve(tx, owner, `backup-delete:${backupId}:${operation.queueId}`, { kind: 'backup-operation',
        operation, backupId, message: 'An old pending deletion is preserved in the backup and will not be replayed automatically.' })
    }
    for (const operation of backup.payload.operations.filter((op) => op.type === 'upsert' && op.task)) {
      if (operation.task.user_id !== owner) throw new Error('Invalid backup operation owner.')
      if (backup.payload.tasks.some((task) => equal(task, operation.task))) continue
      await preserve(tx, owner, `backup-upsert:${backupId}:${operation.queueId}`, {
        kind: 'backup-task', task: operation.task, operation, backupId,
        localMeta: backup.payload.metadata.find((item) => sameId(item.task_id, operation.task_id)) || {},
        message: 'A saved pending edit is available as a new copy. Its old operation will not be replayed.' })
    }
    const records = (await tx.objectStore('preservationConflicts').index('user_id').getAll(owner))
      .filter((record) => record.backupId === backupId)
    return { backupId, records }
  })
}
export function restorePreservedTask(owner, recordKey) {
  return write(owner, 'before-recovery-copy', async (tx) => {
    const record = await tx.objectStore('preservationConflicts').get(recordKey)
    if (!record || record.user_id !== owner || !record.task) throw new Error('No recoverable task was found for this user.')
    if (record.state !== 'needs-review') throw new Error('This saved record has already been restored. Its existing recovery copy was kept.')
    const id = `local-${newRevision()}`
    const task = hydrated(record.task, record.localMeta)
    await changeInTransaction(tx, owner, id, { ...task, id, user_id: owner,
      title: `${task.title} (recovered)`.slice(0, 300), created_at: new Date().toISOString(),
      localMeta: { ...task.localMeta, archived: false, deleted: false, nextOccurrenceCreated: false } }, 'Recovered')
    await tx.objectStore('preservationConflicts').put({ ...record, state: 'restored-as-copy', restored_id: id })
    return id
  })
}

// Legacy helper exports remain available; every destructive operation checkpoints.
export function saveLocalTask(task) {
  return write(task.user_id, 'before-cache-save', async (tx) => {
    const meta = await metaFor(tx, task.user_id, task.id)
    const split = splitLocalTask(task, meta)
    await tx.objectStore('tasks').put(split.task)
    await putMeta(tx, task.user_id, task.id, split.meta)
  })
}
export async function deleteLocalTask(id) {
  const db = await dbPromise, task = await db.get('tasks', id)
  if (!task) return
  return write(task.user_id, 'before-explicit-cache-delete', async (tx) => { await tx.objectStore('tasks').delete(id) })
}
export function clearLocalTasks(owner) {
  return write(owner, 'before-explicit-cache-clear', async (tx) => {
    for (const task of await tx.objectStore('tasks').index('user_id').getAll(owner)) await tx.objectStore('tasks').delete(task.id)
  })
}
export function addToSyncQueue(operation) {
  return write(operation.user_id, 'before-outbox-add', (tx) => tx.objectStore('syncQueue').add({ ...operation, revision: operation.revision || newRevision() }))
}
export async function removeFromSyncQueue(queueId) {
  const db = await dbPromise, op = await db.get('syncQueue', queueId)
  if (!op) return
  return write(op.user_id, 'before-explicit-outbox-removal', (tx) => tx.objectStore('syncQueue').delete(queueId))
}
export function clearSyncQueue(owner) {
  return write(owner, 'before-explicit-outbox-clear', async (tx) => {
    for (const op of await tx.objectStore('syncQueue').index('user_id').getAll(owner)) await tx.objectStore('syncQueue').delete(op.queueId)
  })
}
