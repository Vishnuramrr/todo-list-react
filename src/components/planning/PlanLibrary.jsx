import { useLanguage } from '../ui/LanguageProvider'
import { useEffect,useState } from 'react'
import { filterSavedPlans,planLibraryDefaults } from '../../lib/planLibrary'
import { planLabel } from '../../lib/planner'
import Icon from '../ui/Icon'

export default function PlanLibrary({plans,settings,onSettings,busy,onOpen,onRemove}){
  const {t}=useLanguage()

  const [limit,setLimit]=useState(20)
  useEffect(()=>setLimit(20),[settings.query,settings.date,settings.type,settings.sort])
  const rows=filterSavedPlans(plans,settings),change=(key,value)=>onSettings(old=>({...old,[key]:value}))
  return <section className="ms-plan-library" aria-label={t("Saved plan library")}><h3>{t("Saved plans")}</h3>
    {!plans.length?<p className="ms-hint">{t("No saved plans yet.")}</p>:<>
      <div className="ms-form-grid"><label className="ms-field">{t("Search saved plans")}<input type="search" value={settings.query} maxLength={200} placeholder={t("Name or YYYY-MM-DD")} onChange={event=>change('query',event.target.value)}/></label><label className="ms-field">{t("Saved plan date")}<input type="date" value={settings.date} onChange={event=>change('date',event.target.value)}/></label><label className="ms-field">{t("Plan type")}<select value={settings.type} onChange={event=>change('type',event.target.value)}><option value="all">{t("All saved plans")}</option><option value="standard">{t("Saved and copied plans")}</option><option value="recovered">{t("Recovered copies")}</option></select></label><label className="ms-field">{t("Sort saved plans")}<select value={settings.sort} onChange={event=>change('sort',event.target.value)}><option value="recent">{t("Recently changed")}</option><option value="date-desc">{t("Plan date: newest first")}</option><option value="date-asc">{t("Plan date: oldest first")}</option></select></label></div>
      <button className="ms-text-button" onClick={()=>onSettings({...planLibraryDefaults})}>{t("Reset saved-plan filters")}</button>
      <p className="ms-hint" role="status">{t("Showing {value0} of {value1} matching plans \xB7 {value2} saved. Filters never change the current draft or remove records.",{value0:Math.min(limit,rows.length),value1:rows.length,value2:plans.length})}</p>
      {!rows.length&&<p className="ms-hint">{t("No matching saved plans. Try another name/date or reset the filters.")}</p>}
      {rows.slice(0,limit).map(plan=><div className="ms-saved-plan" key={plan.id} data-saved-plan-id={plan.id}><button className="ms-text-button" disabled={busy} onClick={()=>onOpen(plan)}>{t("{value0} \xB7 {value1} \xB7 {value2} blocks{value3}",{value0:planLabel(plan),value1:plan.date,value2:plan.blocks.length,value3:plan.restored?t(" \xB7 recovered"):''})}</button><button className="ms-icon-button" aria-label={t("Remove plan {value0} {value1}",{value0:planLabel(plan),value1:plan.date})} disabled={busy} onClick={()=>onRemove(plan)}><Icon name="trash" size={15}/></button></div>)}
      {rows.length>limit&&<button className="ms-button" onClick={()=>setLimit(old=>old+20)}>{t("Show 20 more plans")}</button>}
    </>}
  </section>
}
