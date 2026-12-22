import { useLanguage } from '../ui/LanguageProvider'
import { useEffect, useState } from 'react'
import { Dialog } from '../ui/Dialog'
import { localDate } from '../../lib/tasks'
import { editableHabitReminder,habitReminderTimes } from '../../lib/habitReminders'
import HabitReminderFields from './HabitReminderFields'

export const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function HabitEditor({ habit, onSave, onClose }) {
  const {t}=useLanguage()

  const [original] = useState(() => ({ name: habit?.name || '', frequency: habit?.frequency || 'daily', weekdays: habit?.weekdays || [], trackingType: habit?.trackingType || 'completion', targetQuantity: habit?.targetQuantity ?? 1, unit: habit?.unit || '', startDate: habit?.startDate || localDate(), reminder: editableHabitReminder(habit?.reminder,habit?.trackingType==='quantity'?habit.targetQuantity:1) }))
  const [draft, setDraft] = useState(original)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [discard, setDiscard] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(original)
  let reminderValid=true
  try{habitReminderTimes(draft.reminder,draft.trackingType==='completion'?1:draft.targetQuantity)}catch{reminderValid=false}
  useEffect(() => {
    if (!dirty && !busy) return
    const protect = event => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', protect)
    return () => window.removeEventListener('beforeunload', protect)
  }, [dirty, busy])
  const close = () => { if (!busy) { if (dirty) setDiscard(true); else onClose() } }
  const change = (key, value) => { setDiscard(false); setDraft((old) => ({ ...old, [key]: value })) }
  return <Dialog title={habit?t("Edit habit"):t("Create a habit")} onClose={close}>
    <form onSubmit={async (event) => {
      event.preventDefault(); setError(''); setBusy(true)
      try { habitReminderTimes(draft.reminder,draft.trackingType==='completion'?1:draft.targetQuantity); await onSave({ ...draft, ...(draft.trackingType === 'completion' ? { targetQuantity: 1 } : {}) }); onClose() } catch (failure) { setError(failure.message) } finally { setBusy(false) }
    }}>
      <fieldset className="ms-editor-body ms-habit-fields" disabled={busy}>
        <label className="ms-field">{t("Habit name")}<input data-dialog-initial-focus required maxLength={120} value={draft.name} onChange={(event) => change('name', event.target.value)} placeholder={t("e.g. Read a little every day")} /></label>
        <div className="ms-form-grid">
          <label className="ms-field">{t("Frequency")}<select value={draft.frequency} onChange={(event) => change('frequency', event.target.value)}><option value="daily">{t("Daily")}</option><option value="weekly">{t("Selected weekdays")}</option></select></label>
          <label className="ms-field">{t("Start date")}<input type="date" required disabled={Boolean(habit)} value={draft.startDate} onChange={(event) => change('startDate', event.target.value)} /></label>
        </div>
        {draft.frequency === 'weekly' && <fieldset className="ms-habit-weekdays"><legend>{t("Repeat on")}</legend>{weekdays.map((day, index) => <label key={day}><input type="checkbox" checked={draft.weekdays.includes(index)} onChange={() => change('weekdays', draft.weekdays.includes(index) ? draft.weekdays.filter((value) => value !== index) : [...draft.weekdays, index])} />{t(day)}</label>)}</fieldset>}
        <label className="ms-field">{t("Tracking")}<select value={draft.trackingType} onChange={(event) => change('trackingType', event.target.value)}><option value="completion">{t("Complete once per day")}</option><option value="quantity">{t("Track a quantity")}</option></select></label>
        {draft.trackingType === 'quantity' && <div className="ms-form-grid"><label className="ms-field">{t("Daily target")}<input type="number" required min="0.000001" max="1000000000" step="any" value={draft.targetQuantity} onChange={(event) => change('targetQuantity', event.target.value)} /></label><label className="ms-field">{t("Unit")}<input maxLength={40} placeholder={t("pages, glasses, minutes\u2026")} value={draft.unit} onChange={(event) => change('unit', event.target.value)} /></label></div>}
        <label className="ms-reminder-toggle"><input type="checkbox" checked={Boolean(draft.reminder)} onChange={event=>change('reminder',event.target.checked?{mode:'interval',startTime:'09:00',endTime:'18:00',intervalMinutes:60,browser:false,enabledAt:new Date().toISOString()}:null)}/>{t('Remind me')}</label>
        {draft.reminder&&<HabitReminderFields reminder={draft.reminder} target={draft.trackingType==='completion'?1:draft.targetQuantity} onChange={value=>change('reminder',value)} {...{busy,setBusy,setError}}/>}
        {error && <p role="alert">{t(error)}</p>}
        {discard && <div className="ms-notice" role="alert"><p>{t("Discard your unsaved habit changes? Saved habits and progress stay unchanged.")}</p><div className="ms-inline-actions"><button type="button" className="ms-button" onClick={() => setDiscard(false)}>{t("Keep editing habit")}</button><button type="button" className="ms-button ms-danger" onClick={onClose}>{t("Discard habit changes")}</button></div></div>}
      </fieldset>
      <footer className="ms-dialog-footer"><button type="button" className="ms-button" disabled={busy} onClick={close}>{t("Cancel")}</button><button type="submit" className="ms-button ms-primary" disabled={busy||!reminderValid}>{busy?t("Saving\u2026"):habit?t("Save habit"):t("Create habit")}</button></footer>
    </form>
  </Dialog>
}
