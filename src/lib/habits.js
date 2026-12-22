import { habitReminder,habitReminderTimes } from './habitReminders.js'
export { habitReminder } from './habitReminders.js'
import { localDate, validDate } from './tasks.js'

export function validateOwner(owner) {
  if (typeof owner !== 'string' || !owner.trim() || owner === '__database_upgrade__') throw new Error('A valid user ID is required.')
}
export function validateId(id, label = 'Habit') {
  if (!(typeof id === 'string' && id.trim() && id.length <= 300) && !(typeof id === 'number' && Number.isSafeInteger(id))) throw new Error(`${label} ID is invalid.`)
}
export const sameHabitId = (a, b) => a != null && b != null && String(a) === String(b)
export function requireDate(date) {
  if (typeof date !== 'string' || !date || !validDate(date)) throw new Error('Use a valid YYYY-MM-DD habit date.')
  return date
}
export function shiftHabitDate(date, days) {
  requireDate(date)
  const next = new Date(`${date}T12:00:00`); next.setDate(next.getDate() + days)
  return localDate(next)
}
export function completionDate(row) {
  if (typeof row?.date === 'string' && validDate(row.date) && row.date) return row.date
  if (row?.date) return null // Invalid explicit dates must not be silently repaired.
  const instant = row?.completed_at && new Date(row.completed_at)
  return instant && Number.isFinite(instant.getTime()) ? localDate(instant) : null
}
export function habitStartDate(habit, fallback = localDate()) {
  if (habit.startDate && validDate(habit.startDate)) return habit.startDate
  const created = habit.created_at && new Date(habit.created_at)
  return created && Number.isFinite(created.getTime()) ? localDate(created) : fallback
}
export function habitQuantity(value, label = 'Quantity', positive = false) {
  if (typeof value === 'string' && !/^(?:\d+\.?\d*|\.\d+)$/.test(value.trim())) throw new Error(`${label} must be a finite number.`)
  if (!['number', 'string'].includes(typeof value)) throw new Error(`${label} must be a finite number.`)
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0 || (positive && number === 0) || number > 1000000000) throw new Error(`${label} must be ${positive ? 'greater than zero' : 'zero or greater'} and at most one billion.`)
  const rounded = Math.round(number * 1000000) / 1000000
  if (positive && rounded === 0) throw new Error(`${label} must be at least 0.000001.`)
  return rounded
}
export function habitRule(input) {
  const frequency = input.frequency ?? 'daily', trackingType = input.trackingType ?? 'completion'
  if (!['daily', 'weekly'].includes(frequency)) throw new Error('Choose daily or weekly habit frequency.')
  if (!['completion', 'quantity'].includes(trackingType)) throw new Error('Choose completion or quantity tracking.')
  if (!Array.isArray(input.weekdays ?? []) || (input.weekdays || []).some((day) => !Number.isInteger(day) || day < 0 || day > 6)) throw new Error('Habit weekdays must be numbers from 0 (Sunday) to 6 (Saturday).')
  const weekdays = frequency === 'daily' ? [] : [...new Set(input.weekdays)].sort()
  if (frequency === 'weekly' && !weekdays.length) throw new Error('Select at least one weekday for a weekly habit.')
  const requestedTarget = input.targetQuantity === undefined ? 1 : habitQuantity(input.targetQuantity, 'Target quantity', true)
  if (typeof (input.unit ?? '') !== 'string' || (input.unit || '').trim().length > 40) throw new Error('Habit unit must be 40 characters or fewer.')
  return { frequency, weekdays, trackingType, targetQuantity: trackingType === 'completion' ? 1 : requestedTarget, unit: (input.unit || '').trim() }
}
export function validateHabit(input, today = localDate()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Valid habit data is required.')
  validateOwner(input.user_id); validateId(input.id)
  if (input.startDate !== undefined) requireDate(input.startDate)
  if (input.created_at !== undefined && (typeof input.created_at !== 'string' || !Number.isFinite(Date.parse(input.created_at)))) throw new Error('Habit creation timestamp is invalid.')
  if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 120) throw new Error('Habit name must contain 1–120 characters.')
  if (input.reminder != null) habitReminder(input.reminder)
  const startDate = requireDate(habitStartDate(input, today))
  const rule = habitRule(input)
  if(input.reminder!=null)habitReminderTimes(input.reminder,rule.targetQuantity)
  const scheduleHistory = input.scheduleHistory || [{ effectiveFrom: startDate, ...rule }]
  if (!Array.isArray(scheduleHistory) || !scheduleHistory.length) throw new Error('Saved habit schedule history is invalid.')
  let previous = ''
  const history = scheduleHistory.map((entry) => {
    requireDate(entry.effectiveFrom)
    if (entry.effectiveFrom < startDate || entry.effectiveFrom <= previous) throw new Error('Habit schedule history must contain unique, ordered dates.')
    previous = entry.effectiveFrom
    return { effectiveFrom: entry.effectiveFrom, ...habitRule(entry) }
  })
  if (history[0].effectiveFrom !== startDate) throw new Error('Habit schedule history must begin on its start date.')
  return { ...input, name: input.name.trim(), startDate, ...rule, scheduleHistory: history }
}
export function habitRuleOn(habit, date) {
  const history = habit.scheduleHistory
  const selected = Array.isArray(history) ? history.filter((entry) => entry.effectiveFrom <= date).at(-1) : null
  return habitRule(selected || habit)
}
export function isHabitScheduled(habit, date) {
  if (!date || !validDate(date) || date < habitStartDate(habit, date)) return false
  const rule = habitRuleOn(habit, date)
  return rule.frequency === 'daily' || rule.weekdays.includes(new Date(`${date}T12:00:00`).getDay())
}
export function completionStatus(habit, row, date = localDate()) {
  const rule = habitRuleOn(habit, date)
  // The target/type captured when this occurrence began remains its contract.
  const trackingType = row?.trackingType || rule.trackingType
  if (!['completion', 'quantity'].includes(trackingType)) throw new Error('Saved habit tracking type needs review.')
  const target = trackingType === 'quantity' ? habitQuantity(row?.target ?? rule.targetQuantity, 'Saved target', true) : 1
  const quantity = trackingType === 'completion' ? (row?.completed ? 1 : 0) : row ? habitQuantity(row.quantity ?? (row.completed ? target : 0)) : 0
  const completed = trackingType === 'quantity' ? quantity >= target : Boolean(row?.completed)
  return { completed, quantity, target, trackingType, unit: row?.unit ?? rule.unit,
    progress: completed ? 100 : Math.max(0, Math.min(99, Math.round(quantity / target * 100))), completion: row || null }
}
export function habitDayStatus(habit, rows, date = localDate()) {
  const matches = rows.filter((row) => !row.localMeta?.archived && completionDate(row) === date)
  if (matches.length > 1) return { ...completionStatus(habit, null, date), scheduled: isHabitScheduled(habit, date), needsReview: true, issue: 'Multiple saved records exist for this habit and date.', completion: null }
  try { return { ...completionStatus(habit, matches[0], date), scheduled: isHabitScheduled(habit, date), needsReview: false } }
  catch (error) { return { completed: false, quantity: 0, target: 1, progress: 0, completion: matches[0] || null, scheduled: isHabitScheduled(habit, date), needsReview: true, issue: error.message } }
}
export function habitStreaks(habit, rows, today = localDate()) {
  requireDate(today)
  const validDates = rows.map(completionDate).filter(Boolean)
  const start = habitStartDate(habit, validDates.sort()[0] || today)
  const byDate = new Map()
  for (const row of rows.filter((item) => !item.localMeta?.archived)) {
    const date = completionDate(row); if (!date) continue
    byDate.set(date, [...(byDate.get(date) || []), row])
  }
  let run = 0, bestStreak = 0
  for (let date = start; date <= today; date = shiftHabitDate(date, 1)) {
    if (!isHabitScheduled(habit, date)) continue
    const status = habitDayStatus(habit, byDate.get(date) || [], date)
    if (status.completed && !status.needsReview) { run++; bestStreak = Math.max(bestStreak, run) }
    else if (date !== today || status.needsReview) run = 0
  }
  return { currentStreak: run, bestStreak }
}
export function habitWeekStats(habits, completions, today = localDate()) {
  requireDate(today)
  const day = new Date(`${today}T12:00:00`).getDay()
  const from = shiftHabitDate(today, -((day + 6) % 7)), to = shiftHabitDate(from, 6)
  let scheduled = 0, completed = 0
  for (const habit of habits) for (let date = from; date <= today; date = shiftHabitDate(date, 1)) {
    if (isHabitScheduled(habit, date)) { scheduled++; const status = habitDayStatus(habit, completions[habit.id] || [], date); if (status.completed && !status.needsReview) completed++ }
  }
  return { from, to, through: today, scheduled, completed, remaining: scheduled - completed,
    completionRate: scheduled ? Math.round(completed / scheduled * 100) : 0 }
}
