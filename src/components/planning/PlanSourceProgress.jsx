import { useLanguage } from '../ui/LanguageProvider'
import { planSourceStatus,planSourceSummary } from '../../lib/planSourceStatus'
import './PlanSourceProgress.css'

export function PlanSourceStatus({block,date,source}){
  const {t}=useLanguage()

  const status=planSourceStatus(block,date,source)
  return <span className={`ms-plan-source-status ${status.state}`}>{t(status.label)}</span>
}

export default function PlanSourceProgress({plan,source}){
  const {t}=useLanguage()

  const summary=planSourceSummary(plan,source)
  return <section className="ms-plan-source-progress" aria-label={t("Plan source progress")}><h3>{t("Source progress")}</h3>
    {!summary.loaded?<p className="ms-hint" role="status">{t("Loading source status\u2026")}</p>:!summary.total?<p className="ms-hint">{t("No scheduled blocks. Unplaced work is shown separately.")}</p>:<><p role="status">{t("{value0} of {value1} scheduled blocks have completed sources.",{value0:summary.completed,value1:summary.total})}</p><progress value={summary.completed} max={summary.total} aria-label={t("Scheduled blocks with completed sources")}/><dl>{[['Pending',summary.pending],['Needs review',summary.review],['Unavailable',summary.unavailable]].map(([label,value])=><div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl></>}
    <p className="ms-hint">{t("Task status is current; habit completion is checked for the plan date. This view does not complete work or change the saved plan. Unavailable sources remain in the snapshot for review.")}</p>
  </section>
}
