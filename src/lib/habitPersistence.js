import { dbPromise, withLocalPreservation } from './db.js'
import { equal, newRevision } from './taskPersistence.js'
import { localDate } from './tasks.js'
import { completionDate, completionStatus, habitQuantity, habitRule, habitRuleOn, habitStartDate,
  isHabitScheduled, requireDate, sameHabitId, shiftHabitDate, validateHabit, validateId, validateOwner } from './habits.js'

const active = (row) => !row.localMeta?.archived
const stamp = () => new Date().toISOString()
const cleanPayload = (row) => { const { localMeta: _localMeta, ...payload } = row; return payload }
export async function queueHabitOperation(tx, owner, entity, row, action = 'upsert') {
  return tx.objectStore('habitSyncQueue').add({ user_id: owner, entity, entity_id: row.id, action,
    payload: action === 'upsert' ? cleanPayload(row) : null,
    revision: newRevision(), localRevision: row.revision, created_at: stamp() })
}
async function ownedHabit(tx, owner, id, includeArchived = false) {
  const habit = await tx.objectStore('habits').get(id)
  if (!habit || habit.user_id !== owner || (!includeArchived && !active(habit))) throw new Error('Habit not found for this user.')
  return habit
}
async function dayRows(tx, owner, habitId, date) {
  return (await tx.objectStore('habitCompletions').index('user_id').getAll(owner))
    .filter((row) => active(row) && sameHabitId(row.habit_id, habitId) && completionDate(row) === date)
}
export async function getLocalHabits(owner, { includeArchived = false } = {}) {
  validateOwner(owner)
  return (await (await dbPromise).getAllFromIndex('habits', 'user_id', owner))
    .filter((habit) => includeArchived || active(habit)).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
}
export async function getLocalHabit(owner, id) {
  validateOwner(owner); validateId(id)
  const row = await (await dbPromise).get('habits', id)
  return row?.user_id === owner && active(row) ? row : null
}
export async function getHabitSnapshot(owner) {
  validateOwner(owner)
  const db = await dbPromise, tx = db.transaction(['habits','habitCompletions','habitSyncQueue'], 'readonly')
  const habits = (await tx.objectStore('habits').index('user_id').getAll(owner)).filter(active)
  const rows = (await tx.objectStore('habitCompletions').index('user_id').getAll(owner)).filter(active)
  const operations = await tx.objectStore('habitSyncQueue').index('user_id').getAll(owner)
  await tx.done
  return { habits, completions: Object.fromEntries(habits.map((habit) => [habit.id, rows.filter((row) => sameHabitId(row.habit_id, habit.id))])), pending: operations.length }
}
export function saveLocalHabit(input, { expectedRevision } = {}) {
  validateOwner(input?.user_id); validateId(input?.id)
  return withLocalPreservation(input.user_id, 'before-habit-save', async (tx) => {
    const store = tx.objectStore('habits'), existing = await store.get(input.id)
    if (existing && (existing.user_id !== input.user_id || !active(existing))) throw new Error('This habit is unavailable. Recover a deleted habit as a new copy.')
    if (existing && expectedRevision !== undefined && expectedRevision !== existing.revision) throw new Error('This habit changed in another window. Reload before saving.')
    const today = localDate(), now = stamp()
    const candidate = validateHabit({ ...existing, ...input, created_at: existing?.created_at || input.created_at || now,
      startDate: input.startDate ?? (existing ? habitStartDate(existing, today) : today), scheduleHistory: undefined }, today)
    if (existing && candidate.startDate !== habitStartDate(existing, today)) throw new Error('An existing habit start date cannot be changed; history was preserved.')
    const history = existing ? validateHabit(existing, today).scheduleHistory : candidate.scheduleHistory
    const requested = habitRule(candidate)
    if (existing && !equal(habitRule(history.at(-1)), requested)) {
      const effectiveFrom = candidate.startDate > today ? candidate.startDate : shiftHabitDate(today, 1)
      candidate.scheduleHistory = [...history.filter((entry) => entry.effectiveFrom < effectiveFrom), { effectiveFrom, ...requested }]
    } else candidate.scheduleHistory = history
    const saved = { ...candidate, localMeta: existing?.localMeta || {}, revision: newRevision(), updated_at: now }
    await store.put(saved)
    await queueHabitOperation(tx, input.user_id, 'habit', saved)
    return saved
  })
}

