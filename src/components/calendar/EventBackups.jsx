import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { Dialog } from '../ui/Dialog'

export default function EventBackups({ store, onClose }) {
  const {locale}=useLanguage()

  const {t}=useLanguage()

  const [saved,setSaved]=useState(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  async function run(action) {setBusy(true);setError('');setMessage('');try{await action()}catch(failure){setError(failure.message)}finally{setBusy(false)}}
  const exportJSON=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}));const anchor=document.createElement('a');anchor.href=url;anchor.download=`myspace-calendar-${saved.id}.json`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  return <Dialog title={t("Calendar event backups")} onClose={()=>{if(!busy)onClose()}}><div className="ms-editor-body">
    <p className="ms-hint">{t("These checkpoints preserve local events. Task and habit checkpoints are preserved separately. Export a copy outside this browser; clearing site data removes both events and these checkpoints.")}</p>
    {error && <p role="alert">{t(error)}</p>}{message && <p role="status">{t(message)}</p>}
    <button className="ms-button" disabled={busy} onClick={()=>run(async()=>{await store.checkpoint();setMessage('Calendar checkpoint saved.');setSaved(null)})}>{t("Save event checkpoint")}</button>
    <label className="ms-field ms-calendar-checkpoint">{t("Event checkpoint")}<select disabled={busy} value={saved?.id || ''} onChange={e=>{const id=Number(e.target.value);if(id)void run(async()=>setSaved(await store.inspect(id)));else setSaved(null)}}><option value="">{t("Choose a checkpoint to inspect")}</option>{store.backups.map(backup=><option key={backup.id} value={backup.id}>{t("#{value0} \xB7 {value1} \xB7 {value2} events{value3}",{value0:backup.id,value1:new Date(backup.created_at).toLocaleString(locale),value2:backup.count,value3:backup.restored?t(" \xB7 restored"):''})}</option>)}</select></label>
    {saved && <section aria-label={t("Saved calendar events")}><h3>{t("Saved events ({value0})",{value0:saved.events.length})}</h3>{saved.events.map(event=><details key={event.id}><summary>{event.title}{event.archived?t(" \xB7 archived"):''}</summary><p>{event.startDate} – {event.endDate} · {event.allDay?t("All day"):`${event.startTime} – ${event.endTime}`}</p><p className="ms-calendar-event-notes">{event.notes||t("No notes.")}</p></details>)}
      <p className="ms-hint">{t("Restore adds new copies of active saved events. Current events stay unchanged. Archived records remain inspectable and exportable.")}</p>
      <div className="ms-inline-actions"><button className="ms-button" disabled={busy} onClick={exportJSON}>{t("Export event JSON")}</button><button className="ms-button ms-primary" disabled={busy || !saved.events.some(event=>!event.archived) || store.backups.find(backup=>backup.id===saved.id)?.restored} onClick={()=>run(async()=>{const ids=await store.restore(saved.id);setMessage(`Restored ${ids.length} events as new copies. Current records are unchanged.`)})}>{t("Restore events as new copies")}</button></div>
    </section>}
  </div><footer className="ms-dialog-footer"><button className="ms-button" disabled={busy} onClick={onClose}>{t("Close event backups")}</button></footer></Dialog>
}
