import { useLanguage } from '../ui/LanguageProvider'
import PlanEventConflicts from '../planning/PlanEventConflicts'
import { useEffect,useRef,useState } from 'react'
import { clock,planLabel,planWarnings,refreshPlanCalendar } from '../../lib/planner'
import { downloadCalendar,exportPlanCalendar } from '../../lib/calendarExport'
import PlanSourceProgress,{ PlanSourceStatus } from '../planning/PlanSourceProgress'

export default function CalendarDailyPlan({date,planning,source,onOpenPlanner,requestedPlanId,requestToken,calendarError}){
  const {locale}=useLanguage()

  const {t}=useLanguage()

  const [chosen,setChosen]=useState(()=>requestedPlanId||'')
  const [exportMessage,setExportMessage]=useState(null)
  const plans=(planning?.data?.plans||[]).filter(row=>row.date===date)
  const openedRequest=useRef(null)
  useEffect(()=>{
    if(!requestedPlanId||!requestToken||openedRequest.current===requestToken||planning?.loading)return
    if(!plans.some(row=>row.id===requestedPlanId))return
    openedRequest.current=requestToken;setChosen(requestedPlanId)
  },[requestedPlanId,requestToken,date,planning?.loading,planning?.data])
  const plan=plans.find(row=>row.id===chosen)||plans[0]
  const warnings=plan&&source?planWarnings(plan,source):[]
  return <section className="ms-calendar-daily-plan" aria-label={t("Saved daily plan")}>
    <div className="ms-section-heading"><h2>{t("Daily plan")}</h2><button className="ms-button" disabled={planning?.loading} onClick={()=>onOpenPlanner(plan?.id,date)}>{t("Edit in Plan My Day")}</button></div>
    {exportMessage&&exportMessage.id===plan?.id&&<p role="status" className="ms-hint">{exportMessage.text}</p>}
    {planning?.error&&<p className="ms-notice" role="alert">{t(planning.error)}</p>}
    {requestedPlanId&&!planning?.loading&&planning?.data&&!planning.data.plans.some(row=>row.id===requestedPlanId)&&<p className="ms-notice" role="status">{t("The requested saved plan is no longer available. Other saved plans for this date are shown below. Source records are unchanged.")}</p>}
    {planning?.loading?<p role="status">{t("Loading saved plans\u2026")}</p>:!plan?<p className="ms-hint">{t("No saved plan for this date. Create one in Plan My Day.")}</p>:<>
      <label className="ms-field">{t("Saved plan for selected day")}<select value={plan.id} onChange={event=>setChosen(event.target.value)}>{plans.map(row=><option key={row.id} value={row.id}>{t("{value0} \xB7 {value1}{value2} \xB7 {value3} blocks",{value0:planLabel(row),value1:new Date(row.updated_at).toLocaleString(locale),value2:row.restored?t(" \xB7 recovered"):'',value3:row.blocks.length})}</option>)}</select></label>
      {warnings.length>0&&<div className="ms-notice"><ul>{warnings.map(value=><li key={value}>{t(value)}</li>)}</ul></div>}
      <PlanSourceProgress plan={plan} source={source}/><PlanEventConflicts plan={plan} source={source} error={planning?.error||calendarError}/>
      {!plan.blocks.length&&<p className="ms-hint">{t("This saved plan has no placed work.")}</p>}
      <button className="ms-button" disabled={!plan.blocks.length||!source} onClick={()=>{try{downloadCalendar(exportPlanCalendar(refreshPlanCalendar(plan,source)),`myspace-plan-${plan.date}.ics`);setExportMessage({id:plan.id,text:'Plan calendar download requested. No source records changed.'})}catch(error){setExportMessage({id:plan.id,text:error.message})}}}>{t("Export saved plan (.ics)")}</button>
      <ol className="ms-calendar-plan-blocks">{[...plan.blocks].sort((a,b)=>a.start-b.start).map(row=><li key={row.key}><span>{clock(row.start)} – {clock(row.end)}</span><strong>{row.title}</strong><span>{t("{value0} \xB7 {value1} min{value2}",{value0:t(row.kind),value1:row.minutes,value2:row.locked?t(" \xB7 time locked"):''})}</span><PlanSourceStatus block={row} date={plan.date} source={source}/></li>)}</ol>
      {plan.unplaced.length>0&&<section className="ms-calendar-unplaced"><h3>{t("Unplaced work \xB7 {value0}",{value0:plan.unplaced.length})}</h3><ul>{plan.unplaced.map(row=><li key={row.key}>{t("{value0} \xB7 {value1} min",{value0:row.title,value1:row.minutes})}</li>)}</ul><button className="ms-button" onClick={()=>onOpenPlanner(plan.id,date)}>{t("Review unplaced work")}</button></section>}
    </>}
  </section>
}