// Shared by normal persistence and recovery; all callers run inside the existing
// preservation transaction. Recovery is explicit and can retain unscheduled history.
export async function putHabitCompletion(tx, owner, habit, input, { recovery = false } = {}) {
  const today = localDate(), date = requireDate(input.date || completionDate(input))
  if (!recovery && date > today) throw new Error('Future habit completions cannot be recorded.')
  if (!recovery && !isHabitScheduled(habit, date)) throw new Error('This habit is not scheduled on that date.')
  const store = tx.objectStore('habitCompletions')
  if (input.id != null) {
    validateId(input.id, 'Completion')
    const identified = await store.get(input.id)
    if (identified && (identified.user_id !== owner || !sameHabitId(identified.habit_id, habit.id) || completionDate(identified) !== date)) throw new Error('Completion identity belongs to another owner, habit or date.')
    if (identified?.localMeta?.archived) throw new Error('This completion is archived. Use a new completion identity to preserve its history.')
  }
  const matches = await dayRows(tx, owner, habit.id, date)
  if (matches.length > 1) throw new Error(`Multiple saved completions exist for ${date}. Review them before changing progress.`)
  const existing = matches[0]
  if (input.expectedRevision !== undefined && input.expectedRevision !== existing?.revision) throw new Error('Habit progress changed in another window. Reload before saving.')
  const rule = habitRuleOn(habit, date)
  const trackingType = existing?.trackingType || (recovery ? input.trackingType : null) || rule.trackingType
  if (!['completion', 'quantity'].includes(trackingType)) throw new Error('Saved habit tracking type needs review.')
  const target = trackingType === 'quantity' ? habitQuantity(existing?.target ?? (recovery ? input.target : undefined) ?? rule.targetQuantity, 'Target quantity', true) : 1
  if (input.completed !== undefined && typeof input.completed !== 'boolean') throw new Error('Completion must be true or false.')
  const quantity = trackingType === 'quantity' ? habitQuantity(input.quantity ?? 0) : input.completed ? 1 : 0
  if (trackingType === 'completion' && input.quantity !== undefined && habitQuantity(input.quantity) !== quantity) throw new Error('One-time completion quantity must match its completed state.')
  const completed = trackingType === 'quantity' ? quantity >= target : Boolean(input.completed)
  if (trackingType === 'quantity' && input.completed !== undefined && input.completed !== completed) throw new Error('Completed state must match the saved quantity target.')
  if (input.completed_at != null && (typeof input.completed_at !== 'string' || !Number.isFinite(Date.parse(input.completed_at)))) throw new Error('Completion timestamp is invalid.')
  if (input.target !== undefined && habitQuantity(input.target, 'Target quantity', true) !== target) throw new Error('The occurrence target is controlled by its saved schedule.')
  const fields = { date, quantity, target, trackingType, unit: existing?.unit ?? (recovery ? input.unit : undefined) ?? rule.unit, completed }
  if (existing && Object.entries(fields).every(([key, value]) => equal(existing[key], value))) return existing
  const now = stamp()
  const saved = { ...existing, id: existing?.id || input.id || newRevision(), user_id: owner, habit_id: habit.id,
    ...fields, created_at: existing?.created_at || (recovery ? input.created_at : null) || now, updated_at: now,
    completed_at: completed ? (existing?.completed ? existing.completed_at || now : (recovery ? input.completed_at : null) || now) : null,
    localMeta: recovery ? input.localMeta || {} : existing?.localMeta || {}, revision: newRevision() }
  await store.put(saved)
  await queueHabitOperation(tx, owner, 'completion', saved)
  return saved
}
export function saveHabitCompletion(input) {
  validateOwner(input?.user_id); validateId(input?.habit_id)
  return withLocalPreservation(input.user_id, 'before-habit-completion-save', async (tx) => {
    const habit = await ownedHabit(tx, input.user_id, input.habit_id)
    return putHabitCompletion(tx, input.user_id, habit, input)
  })
}
export function recordHabitProgress(owner, habitId, { date = localDate(), quantity, delta, complete = false } = {}) {
  validateOwner(owner); validateId(habitId); requireDate(date)
  if (typeof complete !== 'boolean') throw new Error('Completion must be true or false.')
  return withLocalPreservation(owner, 'before-habit-progress', async (tx) => {
    const habit = await ownedHabit(tx, owner, habitId)
    const rows = await dayRows(tx, owner, habitId, date)
    if (rows.length > 1) throw new Error('Duplicate daily history needs review before updating this habit.')
    const current = completionStatus(habit, rows[0], date)
    if (delta !== undefined && quantity !== undefined) throw new Error('Choose an absolute quantity or an increment, not both.')
    let value = complete ? current.target : quantity
    if (delta !== undefined) {
      if (typeof delta !== 'number' || !Number.isFinite(delta)) throw new Error('Quantity adjustment must be finite.')
      value = Math.max(0, current.quantity + delta)
    }
    if (current.trackingType === 'completion') {
      if (delta !== undefined || (value !== undefined && ![0, 1].includes(habitQuantity(value)))) throw new Error('One-time habits accept only complete or incomplete progress.')
      return putHabitCompletion(tx, owner, habit, { date, completed: complete || Boolean(Number(value)) })
    }
    return putHabitCompletion(tx, owner, habit, { date, quantity: habitQuantity(value ?? 0) })
  })
}
async function archiveCompletion(tx, owner, row) {
  const archived = { ...row, localMeta: { ...row.localMeta, archived: true }, revision: newRevision(), updated_at: stamp() }
  await tx.objectStore('habitCompletions').put(archived)
  await queueHabitOperation(tx, owner, 'completion', archived, 'delete')
}
export function deleteLocalHabit(owner, habitId) {
  validateOwner(owner); validateId(habitId)
  return withLocalPreservation(owner, 'before-habit-delete', async (tx) => {
    const habit = await tx.objectStore('habits').get(habitId)
    if (!habit || habit.user_id !== owner || !active(habit)) return false
    const rows = await tx.objectStore('habitCompletions').index('user_id').getAll(owner)
    for (const row of rows.filter((row) => active(row) && sameHabitId(row.habit_id, habitId))) await archiveCompletion(tx, owner, row)
    const archived = { ...habit, localMeta: { ...habit.localMeta, archived: true }, updated_at: stamp(), revision: newRevision() }
    await tx.objectStore('habits').put(archived)
    await queueHabitOperation(tx, owner, 'habit', archived, 'delete')
    return true
  })
}
export async function getHabitCompletions(owner, habitId, { from, to, includeArchived = false } = {}) {
  validateOwner(owner); validateId(habitId)
  if (from) requireDate(from); if (to) requireDate(to)
  if (from && to && from > to) throw new Error('History end date must not precede its start date.')
  const rows = await (await dbPromise).getAllFromIndex('habitCompletions', 'user_id', owner)
  return rows.filter((row) => sameHabitId(row.habit_id, habitId) && (includeArchived || active(row)))
    .filter((row) => { const date = completionDate(row); return (!from && !to) || (date && (!from || date >= from) && (!to || date <= to)) })
    .sort((a, b) => (completionDate(a) || '').localeCompare(completionDate(b) || ''))
}
export function deleteHabitCompletion(owner, id) {
  validateOwner(owner); validateId(id, 'Completion')
  return withLocalPreservation(owner, 'before-habit-completion-delete', async (tx) => {
    const row = await tx.objectStore('habitCompletions').get(id)
    if (!row || row.user_id !== owner || !active(row)) return false
    await archiveCompletion(tx, owner, row)
    return true
  })
}
export function undoHabitDay(owner, habitId, date = localDate()) {
  validateOwner(owner); validateId(habitId); requireDate(date)
  return withLocalPreservation(owner, 'before-habit-day-undo', async (tx) => {
    const rows = await dayRows(tx, owner, habitId, date)
    for (const row of rows) await archiveCompletion(tx, owner, row)
    return rows.length > 0
  })
}
export async function getHabitSyncQueue(owner) { validateOwner(owner); return (await dbPromise).getAllFromIndex('habitSyncQueue', 'user_id', owner) }
export function removeHabitSyncOperation(owner, queueId, uploadedRevision) {
  validateOwner(owner)
  if (!Number.isSafeInteger(queueId) || typeof uploadedRevision !== 'string' || !uploadedRevision) throw new Error('A queue ID and exact uploaded operation revision are required.')
  return withLocalPreservation(owner, 'before-habit-sync-acknowledgement', async (tx) => {
    const store = tx.objectStore('habitSyncQueue'), operation = await store.get(queueId)
    if (!operation || operation.user_id !== owner || operation.revision !== uploadedRevision) return false
    await store.delete(queueId)
    return true
  })
}
