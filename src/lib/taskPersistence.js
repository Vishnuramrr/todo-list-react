// Only these user-facing fields are allowed in the cloud JSON document.
export const CLOUD_DETAIL_FIELDS = ['status', 'startDate', 'category', 'project', 'tags', 'notes', 'subtasks', 'completedAt']
export const sameId = (a, b) => a != null && b != null && String(a) === String(b)
export const localTaskId = (id) => typeof id === 'string' && id.startsWith('local-')
export const metadataKey = (owner, id) => `${owner}:${id}`
export const newRevision = () => crypto.randomUUID()

export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
  return JSON.stringify(value)
}
export const equal = (a, b) => stableStringify(a) === stableStringify(b)

export function cloudDetails(task) {
  const input = task?.details && typeof task.details === 'object' ? task.details : {}
  return Object.fromEntries(CLOUD_DETAIL_FIELDS.filter((key) => input[key] !== undefined).map((key) => [key,
    key === 'subtasks' && Array.isArray(input[key])
      ? input[key].map(({ id, title, completed }) => ({ id, title, completed: Boolean(completed) }))
      : structuredClone(input[key])]))
}

// Legacy inline fields remain readable, but all new persistence separates them.
export function splitLocalTask(input, previous = {}) {
  const { localMeta, _detailsLocalOnly, details, ...task } = input
  const legacy = details && typeof details === 'object' ? details : {}
  // UI snapshots may carry old control metadata. Only recurrence preferences
  // and preserved unknown details may be supplied by callers; revision/identity
  // and upload witnesses always come from the destination's metadata store.
  const meta = { ...previous }
  meta.recurrence = localMeta?.recurrence ?? legacy.recurrence ?? previous.recurrence ?? 'none'
  meta.nextOccurrenceCreated = localMeta?.nextOccurrenceCreated ?? legacy.nextOccurrenceCreated ?? previous.nextOccurrenceCreated ?? false
  meta.detailsLocalOnly = _detailsLocalOnly ?? previous.detailsLocalOnly ?? false
  const extras = Object.fromEntries(Object.entries(legacy).filter(([key]) => !CLOUD_DETAIL_FIELDS.includes(key) && !['recurrence', 'nextOccurrenceCreated'].includes(key)))
  meta.unsupportedDetails = { ...previous.unsupportedDetails, ...localMeta?.unsupportedDetails, ...extras }
  if (details !== undefined) task.details = cloudDetails(input)
  return { task, meta }
}

export function wireTask(task, userId, detailsEnabled, id) {
  return { ...(id != null ? { id } : {}), user_id: userId, title: task.title,
    priority: task.priority, deadline: task.deadline || null, completed: task.completed,
    ...(detailsEnabled ? { details: cloudDetails(task) } : {}) }
}

export function sameFields(a, b, includeDetails = false) {
  return Boolean(a && b) && ['title', 'priority', 'completed', 'deadline'].every((key) => (a[key] ?? null) === (b[key] ?? null)) &&
    (!includeDetails || equal(cloudDetails(a), cloudDetails(b)))
}

export function sameBaseline(a, b, includeDetails = false) {
  if (!sameFields(a, b, includeDetails)) return false
  return !a.updated_at || a.updated_at === b.updated_at
}

function microseconds(value) {
  const match = typeof value === 'string' && value.match(/^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})$/)
  if (!match) return null
  const time = Date.parse(match[1] + match[3])
  if (!Number.isFinite(time)) return null
  return BigInt(time) * 1000n + BigInt((match[2] || '').padEnd(6, '0').slice(0, 6))
}
export function olderVersion(candidate, current) {
  // An unversioned delayed response cannot supersede a versioned snapshot.
  if (current?.updated_at && !candidate?.updated_at) return true
  const a = microseconds(candidate?.updated_at), b = microseconds(current?.updated_at)
  return a != null && b != null && a < b
}
