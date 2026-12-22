import { useLanguage } from '../ui/LanguageProvider'
import { plannerCapacity,plannerFreeSlots } from '../../lib/planner'
import TimeWindows from '../ui/TimeWindows'

export default function PlannerCapacity({source,options,selected,estimates}){
  const {t}=useLanguage()

  let capacity
  try{capacity=plannerCapacity(source,options,selected,estimates)}catch(error){return <p className="ms-hint" role="status">{t("Time summary: {value0}",{value0:t(error.message)})}</p>}
  return <div className="ms-planner-capacity" aria-label={t("Planning time summary")} aria-live="polite">
    <dl>{[['Available',capacity.availableMinutes],['Calendar busy',capacity.busyMinutes],['Selected work',capacity.workMinutes]].map(([label,value])=><div key={label}><dt>{t(label)}</dt><dd>{t("{value0} min",{value0:value})}</dd></div>)}</dl>
    <p className="ms-hint">{t("{value0} selected items. Work estimates exclude breaks; gaps between events may limit what fits.",{value0:capacity.selectedCount})}</p>
    <TimeWindows availability={plannerFreeSlots(source,options.date,options)}/>
    {capacity.workMinutes>capacity.availableMinutes&&<p className="ms-notice">{t("Selected work exceeds available time by {value0} minutes. Reduce the selection or extend your day.",{value0:capacity.workMinutes-capacity.availableMinutes})}</p>}
  </div>
}
