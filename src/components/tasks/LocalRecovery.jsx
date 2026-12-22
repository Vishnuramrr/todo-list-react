import { useLanguage } from '../ui/LanguageProvider'
import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../ui/Dialog'
import { taskDetails } from '../../lib/tasks'
import { completionDate } from '../../lib/habits'
import { habitRecoveryDuplicates } from '../../lib/habitRecovery'

const recordTitle = (record) => record.task?.title || record.habit?.name || (record.completion ? `Habit history · ${completionDate(record.completion) || 'invalid saved date'}` : record.kind === 'backup-habit-operation' ? `Saved habit ${record.operation?.action || 'operation'}` : 'Saved pending deletion')
function SavedHabitDetails({ record, choices, onChoice, busy }) {
  const habit = record.habit
  if (!habit) return <details><summary>{record.completion ? 'Inspect saved habit history' : 'Inspect saved habit operation'}</summary>
    <p>{record.completion ? 'Restore this history with its parent habit from the same checkpoint. Existing habits will not be overwritten.' : 'Saved operations are inspection-only and will not be replayed automatically.'}</p>
    <pre className="ms-recovery-json">{JSON.stringify(record.completion || record.operation, (_key, value) => typeof value === 'number' && !Number.isFinite(value) ? String(value) : value, 2)}</pre>
  </details>
  return <details className="ms-recovery-details"><summary>Inspect saved habit and history</summary>
    <dl><dt>Schedule</dt><dd>{habit.frequency}{habit.frequency === 'weekly' ? ` · weekdays ${(habit.weekdays || []).join(', ')} (Sun=0)` : ''}</dd>
      <dt>Tracking</dt><dd>{habit.trackingType || 'completion'}</dd><dt>Target</dt><dd>{habit.targetQuantity || 1} {habit.unit || ''}</dd>
      <dt>Saved history</dt><dd>{record.completions?.length ?? 'Review this checkpoint again to load history'}</dd></dl>
    {record.completions?.length > 0 && <ul>{record.completions.map((row) => <li key={row.id}>{completionDate(row) || 'Invalid saved date'} · {row.quantity ?? (row.completed ? 1 : 0)} / {row.target ?? habit.targetQuantity ?? 1} · {row.localMeta?.archived ? 'inactive history' : row.completed ? 'completed' : 'in progress'}</li>)}</ul>}
    {habitRecoveryDuplicates(record).map(([date, rows]) => <label className="ms-field" key={date}>Completion for {date}<select disabled={busy} value={choices[date] || ''} onChange={(event) => onChoice(date, event.target.value)}>
      <option value="">Choose the active saved version</option>{rows.map((row) => <option value={row.id} key={row.id}>{row.quantity ?? (row.completed ? 1 : 0)} / {row.target ?? habit.targetQuantity ?? 1} · {row.completed ? 'complete' : 'in progress'} · {row.updated_at || row.id}</option>)}
    </select><span className="ms-hint">All versions are preserved; unselected versions are copied as inactive history.</span></label>)}
    <p className="ms-hint">Recovery creates a new local habit and new history IDs. Habit cloud sync is not enabled yet.</p>
  </details>
}

function SavedTaskDetails({ record }) {
  if (!record.task) return <details><summary>Inspect saved deletion</summary><p>Task ID: {String(record.operation?.task_id)}</p><p>This deletion cannot be restored or replayed here.</p></details>
  const task = record.task, details = taskDetails(task)
  const recurrence = record.localMeta?.recurrence || task.details?.recurrence || 'none'
  return <details className="ms-recovery-details"><summary>Inspect saved task</summary>
    <dl><dt>Status</dt><dd>{details.status.replaceAll('_', ' ')}</dd>
      <dt>Priority</dt><dd>{task.priority || 'Not set'}</dd>
      <dt>Start date</dt><dd>{details.startDate || 'Not set'}</dd>
      <dt>Deadline</dt><dd>{task.deadline || 'Not set'}</dd>
      <dt>Project</dt><dd>{details.project || 'Not set'}</dd>
      <dt>Category</dt><dd>{details.category || 'Not set'}</dd>
      <dt>Tags</dt><dd>{details.tags.join(', ') || 'None'}</dd>
      <dt>Repeat on this device</dt><dd>{recurrence}</dd></dl>
    <strong>Notes</strong><p className="ms-recovery-notes">{details.notes || 'No notes saved.'}</p>
    <strong>Checklist</strong>{details.subtasks.length ? <ul>{details.subtasks.map((item, index) => <li key={item.id || index}>{item.completed ? 'Completed: ' : 'Pending: '}{item.title}</li>)}</ul> : <p>No checklist items saved.</p>}
    {Object.keys(record.localMeta?.unsupportedDetails || {}).length > 0 && <details><summary>Other saved details</summary><pre>{JSON.stringify(record.localMeta.unsupportedDetails, null, 2)}</pre></details>}
  </details>
}

