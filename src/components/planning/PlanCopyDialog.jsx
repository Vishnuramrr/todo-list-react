import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { clock,planLabel } from '../../lib/planner'
import { Dialog } from '../ui/Dialog'

export default function PlanCopyDialog({plan,onSave,onClose}){
  const {t}=useLanguage()

  const [name,setName]=useState(()=>(planLabel(plan).slice(0,75)+' copy').slice(0,80)),[busy,setBusy]=useState(false),[error,setError]=useState('')
  return <Dialog title={t("Save as new plan")} onClose={()=>{if(!busy)onClose()}}><form onSubmit={async event=>{event.preventDefault();setError('');setBusy(true);try{await onSave(name)}catch(failure){setError(failure.message)}finally{setBusy(false)}}}>
    <div className="ms-editor-body"><label className="ms-field">{t("New plan name")}<input required maxLength={80} data-dialog-initial-focus value={name} disabled={busy} onChange={event=>setName(event.target.value)}/></label><p className="ms-hint">{t("Copies this reviewed draft for {value0}, including unsaved edits, {value1} scheduled blocks, {value2} time locks and {value3} unplaced items. Current events are rechecked before saving.",{value0:plan.date,value1:plan.blocks.length,value2:plan.blocks.filter(row=>row.locked).length,value3:plan.unplaced.length})}</p><details><summary>{t("Review copy contents")}</summary><ul className="ms-reflow-preview-list">{plan.blocks.map(row=><li key={row.key}>{t("{value0} \u2013 {value1} \xB7 {value2} \xB7 {value3} min{value4}",{value0:clock(row.start),value1:clock(row.end),value2:row.title,value3:row.minutes,value4:row.locked?t(" \xB7 time locked"):''})}</li>)}</ul>{plan.unplaced.length>0&&<p className="ms-hint">{t("Unplaced: {value0}.",{value0:plan.unplaced.map(row=>`${row.title} (${row.minutes} min)`).join(', ')})}</p>}</details><p className="ms-hint">{t("Creates a separate local plan. Existing plans are checkpointed before saving. Your original plan and current draft stay unchanged. Tasks, habits and calendar events are not copied or rescheduled.")}</p>{error&&<p role="alert">{t(error)}</p>}</div>
    <footer className="ms-dialog-footer"><button type="button" className="ms-button" disabled={busy} onClick={onClose}>{t("Cancel")}</button><button type="submit" className="ms-button ms-primary" disabled={busy||!name.trim()}>{busy?t("Saving\u2026"):t("Save new copy")}</button></footer>
  </form></Dialog>
}
