import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { Dialog } from '../ui/Dialog'

export default function PersonalBackups({store,onClose}){
  const {locale}=useLanguage()

  const {t}=useLanguage()

  const [saved,setSaved]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
  async function run(action){setBusy(true);setError('');setMessage('');try{await action()}catch(failure){setError(failure.message)}finally{setBusy(false)}}
  return <Dialog title={t("Focus and journal backups")} onClose={()=>{if(!busy)onClose()}}><div className="ms-editor-body"><p className="ms-hint">{t("Local checkpoints preserve entries, focus history and timer settings. Existing task, habit and event backups remain separate. Export outside this browser before clearing site data.")}</p>
    {error && <p role="alert">{t(error)}</p>}{message && <p role="status">{t(message)}</p>}
    <button className="ms-button" disabled={busy} onClick={()=>run(async()=>{await store.checkpoint();setSaved(null);setMessage('Personal checkpoint saved.')})}>{t("Save personal checkpoint")}</button>
    <label className="ms-field ms-personal-checkpoint">{t("Personal checkpoint")}<select disabled={busy} value={saved?.id || ''} onChange={event=>{const id=Number(event.target.value);if(id)void run(async()=>setSaved(await store.inspect(id)));else setSaved(null)}}><option value="">{t("Choose a checkpoint")}</option>{store.backups.map(row=><option key={row.id} value={row.id}>{t("#{value0} \xB7 {value1} \xB7 {value2} entries \xB7 {value3} sessions{value4}",{value0:row.id,value1:new Date(row.created_at).toLocaleString(locale),value2:row.entries,value3:row.sessions,value4:row.restored?t(" \xB7 restored"):''})}</option>)}</select></label>
    {saved && <section><h3>{t("Saved records")}</h3>{saved.payload.entries.map(row=><details key={row.id}><summary>{row.title} · {row.date}{row.archived?t(" \xB7 archived"):''}</summary><p>{t("Mood: {value0}",{value0:row.mood||t("Not set")})}</p><p className="ms-journal-content">{row.content}</p></details>)}<p className="ms-hint">{t("{value0} focus/break sessions. Restored history is marked recovered and excluded from productivity totals. Active timers are never restarted by recovery.",{value0:saved.payload.sessions.length})}</p><details><summary>{t("Inspect saved focus state and history")}</summary><pre className="ms-personal-json">{JSON.stringify({focus:saved.payload.focus,sessions:saved.payload.sessions},null,2)}</pre></details>
      <div className="ms-inline-actions"><button className="ms-button" disabled={busy} onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download=`myspace-personal-${saved.id}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}}>{t("Export personal JSON")}</button><button className="ms-button ms-primary" disabled={busy || store.backups.find(row=>row.id===saved.id)?.restored || !(saved.payload.entries.some(row=>!row.archived) || saved.payload.sessions.length)} onClick={()=>run(async()=>{const ids=await store.restore(saved.id);setMessage(`Restored ${ids.length} records as new copies. Current records are unchanged.`)})}>{t("Restore personal records as new copies")}</button></div>
    </section>}
  </div><footer className="ms-dialog-footer"><button className="ms-button" disabled={busy} onClick={onClose}>{t("Close personal backups")}</button></footer></Dialog>
}