export default function LocalRecovery({ store, onClose }) {
  const {locale}=useLanguage()

  const [backups, setBackups] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [review, setReview] = useState(null)
  const [habitChoices, setHabitChoices] = useState({})
  const reviewHeading = useRef(null)
  const listBackups = store.listBackups
  useEffect(() => {
    let active = true
    listBackups().then((rows) => { if (active) setBackups(rows) })
      .catch((failure) => { if (active) setError(failure.message) })
    return () => { active = false }
  }, [listBackups])
  useEffect(() => {
    if (!review) return
    reviewHeading.current?.scrollIntoView({ block: 'start' })
    reviewHeading.current?.focus({ preventScroll: true })
  }, [review])
  const records = review ? review.records : store.preservedRecords
  async function run(action) {
    setBusy(true); setError(''); setMessage('')
    try { await action(); setBackups(await store.listBackups()) }
    catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <Dialog title="Local backups and recovery" onClose={() => { if (!busy) onClose() }}>
    <div className="ms-recovery-body">
      <p>Checkpoints preserve tasks, habits, completion history, pending changes, task aliases and cloud snapshots. Export a JSON copy for storage outside this browser. Clearing site data also removes these local backups.</p>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <h3 ref={reviewHeading} tabIndex={-1}>Records to review</h3>
      {review && <p>Checkpoint #{review.backupId}: {records.length} saved records. Matching current records are included. Restoring creates separate task or habit copies.</p>}
      {review && <button type="button" className="ms-button" disabled={busy} onClick={() => setReview(null)}>Show all records needing review</button>}
      {!records.length && <p>{review ? 'This checkpoint contains no saved tasks, habits or pending changes to review. Choose another checkpoint below.' : 'No saved records need review. Choose a checkpoint below to inspect its saved tasks and habits.'}</p>}
      {records.map((record) => <article className="ms-recovery-record" key={record.key} data-recovery-key={record.key}>
        <strong>{recordTitle(record)}</strong><p>{record.message}</p>
        {record.kind?.startsWith('backup-habit') ? <SavedHabitDetails record={record} choices={habitChoices[record.key] || {}} busy={busy} onChoice={(date, id) => setHabitChoices((current) => ({ ...current, [record.key]: { ...current[record.key], [date]: id } }))} /> : <SavedTaskDetails record={record} />}
        {record.state === 'restored-as-copy' && <p>{record.habit ? 'Already restored as a new local habit with its saved history.' : `Already restored as a new copy. Find “${record.task?.title} (recovered)” in My Tasks.`}</p>}
        {record.state === 'restored-with-habit' && <p>History copied with the recovered habit. Original saved history remains preserved.</p>}
        {record.habit && record.state === 'needs-review' && <button type="button" className="ms-button" disabled={busy || !Array.isArray(record.completions) || habitRecoveryDuplicates(record).some(([date, rows]) => !rows.some((row) => String(row.id) === habitChoices[record.key]?.[date]))} onClick={() => run(async () => {
          const result = await store.restoreHabitRecord(record.key, { completionChoices: habitChoices[record.key] || {} })
          setReview((current) => current ? { ...current, records: current.records.map((item) => result.resolvedRecordKeys.includes(item.key) ? { ...item, state: item.key === record.key ? 'restored-as-copy' : 'restored-with-habit', restored_id: result.habitId } : item) } : current)
          setMessage(`Recovered “${record.habit.name}” as a new local habit with ${result.activeHistory} active history records. Existing tasks and habits are unchanged.`)
        })}>Restore habit and history as a new copy</button>}
        {record.task && record.state === 'needs-review' && <button type="button" className="ms-button" disabled={busy} onClick={() => run(async () => {
          const restoredId = await store.restoreRecord(record.key)
          setReview((current) => current ? { ...current, records: current.records.map((item) => item.key === record.key ? { ...item, state: 'restored-as-copy', restored_id: restoredId } : item) } : current)
          setMessage(`Recovered “${record.task.title}” as a new task in My Tasks. Existing tasks were preserved.`)
        })}>Restore as a new copy</button>}
      </article>)}
      <h3>Checkpoints ({backups.length})</h3>
      <p>Review saved tasks also includes habits and their history. Staging records never replaces current data or replays old deletions.</p>
      {backups.map((backup) => <article className="ms-recovery-record" key={backup.backupId}>
        <strong>Checkpoint #{backup.backupId} · {new Date(backup.created_at).toLocaleString(locale)}</strong>
        <p>{backup.tasks} tasks · {backup.habits || 0} habit records · {backup.habitCompletions || 0} history records · {backup.operations} task changes · {backup.habitOperations || 0} habit changes · {backup.reason}</p>
        <div className="ms-inline-actions">
          <button type="button" className="ms-button" disabled={busy} onClick={() => run(async () => {
            const data = await store.exportBackup(backup.backupId)
            const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
            const anchor = document.createElement('a')
            anchor.href = url; anchor.download = `myspace-backup-${backup.backupId}.json`; anchor.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
          })}>Export JSON</button>
          <button type="button" className="ms-button" disabled={busy} onClick={() => run(async () => {
            const staged = await store.stageRecovery(backup.backupId)
            setReview(staged)
            setMessage(staged.records.length ? `${staged.records.length} saved records ready to inspect in Records to review. Current tasks are unchanged.` : 'This checkpoint has no saved tasks or pending changes to review. Current tasks are unchanged.')
          })}>Review saved tasks</button>
        </div>
      </article>)}
    </div>
  </Dialog>
}
