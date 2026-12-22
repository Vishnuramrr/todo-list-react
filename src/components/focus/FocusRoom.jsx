import { useLanguage } from '../ui/LanguageProvider'
import { useSettingsDraftProtection } from '../../hooks/useSettingsDraftGuard'
import { useEffect, useState } from 'react'
import { Dialog } from '../ui/Dialog'
import Icon from '../ui/Icon'
import AmbientAudio from './AmbientAudio'
import FocusVisual from './FocusVisual'
import FocusDuration from './FocusDuration'
import ViewPreferenceNotice from '../ui/ViewPreferenceNotice'
import { useUserPreference } from '../../hooks/useUserPreference'
import { focusDefaults, focusSummary, formatFocus } from '../../lib/personal'
import { localDate } from '../../lib/tasks'
import '../../styles/personal.css'

export default function FocusRoom({store,onDraftState,userId,tasks=[]}){
  const {t}=useLanguage()
  const [appearance,setAppearance,appearanceStatus]=useUserPreference(userId,'focus-view')
  const clockStyle=appearance.style==='digital'?'digital':'classic'
  const [taskId,setTaskId]=useState('')
  const [durationPending,setDurationPending]=useState(false)

  const [mode,setMode]=useState('focus'),[settings,setSettings]=useState(store.focus?.settings || focusDefaults),[error,setError]=useState(''),[message,setMessage]=useState(''),[confirm,setConfirm]=useState(false),[quiet,setQuiet]=useState(false)
  const focus=store.focus,busy=store.saving,active=['running','paused'].includes(focus?.status),today=localDate(new Date(store.now)),summary=focusSummary(store.sessions,today)
  const saved=focus?.settings || focusDefaults
  const [baseline,setBaseline]=useState(saved)
  const signature=value=>Object.keys(focusDefaults).map(key=>String(value[key])).join(':')
  const dirty=signature(settings)!==signature(baseline),stale=signature(saved)!==signature(baseline)
  const resetSettings=()=>{setSettings({...saved});setBaseline({...saved});setError('')}
  useSettingsDraftProtection(onDraftState,dirty || durationPending,busy,resetSettings)
  useEffect(()=>{if(!dirty){setSettings({...saved});setBaseline({...saved})}},[saved.focusMinutes,saved.shortMinutes,saved.longMinutes,saved.targetMinutes,dirty])
  useEffect(()=>{if(active)setMode(focus.mode)},[active,focus?.mode])
  async function act(action,options,text){setError('');setMessage('');try{const result=await store.focusAction(action,options);if(action==='settings'){setSettings({...result.settings});setBaseline({...result.settings})}setMessage(['pause','stop'].includes(action) && result.status==='finished'?'The session finished and was saved.':text);return result}catch(failure){setError(failure.message);throw failure}}
  const durations=focus?.settings || focusDefaults
  const durationKey=mode==='focus'?'focusMinutes':mode==='short'?'shortMinutes':'longMinutes'
  async function selectDuration(minutes){
    if(active || busy || dirty || stale || store.error)return
    try{await act('settings',{settings:{...saved,[durationKey]:minutes}},'Timer duration saved.')}catch{/* Preserve the saved timer and show the error above. */}
  }
  const length=(mode==='focus'?durations.focusMinutes:mode==='short'?durations.shortMinutes:durations.longMinutes)*60000
  const showingRun=active || (focus?.status==='finished' && mode===focus.mode)
  const display=showingRun?store.remaining:length
  const visualStatus=showingRun?focus.status:'idle'
  const selectedTask=active?(focus.context?.task?.id||''):taskId
  return <section className="ms-focus-room" data-quiet={quiet}>
    <header className="ms-page-heading"><div><span className="ms-eyebrow">{t("ONE THING, WITH INTENTION")}</span><h1>{t("Focus Room")}</h1><p>{t("A little less noise. A little more room to think.")}</p></div><div className="ms-heading-actions"><button className="ms-button" onClick={()=>setQuiet(old=>!old)}>{quiet?t("Exit quiet view"):t("Quiet view")}</button></div></header>
    {(error || store.error) && <div className="ms-notice ms-notice-error" role="alert"><span>{t(error||store.error)}</span><button className="ms-button" onClick={()=>{setError('');void store.reload().catch(failure=>setError(failure.message))}}>{t("Reload personal data")}</button></div>}
    {store.loading?<p role="status">{t("Loading your focus space\u2026")}</p>:<>
      <div className="ms-focus-layout"><div className="ms-personal-card ms-focus-clock"><div className="ms-focus-toolbar">
        <label className="ms-field ms-focus-style-picker">{t('Timer style')}<select value={clockStyle} onChange={event=>setAppearance({style:event.target.value})}>{[['classic','Classic clock'],['digital','Digital timer']].map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></label></div><ViewPreferenceNotice status={appearanceStatus}/>
        <span className="ms-eyebrow">{visualStatus==='finished'?t("SESSION COMPLETE"):focus?.status==='paused'?t("A MOMENT TO BREATHE"):active?t("YOUR TIME, WELL SPENT"):t("READY WHEN YOU ARE")}</span><div className="ms-focus-timer-layout"><FocusVisual style={clockStyle} remaining={display} duration={showingRun?focus.durationMs:length} status={visualStatus}/><FocusDuration minutes={durations[durationKey]} mode={mode} disabled={busy || active || dirty || stale || Boolean(store.error)} onChange={selectDuration} onPendingChange={setDurationPending}/></div>
        <p className="ms-hint" role="status">{visualStatus==='finished'?t("Session saved. {value0}",{value0:focus.cycles&&focus.cycles%4===0?t("A long break could feel good now."):t("Choose a focus session or a break when you\u2019re ready.")}):focus?.status==='paused'?t("Paused. Resume whenever you\u2019re ready."):focus?.status==='running'?t("Session in progress."):mode==='focus'?t("Start small. Give one thing your attention."):t("Rest is part of the rhythm.")}</p>
        <div className="ms-focus-context"><label className="ms-field">{t('Focus task (optional)')}<select value={selectedTask} disabled={busy||active} onChange={event=>setTaskId(event.target.value)}><option value="">{t('No task selected')}</option>{selectedTask&&!tasks.some(row=>String(row.id)===selectedTask)&&<option value={selectedTask}>{active?focus.context?.task?.title:t('Selected task unavailable')}</option>}{tasks.map(task=><option key={task.id} value={String(task.id)}>{task.title}</option>)}</select></label></div>
        <div className="ms-inline-actions ms-focus-actions">{active?<><button className="ms-button ms-primary" disabled={busy} onClick={()=>{void act(focus.status==='paused'?'resume':'pause',{},focus.status==='paused'?'Session resumed.':'Session paused.').catch(()=>{})}}>{focus.status==='paused'?t("Resume session"):t("Pause session")}</button><button className="ms-button" disabled={busy} onClick={()=>setConfirm('stop')}>{t("End session")}</button></>:<button className="ms-button ms-primary" disabled={busy || store.loading || dirty || durationPending || stale || Boolean(store.error)} onClick={()=>{void act('start',{mode,context:{taskId}},'Session started.').catch(()=>{})}}><Icon name="clock" size={16} />{t("Start ")}{mode==='focus'?t("focus"):mode==='short'?t("short break"):t("long break")}</button>}<button className="ms-button" disabled={busy||store.loading||Boolean(store.error)} onClick={()=>{if(active)setConfirm('reset');else void act('reset',{},'Timer reset. Saved history is unchanged.').catch(()=>{})}}>{t('Reset timer')}</button></div>
        <AmbientAudio running={focus?.status==='running'} />{message && <p className="ms-hint" role="status">{t(message)}</p>}
      </div>
      {!quiet && <aside className="ms-focus-side"><section className="ms-personal-card"><h2>{t("Today\u2019s focus")}</h2><strong className="ms-focus-total">{summary.minutes}<small>{t(" / {value0} min",{value0:focus?.settings.targetMinutes||120})}</small></strong><progress aria-label={t("Daily focus target progress")} max={focus?.settings.targetMinutes || 120} value={summary.minutes} /><p className="ms-hint">{t("{value0} completed focus sessions \xB7 {value1}. Time includes saved partial focus sessions; breaks and recovered copies are excluded.",{value0:summary.completed,value1:today})}</p></section>
        <section className="ms-personal-card ms-focus-history"><h2>{t("Session history")}</h2>{!store.sessions.length?<p className="ms-hint">{t("Your first session will appear here when it finishes or you end it.")}</p>:<ul>{store.sessions.slice(0,30).map(session=><li key={session.id}><span><strong>{session.mode==='focus'?t("Focus"):session.mode==='short'?t("Short break"):t("Long break")}</strong><span className="ms-focus-session-context">{[session.context?.task?.title,session.context?.project?.name].filter(Boolean).join(' · ')}</span><small>{session.date} · {t(session.outcome)}{session.recovered?t(" \xB7 recovered history"):''}</small></span><span>{formatFocus(session.elapsedMs)}</span></li>)}</ul>}{store.sessions.length>30 && <p className="ms-hint">{t("Showing the latest 30 sessions. Checkpoint exports retain all saved history.")}</p>}</section>
      </aside>}
      </div>
    </>}
    {confirm && <Dialog title={t(confirm==='reset'?'Reset this session?':"End this session?")} onClose={()=>{if(!busy)setConfirm(false)}}><p className="ms-dialog-copy">{t("Elapsed time will be saved as a partial session. This session will not count as a completed Pomodoro.")}</p>{error && <p role="alert" className="ms-dialog-copy">{t(error)}</p>}<footer className="ms-dialog-footer"><button className="ms-button" disabled={busy} onClick={()=>setConfirm(false)}>{t("Keep session")}</button><button className="ms-button ms-danger" disabled={busy} onClick={async()=>{try{await act(confirm,{},confirm==='reset'?'Timer reset. Elapsed time saved.':'Partial session saved.');setConfirm(false)}catch{/* Keep open for retry. */}}}>{t(confirm==='reset'?'Reset and save elapsed time':"End and save session")}</button></footer></Dialog>}
  </section>
}
