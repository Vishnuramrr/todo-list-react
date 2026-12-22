import { useLanguage } from '../ui/LanguageProvider'
import { PlanSourceStatus } from './PlanSourceProgress'

export default function PlanUnplacedWork({plan,source,busy,onEstimate,onPlace}){
  const {t}=useLanguage()

  if(!plan.unplaced.length)return null
  return <section className="ms-plan-unplaced" aria-label={t("Unplaced plan work")}>
    <h3>{t("Unplaced work")}</h3><p className="ms-hint">{t("Not enough available time, or deliberately moved out of the schedule. Editing an estimate or placing work changes this draft only. Existing scheduled blocks stay fixed; choose Save daily plan to persist.")}</p>
    {plan.unplaced.map(row=><article className="ms-unplaced-row" key={row.key} data-unplaced-key={row.key}><div><strong>{row.title}</strong><p>{t(row.kind)} · {t(row.reason)}</p><PlanSourceStatus block={row} date={plan.date} source={source}/></div><label className="ms-field">{t("Estimate (min)")}<input type="number" min="5" max="240" step="1" disabled={busy} aria-label={t("Unplaced estimate for {value0}",{value0:row.title})} value={row.minutes} onChange={event=>onEstimate(row.key,event.target.value===''?'':Number(event.target.value))}/></label><button className="ms-button" aria-label={t("Place {value0} in next gap",{value0:row.title})} disabled={busy} onClick={()=>onPlace(row.key)}>{t("Place in next gap")}</button></article>)}
  </section>
}
