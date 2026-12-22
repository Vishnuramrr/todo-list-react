import { withLocalPreservation } from './db.js'
import { completionDate, habitStartDate, sameHabitId, validateHabit, validateOwner } from './habits.js'
import { putHabitCompletion, queueHabitOperation } from './habitPersistence.js'
import { localDate } from './tasks.js'
import { newRevision } from './taskPersistence.js'

export function habitRecoveryDuplicates(record) {
  const grouped = new Map()
  for (const row of record.completions || []) {
    if (row.localMeta?.archived) continue
    const date = completionDate(row)
    if (date) grouped.set(date, [...(grouped.get(date) || []), row])
  }
  return [...grouped].filter(([, rows]) => rows.length > 1)
}
export function restorePreservedHabit(owner, recordKey, { completionChoices = {}, habitOverrides = {} } = {}) {
  validateOwner(owner)
  return withLocalPreservation(owner, 'before-habit-recovery-copy', async (tx) => {
    const conflicts = tx.objectStore('preservationConflicts'), record = await conflicts.get(recordKey)
    if (!record || record.user_id !== owner || record.kind !== 'backup-habit' || !record.habit || record.habit.user_id !== owner) throw new Error('No recoverable habit was found for this account.')
    if (record.state !== 'needs-review') throw new Error('This saved habit has already been restored. Its existing copy was kept.')
    if (!Array.isArray(record.completions)) throw new Error('Review this checkpoint again to attach the saved habit history before restoring.')
    if (Object.keys(habitOverrides).some((key) => !['name','frequency','weekdays','trackingType','targetQuantity','unit'].includes(key))) throw new Error('Unsupported recovery correction.')
    for (const [date, rows] of habitRecoveryDuplicates(record)) {
      if (!rows.some((row) => sameHabitId(row.id, completionChoices[date]))) throw new Error(`Choose which saved completion to use for ${date}. Other versions will be copied as inactive history.`)
    }
    const dates = record.completions.map(completionDate).filter(Boolean).sort()
    const id = newRevision(), now = new Date().toISOString()
    const source = validateHabit({ ...record.habit, ...habitOverrides, startDate: habitStartDate(record.habit, dates[0] || localDate()) })
    const restored = validateHabit({ ...source, id, user_id: owner, reminder: null,
      name: `${source.name} (recovered)`.slice(0, 120), created_at: now, updated_at: now,
      revision: newRevision(),
      localMeta: { restoredFrom: record.habit.id, backupId: record.backupId, archived: false } })
    await tx.objectStore('habits').add(restored)
    await queueHabitOperation(tx, owner, 'habit', restored)
    const completionIds = {}
    let activeHistory = 0
    for (const row of record.completions) {
      if (row.user_id !== owner || !sameHabitId(row.habit_id, record.habit.id)) throw new Error('Saved completion ownership or habit identity does not match.')
      const date = completionDate(row), completionId = newRevision()
      if (!date && !row.localMeta?.archived) throw new Error('Saved history contains an invalid date. Export this checkpoint for review; no habit was restored.')
      const inactive = row.localMeta?.archived || (completionChoices[date] != null && !sameHabitId(completionChoices[date], row.id))
      const copy = { ...row, id: completionId, user_id: owner, habit_id: id,
        localMeta: { ...row.localMeta, archived: Boolean(inactive), restoredFrom: row.id, backupId: record.backupId } }
      if (inactive) await tx.objectStore('habitCompletions').add({ ...copy, revision: newRevision() })
      else { await putHabitCompletion(tx, owner, restored, { ...copy, date }, { recovery: true }); activeHistory++ }
      completionIds[String(row.id)] = completionId
    }
    await conflicts.put({ ...record, state: 'restored-as-copy', restored_id: id, restored_completion_ids: completionIds })
    const resolvedRecordKeys = [recordKey]
    for (const child of await conflicts.index('user_id').getAll(owner)) {
      if (child.kind === 'backup-habit-completion' && child.backupId === record.backupId && sameHabitId(child.completion?.habit_id, record.habit.id)) {
        await conflicts.put({ ...child, state: 'restored-with-habit', restored_id: id })
        resolvedRecordKeys.push(child.key)
      }
    }
    return { habitId: id, completionIds, activeHistory, totalHistory: record.completions.length, resolvedRecordKeys }
  })
}
