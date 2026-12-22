import { useSettingsDraftProtection } from '../../hooks/useSettingsDraftGuard'
import { useLanguage } from '../ui/LanguageProvider'
import { useEffect,useState } from 'react'
import { notificationDefaults } from '../../lib/notifications'
import '../../styles/phase6.css'

export default function NotificationsPage({store,onDraftState }){
  const {t}=useLanguage()

  const [baseline,setBaseline]=useState(store.data?.preferences.values||notificationDefaults),[draft,setDraft]=useState(baseline),[revision,setRevision]=useState(store.data?.preferences.revision??null),[error,setError]=useState(''),[message,setMessage]=useState(''),[working,setWorking]=useState(false)
  const dirty=JSON.stringify(draft)!==JSON.stringify(baseline),pref=store.data?.preferences,busy=working||store.saving
  useSettingsDraftProtection(onDraftState, dirty, busy, () => setDraft(baseline))
  useEffect(()=>{if(pref&&!dirty){setDraft(pref.values);setBaseline(pref.values);setRevision(pref.revision)}},[pref?.revision,dirty])
  async function run(action,text){setWorking(true);setError('');setMessage('');try{const result=await action();setMessage(text);return result}catch(failure){setError(failure.message);throw failure}finally{setWorking(false)}}
  return <section className="ms-notifications-page"><header className="ms-page-heading"><h1>{t("Notifications ")}</h1></header>
    {(error||store.error)&&<div className="ms-notice ms-notice-error" role="alert">{t(error||store.error)}</div>}{message&&<p role="status" className="ms-hint">{t(message)}</p>}
    {store.loading?<p role="status">{t("Loading your notification centre\u2026")}</p>:<div className="ms-notification-layout ms-notification-settings-only"><section className="ms-phase6-card"><h2>{t("Your reminder preferences")}</h2><form onSubmit={async event=>{event.preventDefault();try{const next=await run(()=>store.save(draft,revision),'Reminder preferences saved on this device.');setBaseline(next.values);setDraft(next.values);setRevision(next.revision)}catch{/* Keep the edited preferences for review. */}}}><fieldset className="ms-project-fields" disabled={busy}>
      {[['focus','Completed focus sessions and breaks']].map(([key,label])=><label className="ms-reminder-toggle" key={key}><input type="checkbox" checked={draft[key]} onChange={()=>setDraft(old=>({...old,[key]:!old[key]}))}/>{t(label)}</label>)}
      <label className="ms-field">{t("Daily reminder time")}<input type="time" required value={draft.time} onChange={event=>setDraft(old=>({...old,time:event.target.value}))}/></label><label className="ms-field">{t("Event lead time")}<select value={draft.leadMinutes} onChange={event=>setDraft(old=>({...old,leadMinutes:Number(event.target.value)}))}>{[0,15,30,60].map(value=><option key={value} value={value}>{value?t("{value0} minutes before",{value0:value}):t("At start time")}</option>)}</select></label>
      {pref?.revision!==revision&&<p className="ms-hint">{t("Preferences changed elsewhere. Reload the saved settings before continuing.")}</p>}<div className="ms-inline-actions"><button className="ms-button ms-primary" type="submit">{t("Save reminder preferences")}</button><button className="ms-button" type="button" onClick={()=>{setDraft(pref.values);setBaseline(pref.values);setRevision(pref.revision)}}>{t("Reload saved preferences")}</button></div>
    </fieldset></form></section>
    </div>}
  </section>
}
