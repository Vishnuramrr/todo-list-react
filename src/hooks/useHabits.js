import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { localDate } from '../lib/tasks.js'
import { completionDate, habitDayStatus, habitStreaks, habitWeekStats, validateHabit } from '../lib/habits.js'
import { getHabitSnapshot, getLocalHabit, saveLocalHabit, deleteLocalHabit, recordHabitProgress, undoHabitDay } from '../lib/habitPersistence.js'

export function useHabits(userId) {
  const [state, setState] = useState({ owner: null, habits: [], completions: {}, pending: 0, loading: false, error: null })
  const [busy, setBusy] = useState({ owner: null, count: 0 })
  const [today, setToday] = useState(localDate)
  const active = useRef(userId); active.current = userId
  const mounted = useRef(true), requests = useRef(0), jobs = useRef(Promise.resolve()), channel = useRef(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; requests.current++ } }, [])
  const reloadHabits = useCallback(async () => {
    const generation = ++requests.current
    if (!userId) { if (mounted.current) setState({ owner: null, habits: [], completions: {}, pending: 0, loading: false, error: null }); return }
    const current = () => mounted.current && active.current === userId && generation === requests.current
    if (current()) setState((old) => ({ ...(old.owner === userId ? old : { habits: [], completions: {}, pending: 0 }), owner: userId, loading: true, error: null }))
    try {
      const snapshot = await getHabitSnapshot(userId)
      if (current()) setState({ owner: userId, ...snapshot, loading: false, error: null })
    } catch (error) {
      if (current()) setState((old) => ({ ...old, loading: false, error: error.message || 'Unable to load habits.' }))
      throw error
    }
  }, [userId])
  useEffect(() => {
    void reloadHabits().catch(() => {})
    return () => { requests.current++ }
  }, [reloadHabits])
  useEffect(() => {
    const refreshDay = () => setToday(localDate())
    let timer
    const schedule = () => {
      const now = new Date(), midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = setTimeout(() => { refreshDay(); schedule() }, midnight.getTime() - now.getTime() + 100)
    }
    schedule()
    window.addEventListener('focus', refreshDay); document.addEventListener('visibilitychange', refreshDay)
    return () => { clearTimeout(timer); window.removeEventListener('focus', refreshDay); document.removeEventListener('visibilitychange', refreshDay) }
  }, [])
  useEffect(() => {
    const connection = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('myspace-habits') : null
    channel.current = connection
    const listener = (event) => { if (event.data?.owner === userId) void reloadHabits().catch(() => {}) }
    connection?.addEventListener('message', listener)
    return () => { connection?.close(); channel.current = null }
  }, [userId, reloadHabits])
  const mutate = useCallback((action) => {
    const owner = userId
    if (!owner || active.current !== owner) return Promise.reject(new Error('Please sign in to the same account before changing habits.'))
    setBusy((old) => ({ owner, count: (old.owner === owner ? old.count : 0) + 1 }))
    const work = async () => {
      if (!mounted.current || active.current !== owner) throw new Error('Your account changed. The queued habit action was cancelled.')
      try {
        const result = await action(owner)
        if (active.current === owner && mounted.current) {
          channel.current?.postMessage({ owner })
          await reloadHabits().catch(() => {}) // A failed read must not report a committed write as failed.
        }
        return result
      } catch (error) {
        if (mounted.current && active.current === owner) setState((old) => ({ ...old, error: error.message }))
        throw error
      }
    }
    const operation = jobs.current.then(work, work)
    jobs.current = operation.catch(() => {})
    return operation.finally(() => { if (mounted.current) setBusy((old) => old.owner === owner ? { owner, count: Math.max(0, old.count - 1) } : old) })
  }, [userId, reloadHabits])
  const visible = state.owner === userId
  const habits = visible ? state.habits : [], completions = visible ? state.completions : {}
  const analysis = useMemo(() => {
    const valid = [], issues = {}
    for (const habit of habits) {
      try {
        valid.push(validateHabit(habit, today))
        const dates = new Set()
        for (const row of completions[habit.id] || []) {
          const date = completionDate(row)
          if (!date || dates.has(date)) issues[habit.id] = 'Saved history contains invalid or duplicate habit dates. Review recovery records before editing it.'
          if (date) { dates.add(date); const status = habitDayStatus(habit, [row], date); if (status.needsReview) issues[habit.id] = status.issue }
        }
      } catch (error) { issues[habit.id] = error.message }
    }
    return { valid, issues }
  }, [habits, completions, today])
  const find = (id) => habits.find((habit) => String(habit.id) === String(id))
  return {
    habits, completions, today, loading: Boolean(userId && (!visible || state.loading)), saving: busy.owner === userId && busy.count > 0,
    error: visible ? state.error : null, habitIssues: analysis.issues, pendingSyncCount: visible ? state.pending : 0,
    cloudSyncEnabled: false, storageScope: 'device', reloadHabits,
    addHabit: (input) => mutate((owner) => saveLocalHabit({ ...input, id: input.id || crypto.randomUUID(), user_id: owner })),
    updateHabit: (id, changes, { expectedRevision } = {}) => mutate(async (owner) => {
      const current = await getLocalHabit(owner, id)
      if (!current || active.current !== owner) throw new Error('Habit is unavailable for this account.')
      if (expectedRevision !== undefined && expectedRevision !== current.revision) throw new Error('This habit changed while you were editing. Close and reopen the editor to review the latest version.')
      return saveLocalHabit({ ...current, ...changes, id: current.id, user_id: owner }, { expectedRevision: current.revision })
    }),
    removeHabit: (id) => mutate((owner) => deleteLocalHabit(owner, id)),
    completeHabit: (id) => mutate((owner) => recordHabitProgress(owner, id, { complete: true, date: localDate() })),
    updateHabitProgress: (id, quantity) => mutate((owner) => recordHabitProgress(owner, id, { quantity, date: localDate() })),
    adjustHabitProgress: (id, delta) => mutate((owner) => recordHabitProgress(owner, id, { delta, date: localDate() })),
    undoCompletion: (id) => mutate((owner) => undoHabitDay(owner, id, localDate())),
    getHabitStatus: (id, date = today) => {
      const habit = find(id); if (!habit) return null
      try { return habitDayStatus(habit, completions[habit.id] || [], date) }
      catch (error) { return { needsReview: true, issue: error.message, completed: false, quantity: 0, target: 1, progress: 0, completion: null, scheduled: false } }
    },
    getHabitStreak: (id) => {
      const habit = analysis.valid.find((habit) => String(habit.id) === String(id))
      return habit ? habitStreaks(habit, completions[habit.id] || [], today) : { currentStreak: 0, bestStreak: 0 }
    },
    weeklyStats: useMemo(() => habitWeekStats(analysis.valid, completions, today), [analysis.valid, completions, today]),
  }
}
export default useHabits
