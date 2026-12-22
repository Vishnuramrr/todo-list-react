import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { localDate } from '../../lib/tasks'
import Achievements from './Achievements'
import Analytics from './Analytics'
import ProgressBackups from './ProgressBackups'
import ProgressRules from './ProgressRules'
import './ProgressPage.css'

export default function ProgressPage({store,mode,userId}){
  const {locale}=useLanguage()

  const {t}=useLanguage()

  const [backups,setBackups]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const today=localDate(),data=store.data
  return <section className="ms-progress-page"><header className="ms-page-heading"><div><span className="ms-eyebrow">{t("YOUR EFFORT, MADE VISIBLE")}</span><h1>{mode==='analytics'?t("Insights"):t("Achievements")}</h1><p>{mode==='analytics'?t("A thoughtful view of the progress you can verify."):t("Small wins. Steady rhythms. A space that grows with you.")}</p></div><div className="ms-heading-actions"><button className="ms-button" disabled={busy || store.loading} onClick={()=>setBackups(true)}>{t("Progress backups")}</button><button className="ms-button ms-primary" disabled={busy || store.loading} onClick={async()=>{setBusy(true);setError('');try{await store.reload()}catch(failure){setError(failure.message)}finally{setBusy(false)}}}>{busy?t("Refreshing\u2026"):t("Refresh activity")}</button></div></header>
    <p className="ms-hint">{t("Local-only progress and reports. Source tasks, habits, focus history and existing backups are preserved. Journal content is not used.")}</p>
    {(store.error || error) && <div className="ms-notice ms-notice-error" role="alert">{t("{value0}. Existing rewards are preserved; task, habit and focus saves remain independent.",{value0:store.error||error})}</div>}
    {store.loading?<p role="status">{t("Reviewing your local activity\u2026")}</p>:data?<><p className="ms-hint">{t("Last reviewed {value0}{value1}",{value0:new Date(data.updatedAt).toLocaleTimeString(locale),value1:store.error?t(" \xB7 showing the last successful review"):''})}</p>{data.issues.length>0 && <details className="ms-progress-rules"><summary>{t("Records needing review ({value0})",{value0:data.issues.length})}</summary><ul>{data.issues.map(issue=><li key={issue}>{t(issue)}</li>)}</ul></details>}{mode==='analytics'?<Analytics data={data} today={today} userId={userId} />:<Achievements data={data} today={today} />}<ProgressRules /></>:<p className="ms-hint">{t("Activity could not be reviewed. Refresh activity to retry without changing your source data.")}</p>}
    {backups && <ProgressBackups store={store} onClose={()=>setBackups(false)} />}
  </section>
}
