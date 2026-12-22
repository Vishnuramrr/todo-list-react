import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { clock,planWarnings,reviewReflowPlan } from '../../lib/planner'
import { Dialog } from '../ui/Dialog'

export default function PlanReflowPreview({original,proposal,source,onClose,onApply,onRefresh}){
  const {t}=useLanguage()

  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  let issue=''
  try{reviewReflowPlan(proposal,source)}catch(failure){issue=failure.message}
  async function run(action){setBusy(true);setError('');try{await action()}catch(failure){setError(failure.message)}finally{setBusy(false)}}
  const moved=proposal.blocks.filter(row=>{const before=original.blocks.find(item=>item.key===row.key);return !before||before.start!==row.start||before.end!==row.end}).length
  const warnings=planWarnings(proposal,source)
  return <Dialog title={t("Review rearranged plan")} className="ms-reflow-preview" onClose={()=>{if(!busy)onClose()}}>
    <div className="ms-dialog-copy"><p>{t("{value0} placed blocks have new times \xB7 {value1} locked times \xB7 {value2} items not placed.",{value0:moved,value1:proposal.blocks.filter(row=>row.locked).length,value2:proposal.unplaced.length})}</p><p>{t("Locked blocks keep their start and end times. Other listed work fits around them, current events and breaks. Completed or unavailable source items remain for review. Nothing is saved or rescheduled automatically.")}</p>
      {warnings.length>0&&<ul>{warnings.map(value=><li key={value}>{value}</li>)}</ul>}
      {(issue||error)&&<p className="ms-notice" role="alert">{error||issue}</p>}
      <ul className="ms-reflow-preview-list">{proposal.blocks.map(row=><li key={row.key}>{t("{value0} \u2013 {value1} \xB7 {value2} \xB7 {value3} min{value4}",{value0:clock(row.start),value1:clock(row.end),value2:row.title,value3:row.minutes,value4:row.locked?t(" \xB7 time locked"):''})}</li>)}</ul>
      {proposal.unplaced.length>0&&<p>{t("Not placed: {value0}.",{value0:proposal.unplaced.map(row=>`${row.title} (${row.minutes} min)`).join(', ')})}</p>}
    </div><footer className="ms-dialog-footer"><button className="ms-button" disabled={busy} onClick={onClose}>{t("Keep current draft")}</button><button className="ms-button" disabled={busy} onClick={()=>run(onRefresh)}>{t("Refresh rearrangement preview")}</button><button className="ms-button ms-primary" disabled={busy||Boolean(issue)} onClick={()=>run(onApply)}>{busy?t("Checking calendar\u2026"):t("Apply rearranged draft")}</button></footer>
  </Dialog>
}
