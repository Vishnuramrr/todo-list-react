import { useLanguage } from '../ui/LanguageProvider'
import { browserPermission,requestBrowserReminders } from '../../lib/browserReminders'
import { habitReminderTimes } from '../../lib/habitReminders'

export default function HabitReminderFields({reminder,target,onChange,busy,setBusy,setError}) {
  const {t}=useLanguage()
  let times=[],validation=''
  try{times=habitReminderTimes(reminder,target)}catch(error){validation=error.message}
  const change=patch=>onChange({...reminder,...patch,enabledAt:new Date().toISOString()})
  return <div className="ms-habit-reminder-fields">
    <label className="ms-field">{t('Reminder schedule')}<select value={reminder.mode} onChange={event=>{
      const common={browser:reminder.browser,enabledAt:new Date().toISOString()}
      const mode=event.target.value
      onChange(mode==='manual'?{...common,mode,times:times.length?times:['09:00']}:{...common,mode,startTime:reminder.startTime||'09:00',endTime:reminder.endTime||'18:00',...(mode==='interval'?{intervalMinutes:reminder.intervalMinutes||60}:{})})
    }}><option value="interval">{t('Fixed Interval')}</option><option value="manual">{t('Custom')}</option></select></label>
    {reminder.mode!=='manual'?<div className="ms-form-grid">
      <label className="ms-field">{t('Start time')}<input type="time" required value={reminder.startTime} onChange={event=>change({startTime:event.target.value})}/></label>
      <label className="ms-field">{t('End time')}<input type="time" required value={reminder.endTime} onChange={event=>change({endTime:event.target.value})}/></label>
      {reminder.mode==='interval'&&<label className="ms-field">{t('Interval (hours)')}<input type="number" min="1" max="24" step="1" required value={reminder.intervalMinutes===''?'':reminder.intervalMinutes/60} onChange={event=>change({intervalMinutes:event.target.value===''?'':Number(event.target.value)*60})}/></label>}
    </div>:<div className="ms-habit-manual-times">
      {reminder.times.map((time,index)=><div className="ms-habit-manual-time" key={index}>
        <label className="ms-field">{t('Reminder {value0}',{value0:index+1})}<input type="time" required value={time} onChange={event=>change({times:reminder.times.map((value,i)=>i===index?event.target.value:value)})}/></label>
        <button type="button" className="ms-button" disabled={reminder.times.length===1} aria-label={t('Remove reminder {value0}',{value0:index+1})} onClick={()=>change({times:reminder.times.filter((_,i)=>i!==index)})}>{t('Remove')}</button>
      </div>)}
      <button type="button" className="ms-text-button" disabled={reminder.times.length>=1440} onClick={()=>{
        const last=reminder.times.at(-1)||'08:00',next=Math.min(1439,Number(last.slice(0,2))*60+Number(last.slice(3))+60)
        change({times:[...reminder.times,`${String(Math.floor(next/60)).padStart(2,'0')}:${String(next%60).padStart(2,'0')}`]})
      }}>{t('Add time')}</button>
    </div>}
    {validation?<p role="alert" className="auth-error">{t(validation)}</p>:<details className="ms-habit-reminder-preview"><summary>{t('Scheduled reminders')} ({times.length}{reminder.mode==='interval'?` / ${target}`:''})</summary><p>{times.join(' · ')}</p></details>}
    <label className="ms-reminder-toggle"><input type="checkbox" disabled={busy} checked={reminder.browser} onChange={async event=>{
      if(!event.target.checked){onChange({...reminder,browser:false});return}
      setBusy(true);setError('')
      try{const permission=browserPermission()==='granted'?'granted':await requestBrowserReminders();if(permission!=='granted')throw new Error('Browser notifications are blocked. Allow them in your browser settings. In-app reminders still work.');onChange({...reminder,browser:true})}catch(failure){setError(failure.message)}finally{setBusy(false)}
    }}/>{t('Also notify on this device')}</label>
  </div>
}
