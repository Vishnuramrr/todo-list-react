import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { getLocalTasks, getLocalTask, getSyncQueue, commitTaskChanges, reconcileTasks,
  getRecentActivity, resolveTaskConflict, createLocalBackup, getPreservedRecords,
  listLocalBackups, exportLocalBackup, stageBackupRecovery, restorePreservedTask } from '../lib/db'
import { syncTasks, SyncConflictError, fetchCloudTasks } from '../lib/sync'
import { validateTask, taskDetails, nextOccurrence } from '../lib/tasks'
import { restorePreservedHabit } from '../lib/habitRecovery'

export function useTasks(userId) {
  const [state, setState] = useState({ owner: null, tasks: [], activity: [], pending: 0, preserved: [] })
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const [syncError, setSyncError] = useState('')
  const [conflict, setConflict] = useState(null)
  const [detailsEnabled, setDetailsEnabled] = useState(null)
  const [online, setOnline] = useState(navigator.onLine)
  const activeUser = useRef(userId)
  activeUser.current = userId
  const running = useRef(null)
  const requested = useRef(false)
  const mutations = useRef(Promise.resolve())
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  const refreshLocal = useCallback(async () => {
    if (!userId) return
    const [tasks, queue, activity, preserved] = await Promise.all([getLocalTasks(userId), getSyncQueue(userId), getRecentActivity(userId), getPreservedRecords(userId)])
    if (mounted.current && activeUser.current === userId) setState({ owner: userId, tasks, pending: queue.length, activity, preserved })
  }, [userId])

  const sync = useCallback(async () => {
    if (!userId || !navigator.onLine) return
    requested.current = true
    if (running.current) return running.current
    const isCurrent = () => mounted.current && activeUser.current === userId
    const run = async () => {
      if (!isCurrent() || !navigator.onLine) return
      setSyncing(true)
      setSyncError('')
      setConflict(null)
      try {
        do {
          requested.current = false
          // Inspect optional fields with a read-only request. The existing task API
          // continues working until the reviewed migration has been applied.
          const capability = await supabase.from('tasks').select('details,updated_at').limit(0)
          const supportsDetails = !capability.error
          if (capability.error && !['42703', 'PGRST204'].includes(capability.error.code)) throw capability.error
          if (!isCurrent() || !navigator.onLine) return
          setDetailsEnabled(supportsDetails)
          const cloud = await fetchCloudTasks(supabase, userId, isCurrent)
          if (!isCurrent() || !cloud) return
          await reconcileTasks(userId, cloud)
          await refreshLocal()
          // A connectivity change must stop the worker from draining tasks
          // added offline while an earlier request was still in flight.
          await syncTasks(supabase, userId, () => isCurrent() && navigator.onLine, supportsDetails)
          if (!isCurrent()) return
          await refreshLocal()
        } while (requested.current && isCurrent() && navigator.onLine)
      } catch (failure) {
        if (isCurrent()) {
          if (failure instanceof SyncConflictError) setConflict(failure)
          setSyncError(failure instanceof SyncConflictError ? failure.message : `Cloud sync failed. Local changes are saved. ${failure.message}`)
        }
      } finally {
        try { await refreshLocal() } catch (failure) { if (isCurrent()) setError(failure.message) }
        if (isCurrent()) setSyncing(false)
      }
    }
    running.current = navigator.locks ? navigator.locks.request('todo-cloud-sync', run) : run()
    try { await running.current } finally {
      running.current = null
      if (requested.current && activeUser.current && navigator.onLine && mounted.current) window.dispatchEvent(new Event('todo-sync-request'))
    }
  }, [userId, refreshLocal])

  useEffect(() => {
    let active = true
    setError(''); setSyncError(''); setConflict(null); setDetailsEnabled(null); setSyncing(false)
    if (!userId) return
    setLoading(true)
    createLocalBackup(userId, 'session-start').then(refreshLocal).then(() => { if (active) { setLoading(false); void sync() } })
      .catch(async (failure) => {
        if (!active) return
        // A failed checkpoint blocks writes, but existing tasks remain readable.
        try { await refreshLocal() } catch { /* retain the preservation error */ }
        if (active) { setError(`Local preservation failed. Changes are blocked until storage is available. ${failure.message}`); setLoading(false) }
      })
    return () => { active = false }
  }, [userId, refreshLocal, sync])

  useEffect(() => {
    const onOnline = () => { setOnline(true); void sync() }
    const onOffline = () => setOnline(false)
    const retry = () => { if (navigator.onLine && userId && !document.hidden) void sync() }
    const interval = setInterval(retry, 30000)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('todo-sync-request', retry)
    document.addEventListener('visibilitychange', retry)
    return () => {
      clearInterval(interval)
      window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline)
      window.removeEventListener('todo-sync-request', retry); document.removeEventListener('visibilitychange', retry)
    }
  }, [userId, sync])

  function mutate(buildChanges) {
    const owner = userId
    const job = async () => {
      if (!owner || activeUser.current !== owner) return false
      setError('')
      try {
        const changes = await buildChanges(owner)
        if (!changes.length || activeUser.current !== owner) return false
        await commitTaskChanges(owner, changes)
        await refreshLocal()
        void sync()
        return true
      } catch (failure) {
        if (activeUser.current === owner) setError(failure.message)
        return false
      }
    }
    mutations.current = mutations.current.then(job, job)
    return mutations.current
  }

  function changesForCompletion(task, completed) {
    const details = taskDetails(task)
    const updated = { ...task, completed, details: { ...details,
      status: completed ? 'completed' : 'pending', completedAt: completed ? new Date().toISOString() : null } }
    const next = completed ? nextOccurrence(updated) : null
    if (next) updated.localMeta = { ...task.localMeta, nextOccurrenceCreated: true }
    return [{ taskId: task.id, task: updated }, ...(next ? [{ taskId: next.id, task: next }] : [])]
  }

  function saveTask(values, id) {
    return mutate(async (owner) => {
      const existing = id ? await getLocalTask(owner, id) : null
      if (id && !existing) throw new Error('This task was deleted. Close the editor and refresh your tasks.')
      const task = validateTask({ ...existing, ...values, id: existing?.id || `local-${crypto.randomUUID()}`,
        user_id: owner, created_at: existing?.created_at || new Date().toISOString() })
      if (task.completed && !existing?.completed) return changesForCompletion(task, true)
      return [{ taskId: task.id, task }]
    })
  }
  const toggleTask = (id) => mutate(async (owner) => {
    const task = await getLocalTask(owner, id)
    return task ? changesForCompletion(task, !task.completed) : []
  })
  const setStatus = (id, status) => mutate(async (owner) => {
    const task = await getLocalTask(owner, id)
    if (!task) return []
    if (status === 'completed' || task.completed) {
      const changes = changesForCompletion(task, status === 'completed')
      changes[0].task.details.status = status
      return changes
    }
    return [{ taskId: task.id, task: { ...task, details: { ...taskDetails(task), status } } }]
  })
  const duplicateTask = (id) => mutate(async (owner) => {
    const task = await getLocalTask(owner, id)
    if (!task) return []
    const duplicate = { ...task, id: `local-${crypto.randomUUID()}`, title: `${task.title} (copy)`.slice(0, 300), completed: false,
      created_at: new Date().toISOString(), localMeta: { recurrence: task.localMeta?.recurrence || 'none', nextOccurrenceCreated: false },
      details: { ...taskDetails(task), status: 'pending', completedAt: null,
        subtasks: taskDetails(task).subtasks.map((item) => ({ ...item, id: crypto.randomUUID(), completed: false })) } }
    delete duplicate.updated_at
    return [{ taskId: duplicate.id, task: duplicate }]
  })
  const deleteTask = (id) => mutate(async (owner) => {
    const task = await getLocalTask(owner, id)
    return task ? [{ taskId: task.id }] : []
  })
  const clearCompleted = () => mutate(async (owner) => (await getLocalTasks(owner)).filter((task) => task.completed).map((task) => ({ taskId: task.id })))
  async function resolveConflict(keepLocal) {
    if (!conflict) return
    try {
      await resolveTaskConflict(userId, conflict.operation, conflict.cloudTask, keepLocal)
      setConflict(null); setSyncError('')
      await refreshLocal(); void sync()
    } catch (failure) { setError(failure.message) }
  }
  async function stageRecovery(backupId) {
    const review = await stageBackupRecovery(userId, backupId)
    await refreshLocal()
    return review
  }
  async function restoreRecord(recordKey) {
    const restoredId = await restorePreservedTask(userId, recordKey)
    await refreshLocal()
    void sync()
    return restoredId
  }
  async function restoreHabitRecord(recordKey, options) {
    const result = await restorePreservedHabit(userId, recordKey, options)
    await refreshLocal()
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('myspace-habits'); channel.postMessage({ owner: userId }); channel.close()
    }
    return result
  }
  const listBackups = useCallback(() => listLocalBackups(userId), [userId])
  return { tasks: state.owner === userId ? state.tasks : [], activity: state.owner === userId ? state.activity : [],
    preservedRecords: state.owner === userId ? state.preserved : [],
    pendingSyncCount: state.owner === userId ? state.pending : 0, loading, online, syncing, error, syncError, conflict,
    detailsEnabled, sync, saveTask, toggleTask, setStatus, duplicateTask, deleteTask, clearCompleted, resolveConflict,
    listBackups, exportBackup: (backupId) => exportLocalBackup(userId, backupId),
    stageRecovery, restoreRecord, restoreHabitRecord }
}
