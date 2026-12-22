import { useLanguage } from '../ui/LanguageProvider'
import { planEventConflicts } from '../../lib/planEventConflicts'
import { clock } from '../../lib/planner'
import './PlanEventConflicts.css'

export default function PlanEventConflicts({plan,source,error=''}){
  const {t}=useLanguage()

  let summary,issue=error
  if(!issue)try{summary=planEventConflicts(plan,source)}catch(failure){issue=failure.message}
  return <section className="ms-plan-event-conflicts" aria-label={t("Plan event conflicts")}>
    <h3>{t("Calendar conflicts")}</h3>
    {issue?<p className="ms-hint" role="status">{t("Current conflicts could not be checked: {value0}",{value0:issue})}</p>:!summary.loaded?<p className="ms-hint" role="status">{t("Waiting for current calendar data\u2026")}</p>:<>
      {(summary.invalidEvents>0||summary.invalidBlocks>0)&&<p className="ms-notice">{t("Some events or block times could not be checked. Review their saved details; existing records are preserved.")}</p>}
      {summary.conflicts.length?<><p role="status">{t("{value0} scheduled {value1} current calendar events.",{value0:summary.conflicts.length,value1:summary.conflicts.length===1?t("block overlaps"):t("blocks overlap")})}</p>
        <ul>{summary.conflicts.slice(0,20).map((block,index)=><li key={index}><strong>{block.title}</strong> · {clock(block.start)} – {clock(block.end)}{block.locked?t(" \xB7 time locked"):''}
          <ul>{block.overlaps.slice(0,10).map((event,index)=><li key={index}>{t("{value0} \xB7 overlap {value1} \u2013 {value2}",{value0:event.title,value1:clock(event.start),value2:clock(event.end)})}</li>)}</ul>
          {block.overlaps.length>10&&<p className="ms-hint">{t("Showing 10 of {value0} overlapping events.",{value0:block.overlaps.length})}</p>}
        </li>)}</ul>{summary.conflicts.length>20&&<p className="ms-hint">{t("Showing 20 of {value0} affected blocks.",{value0:summary.conflicts.length})}</p>}</>:<p className="ms-hint">{t("No event overlaps found among checked blocks.")}</p>}
    </>}
    <p className="ms-hint">{t("Checks current events, including those hidden by calendar filters. All-day events follow this plan\u2019s setting. Other saved plans are not reservations. Nothing is moved or saved by this view.")}</p>
  </section>
}
