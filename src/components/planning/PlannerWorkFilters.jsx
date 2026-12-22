import { useLanguage } from '../ui/LanguageProvider'
import { selectVisibleWork } from '../../lib/scheduleFilters'

export default function PlannerWorkFilters({query,kind,onQuery,onKind,candidates,visible,selected,onSelect}){
  const {t}=useLanguage()

  const filtered=Boolean(query.trim())||kind!=='all'
  const total=candidates.filter(row=>selected.includes(row.key)).length
  const hidden=total-visible.filter(row=>selected.includes(row.key)).length
  return <div className="ms-work-filters">
    <div className="ms-form-grid"><label className="ms-field">{t("Search work titles")}<input type="search" maxLength={200} value={query} onChange={event=>onQuery(event.target.value)} placeholder={t("Find a task or habit\u2026")}/></label><label className="ms-field">{t("Work source")}<select value={kind} onChange={event=>onKind(event.target.value)}><option value="all">{t("Tasks and habits")}</option><option value="task">{t("Tasks only")}</option><option value="habit">{t("Habits only")}</option></select></label></div>
    <div className="ms-inline-actions"><button className="ms-text-button" disabled={!visible.length} onClick={()=>onSelect(old=>selectVisibleWork(old,visible,true))}>{filtered?t("Select visible work"):t("Select all candidates")}</button><button className="ms-text-button" disabled={!visible.some(row=>selected.includes(row.key))} onClick={()=>onSelect(old=>selectVisibleWork(old,visible,false))}>{filtered?t("Clear visible selection"):t("Clear selection")}</button>{filtered&&<button className="ms-text-button" onClick={()=>{onQuery('');onKind('all')}}>{t("Reset work filters")}</button>}</div>
    <p className="ms-hint" role="status">{t("{value0} of {value1} candidates shown \xB7 {value2} selected{value3}. Generating includes all selected work. Filters never change the current draft.",{value0:visible.length,value1:candidates.length,value2:total,value3:hidden?t(" \xB7 {value0} selected items hidden by filters",{value0:hidden}):''})}</p>
  </div>
}
