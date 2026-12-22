import { useLanguage } from '../ui/LanguageProvider'
import { useEffect,useState } from 'react'
import { Dialog } from '../ui/Dialog'
import { browserPermission,requestBrowserReminders } from '../../lib/browserReminders'
import { validateCalendarEvent } from '../../lib/calendar'

export default function EventEditor({ event, date, onSave, onDelete, onClose }) {
  const {t}=useLanguage()

  const [original]=useState(()=>event ? {...event,reminderDelivery:event.reminderDelivery||{browser:false,previews:false}} : {id:crypto.randomUUID(),title:'',startDate:date,endDate:date,allDay:true,startTime:'09:00',endTime:'10:00',notes:'',reminder:'off',reminderDelivery:{browser:false,previews:false}})
  const [draft,setDraft]=useState(original),[busy,setBusy]=useState(false),[error,setError]=useState(''),[discard,setDiscard]=useState(null)
  const [copyMode,setCopyMode]=useState(false),[copyId]=useState(()=>crypto.randomUUID())
  const dirty=copyMode||['title','startDate','endDate','allDay','startTime','endTime','notes','reminder'].some(key=>draft[key]!==original[key])||JSON.stringify(draft.reminderDelivery)!==JSON.stringify(original.reminderDelivery)
  useEffect(()=>{if(!dirty&&!busy)return;const protect=e=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',protect);return()=>window.removeEventListener('beforeunload',protect)},[dirty,busy])
  const close=()=>{if(!busy){if(dirty)setDiscard('close');else onClose()}}
  const requestDelete=()=>{if(!busy&&event){if(dirty)setDiscard('delete');else onDelete(event)}}
  const change=(key,value)=>{setDiscard(null);setError('');setDraft(old=>({...old,[key]:value}))}
  return <Dialog title={copyMode?t("Copy event"):event?t("Edit event"):t("Create an event")} onClose={close}>
    <form className="ms-event-editor" onSubmit={async e=>{e.preventDefault();setError('');setBusy(true);try{await onSave({...validateCalendarEvent(draft),id:copyMode?copyId:draft.id},copyMode?null:event?.revision ?? null);onClose()}catch(failure){setError(failure.message)}finally{setBusy(false)}}}>
      <fieldset className="ms-editor-body ms-event-fields" disabled={busy}>
        {copyMode&&<p className="ms-notice" role="status">{t("Review this new event before saving. It includes your current edits; you can change its title, dates, times and notes below. The original event stays unchanged. A local checkpoint is saved before creating the copy.")}</p>}
        <label className="ms-field">{t("Event title")}<input required data-dialog-initial-focus maxLength={200} value={draft.title} onChange={e=>change('title',e.target.value)} /></label>
        <label className="ms-event-toggle"><input type="checkbox" checked={draft.allDay} onChange={e=>change('allDay',e.target.checked)} />{t("All-day event")}</label>
        <div className="ms-form-grid"><label className="ms-field">{t("Event start date")}<input required type="date" value={draft.startDate} onChange={e=>{const value=e.target.value;setDiscard(null);setError('');setDraft(old=>({...old,startDate:value,endDate:old.endDate===old.startDate||old.endDate<value?value:old.endDate}))}} /></label><label className="ms-field">{t("Event end date")}<input required type="date" value={draft.endDate} onChange={e=>change('endDate',e.target.value)} /></label>
          {!draft.allDay && <><label className="ms-field">{t("Start time")}<input required type="time" value={draft.startTime} onChange={e=>change('startTime',e.target.value)} /></label><label className="ms-field">{t("End time")}<input required type="time" value={draft.endTime} onChange={e=>change('endTime',e.target.value)} /></label></>}
        </div>
        <label className="ms-field">{t("Event description")}<textarea rows={3} maxLength={10000} value={draft.notes} onChange={e=>change('notes',e.target.value)} /></label>
        <label className="ms-field">{t('Event reminder')}<select value={draft.reminder ?? 'inherit'} onChange={e=>change('reminder',['inherit','off'].includes(e.target.value)?e.target.value:Number(e.target.value))}>{(original.reminder===undefined||original.reminder==='inherit')&&<option value="inherit">{t('Use notification settings')}</option>}<option value="off">{t('No reminder')}</option><option value="0">{t('At event start')}</option>{[15,30,60].map(minutes=><option value={minutes} key={minutes}>{t('{minutes} minutes before',{minutes})}</option>)}</select></label>
        {draft.reminder!=='off'&&<>
          <label className="ms-event-toggle"><input type="checkbox" checked={draft.reminderDelivery.browser} onChange={async e=>{
            if(!e.target.checked){change('reminderDelivery',{...draft.reminderDelivery,browser:false});return}
            setBusy(true);setError('')
            try{const permission=browserPermission()==='granted'?'granted':await requestBrowserReminders();if(permission!=='granted')throw new Error('Browser notifications are blocked. Allow them in your browser settings. In-app reminders still work.');change('reminderDelivery',{...draft.reminderDelivery,browser:true})}catch(failure){setError(failure.message)}finally{setBusy(false)}
          }}/>{t('Also notify on this device')}</label>
          {draft.reminderDelivery.browser&&<label className="ms-event-toggle"><input type="checkbox" checked={draft.reminderDelivery.previews} onChange={e=>change('reminderDelivery',{...draft.reminderDelivery,previews:e.target.checked})}/>{t('Show reminder titles in browser notifications')}</label>}
          <p className="ms-hint">{t('Keep MySpace open for reminders. Delivery after closing the app is not guaranteed.')}</p>
        </>}
        {error && <p role="alert">{t(error)}</p>}
        {discard&&<div className="ms-notice ms-event-discard" role="alert"><span>{discard==='delete'?t("Discard unsaved event changes before reviewing deletion?"):t("Discard your unsaved event changes?")}</span><button type="button" className="ms-button" onClick={()=>setDiscard(null)}>{t("Keep editing event")}</button><button type="button" className="ms-button ms-danger" onClick={()=>{if(discard==='delete')onDelete(event);else onClose()}}>{t("Discard changes")}</button></div>}
      </fieldset>
      <footer className="ms-dialog-footer">{event&&!copyMode&&<><button type="button" className="ms-button ms-danger" disabled={busy} onClick={requestDelete}>{t("Delete event")}</button><button type="button" className="ms-button" disabled={busy} onClick={()=>{setCopyMode(true);setDiscard(null);setError('')}}>{t("Copy as new event")}</button></>}<button type="button" className="ms-button" disabled={busy} onClick={close}>{t("Cancel")}</button><button type="submit" className="ms-button ms-primary" disabled={busy}>{busy?t("Saving\u2026"):copyMode?t("Create event copy"):event?t("Save event"):t("Create event")}</button></footer>
    </form>
  </Dialog>
}
