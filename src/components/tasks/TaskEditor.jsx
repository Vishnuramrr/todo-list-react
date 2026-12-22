import { useLanguage } from '../ui/LanguageProvider'
import { useEffect,useState } from 'react'
import { Dialog } from '../ui/Dialog'
import Icon from '../ui/Icon'
import { taskDetails, validateTask } from '../../lib/tasks'

export default function TaskEditor({ task, initialDate, onClose, onSave, cloudDetails, saveError }) {
  const {t}=useLanguage()
  const [initial] = useState(() => ({ title: task?.title || '', priority: task?.priority || 'Medium',
    deadline: task?.deadline || initialDate || '', completed: task?.completed || false,
    localMeta: { recurrence: task?.localMeta?.recurrence || task?.details?.recurrence || 'none',
      nextOccurrenceCreated: task?.localMeta?.nextOccurrenceCreated ?? task?.details?.nextOccurrenceCreated ?? false },
    details: { notes: '', category: '', project: '', startDate: '', ...taskDetails(task || {}) } }))
  const [draft,setDraft]=useState(initial)
  const [tags, setTags] = useState(() => draft.details.tags.join(', '))
  const [subtask, setSubtask] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [discard,setDiscard]=useState(false)
  const dirty=JSON.stringify(draft)!==JSON.stringify(initial)||tags!==initial.details.tags.join(', ')||subtask!==''
  useEffect(()=>{
    if(!dirty&&!busy)return
    const protect=event=>{event.preventDefault();event.returnValue=''}
    window.addEventListener('beforeunload',protect)
    return()=>window.removeEventListener('beforeunload',protect)
  },[dirty,busy])
  const close=()=>{if(!busy){if(dirty)setDiscard(true);else onClose()}}
  const change = (key, value) => setDraft((current) => ({ ...current, [key]: value }))
  const detail = (key, value) => setDraft((current) => ({ ...current,
    ...(key === 'status' ? { completed: value === 'completed' } : {}),
    details: { ...current.details, [key]: value } }))
  const addSubtask = () => {
    if (!subtask.trim()) return
    detail('subtasks', [...draft.details.subtasks, { id: crypto.randomUUID(), title: subtask.trim(), completed: false }])
    setSubtask('')
  }
  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      const subtasks = subtask.trim() ? [...draft.details.subtasks, { id: crypto.randomUUID(), title: subtask.trim(), completed: false }] : draft.details.subtasks
      const values = validateTask({ ...draft, details: { ...draft.details, tags: tags.split(','), subtasks } })
      setBusy(true)
      if (await onSave(values, task?.id)) onClose()
    } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }
  return <Dialog title={task?t("Edit task"):t("Create a task")} onClose={close} className="ms-task-editor">
    <form onSubmit={submit}>
      <fieldset className="ms-editor-body ms-task-fields" disabled={busy} onChange={()=>setDiscard(false)}>
        <label className="ms-field">{t("Task name")}<input aria-label={t("Task name")} data-dialog-initial-focus required maxLength={300} placeholder={t("What needs to be done?")} value={draft.title} onChange={(event) => change('title', event.target.value)} /></label>
        <div className="ms-form-grid">
          <label className="ms-field">{t("Priority")}<select value={draft.priority} onChange={(event) => change('priority', event.target.value)}>{['High', 'Medium', 'Low'].map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label>
          <label className="ms-field">{t("Status")}<select value={draft.details.status} onChange={(event) => detail('status', event.target.value)}><option value="pending">{t("To do")}</option><option value="in_progress">{t("In progress")}</option><option value="completed">{t("Completed")}</option></select></label>
          <label className="ms-field">{t("Start date")}<input type="date" value={draft.details.startDate} onChange={(event) => detail('startDate', event.target.value)} /></label>
          <label className="ms-field">{t("Deadline")}<input type="date" value={draft.deadline} onChange={(event) => change('deadline', event.target.value)} /></label>
          <label className="ms-field">{t("Category")}<input maxLength={60} placeholder={t("e.g. Personal")} value={draft.details.category} onChange={(event) => detail('category', event.target.value)} /></label>
          <label className="ms-field">{t("Project label")}<input maxLength={80} placeholder={t("e.g. Website launch")} value={draft.details.project} onChange={(event) => detail('project', event.target.value)} /></label>
          <label className="ms-field">{t("Tags")}<input maxLength={300} placeholder={t("work, planning")} value={tags} onChange={(event) => setTags(event.target.value)} /></label>
          <label className="ms-field">{t("Repeat")}<select value={draft.localMeta.recurrence} onChange={(event) => setDraft((current) => ({ ...current, localMeta: { ...current.localMeta, recurrence: event.target.value } }))}>{['none', 'daily', 'weekly', 'monthly'].map((value) => <option key={value} value={value}>{t(value === 'none' ? 'Does not repeat' : value[0].toUpperCase() + value.slice(1))}</option>)}</select></label>
        </div>
        <label className="ms-field">{t("Notes")}<textarea rows={3} maxLength={10000} placeholder={t("Add a little context…")} value={draft.details.notes} onChange={(event) => detail('notes', event.target.value)} /></label>
        <fieldset className="ms-checklist"><legend>{t("Checklist")} <span>{draft.details.subtasks.filter((item) => item.completed).length}/{draft.details.subtasks.length}</span></legend>
          {draft.details.subtasks.map((item) => <div className="ms-checklist-item" key={item.id}>
            <input type="checkbox" aria-label={t("Complete subtask {value0}",{value0:item.title})} checked={item.completed} onChange={() => detail('subtasks', draft.details.subtasks.map((entry) => entry.id === item.id ? { ...entry, completed: !entry.completed } : entry))} />
            <span>{item.title}</span><button type="button" className="ms-icon-button" aria-label={t("Remove {value0}",{value0:item.title})} onClick={() => detail('subtasks', draft.details.subtasks.filter((entry) => entry.id !== item.id))}><Icon name="close" size={15} /></button>
          </div>)}
          <div className="ms-checklist-add"><input aria-label={t("New subtask")} placeholder={t("Add a checklist item")} maxLength={300} value={subtask} onChange={(event) => setSubtask(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addSubtask() } }} /><button type="button" className="ms-button" onClick={addSubtask}>{t("Add item")}</button></div>
        </fieldset>
        {draft.localMeta.recurrence !== 'none' && <p className="ms-hint">{t("Repeat schedules are saved on this device. Completing this task creates its next occurrence here; reopening it won’t create another copy.")}</p>}
        {cloudDetails !== true && <p className="ms-hint">{t("Extra details are saved on this device until cloud support is enabled. Title, priority, deadline, and completion use the existing sync.")}</p>}
        {(error || saveError) && <p role="alert" className="auth-error">{error || saveError}</p>}
        {discard&&<div className="ms-task-discard" role="alert"><p>{t("Discard your unsaved task changes? The saved task stays unchanged.")}</p><div className="ms-inline-actions"><button type="button" className="ms-button" onClick={()=>setDiscard(false)}>{t("Keep editing task")}</button><button type="button" className="ms-button ms-danger" onClick={onClose}>{t("Discard task changes")}</button></div></div>}
      </fieldset>
      <footer className="ms-dialog-footer"><button className="ms-button" type="button" onClick={close} disabled={busy}>{t("Cancel")}</button><button className="ms-button ms-primary" disabled={busy} type="submit">{t(busy ? 'Saving…' : task ? 'Save changes' : 'Create task')}</button></footer>
    </form>
  </Dialog>
}
