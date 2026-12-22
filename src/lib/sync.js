import { getSyncQueue, prepareOperation, acknowledgeOperation, beginUpload, getInsertWitness,
  markAttempt, createLocalBackup, reconcileTasks } from './db.js'
import { cloudDetails, equal, localTaskId, sameBaseline, sameFields, wireTask } from './taskPersistence.js'

// Never infer deletions from Supabase's default capped first page.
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
}

async function createRemoteId(client) {
  const uuid = crypto.randomUUID()
  // Read-only type probe supports existing UUID, bigint and integer schemas.
  const { data, error } = await client.from('tasks').select('id').eq('id', uuid).limit(1)
  if (!error) return data?.length ? createRemoteId(client) : uuid
  if (error.code !== '22P02') throw error
  const numericType = /bigint/i.test(error.message) ? 'bigint' : /integer/i.test(error.message) ? 'integer' : null
  if (!numericType) throw error
  for (let attempt = 0; attempt < 10; attempt++) {
    const words = crypto.getRandomValues(new Uint32Array(2))
    const candidate = numericType === 'bigint'
      ? String((BigInt(words[0]) << 20n) + BigInt(words[1] & 0xfffff) + 1n)
      : (words[0] & 0x7ffffffe) + 1
    const result = await client.from('tasks').select('id').eq('id', candidate).limit(1)
    if (result.error) throw result.error
    if (!result.data?.length) return candidate
  }
  throw new Error('Could not allocate a task ID. Please retry sync.')
}

export class SyncConflictError extends Error {
  constructor(operation, cloudTask, reason) {
    super(reason || `“${operation.task?.title || 'This task'}” changed in the cloud. Choose which version to keep.`)
    this.name = 'SyncConflictError'
    this.operation = operation
    this.cloudTask = cloudTask
  }
}

function guarded(request, base, detailsEnabled) {
  if (base.updated_at) return request.eq('updated_at', base.updated_at)
  for (const field of ['title', 'priority', 'completed', 'deadline']) {
    request = base[field] == null ? request.is(field, null) : request.eq(field, base[field])
  }
  if (detailsEnabled) request = request.eq('details', JSON.stringify(cloudDetails(base)))
  return request
}
async function attemptWrite(operation, options, perform) {
  const frozen = await beginUpload(operation, options)
  if (!frozen) return null
  try {
    const result = await perform(frozen)
    if (result.error) {
      await markAttempt(frozen, result.error.code === '23505' ? 'duplicate' : 'rejected')
      return { operation: frozen, result }
    }
    return { operation: frozen, result }
  } catch (error) {
    // The prepared attempt (including the exact wire payload) remains durable.
    try { await markAttempt(frozen, 'response-unknown') } catch { /* checkpoint failure also leaves the original attempt intact */ }
    throw error
  }
}

export async function syncTasks(client, userId, isCurrent = () => true, detailsEnabled = false) {
  await createLocalBackup(userId, 'before-sync-run')
  while (isCurrent()) {
    let operation = (await getSyncQueue(userId))[0]
    if (!operation) return
    if (localTaskId(operation.task_id) && operation.remote_id == null) {
      if (operation.type === 'delete') { await acknowledgeOperation(operation); continue }
      operation = await prepareOperation(operation, await createRemoteId(client))
      if (!operation) continue
    }
    if (!isCurrent()) return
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
      if (written.result.error.code !== '23505') throw written.result.error
    }

    const remote = await client.from('tasks').select('*').eq('id', remoteId).eq('user_id', userId).maybeSingle()
    if (remote.error) throw remote.error
    if (!isCurrent()) return
    if (!remote.data && operation.type === 'delete') { await acknowledgeOperation(operation); continue }
    if (operation.legacyInsertUnknown && !operation.confirmedInsertBase && remote.data) {
      throw new SyncConflictError(operation, remote.data, 'An older insert has no durable upload witness. Review both versions before retrying it.')
    }

    // A retry after a lost insert response is acknowledged against the ORIGINAL
    // sent operation, not against a newer edit that happened to inherit its ID.
    const witness = localTaskId(operation.task_id) ? await getInsertWitness(operation) : null
    if (witness && !operation.confirmedInsertBase && remote.data &&
      sameFields(witness.payload, remote.data, witness.detailsEnabled)) {
      if (!witness.detailsEnabled && remote.data.details !== undefined &&
        Object.keys(cloudDetails(remote.data)).length > 0) {
        throw new SyncConflictError(operation, remote.data, 'This insert was sent before cloud details were supported. Review the newer cloud details before continuing.')
      }
      await acknowledgeOperation({ ...operation, queueId: witness.queueId, revision: witness.operationRevision,
        localRevision: witness.localRevision, attemptId: witness.key, wirePayload: witness.payload,
        sent_details_enabled: witness.detailsEnabled, base: witness.base }, remote.data)
      if (detailsEnabled) await reconcileTasks(userId, [remote.data], { complete: false })
      continue
    }

    if (remote.data && operation.type === 'upsert' && sameFields(remote.data, operation.task, detailsEnabled)) {
      const payload = wireTask(operation.task, userId, detailsEnabled)
      const frozen = await beginUpload(operation, { kind: 'read-back-confirmation', payload, detailsEnabled, base: remote.data })
      if (frozen) await acknowledgeOperation(frozen, remote.data)
      continue
    }
    const base = operation.confirmedInsertBase || operation.base
    if (operation.requiresReview) throw new SyncConflictError(operation, remote.data,
      'Saved local details have no trusted cloud baseline. Choose which version to keep; both versions are preserved in local backups.')

    if (!remote.data && operation.recreate && operation.task) {
      const payload = wireTask(operation.task, userId, detailsEnabled, remoteId)
      const written = await attemptWrite(operation, { kind: 'insert', payload, detailsEnabled },
        (frozen) => client.from('tasks').insert(frozen.wirePayload).select().maybeSingle())
      if (!written) continue
      if (written.result.error) throw written.result.error
      await acknowledgeOperation(written.operation, written.result.data)
      continue
    }
    if (!remote.data || !base || !sameBaseline(base, remote.data, detailsEnabled)) throw new SyncConflictError(operation, remote.data)
    if (operation.type === 'upsert' && detailsEnabled && base.details === undefined &&
      !equal(cloudDetails(operation.task), cloudDetails(remote.data))) {
      throw new SyncConflictError(operation, remote.data, 'This pending change predates cloud details. Review the local and cloud versions before uploading metadata.')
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
  }
}
