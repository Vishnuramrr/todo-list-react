import { useLanguage } from '../ui/LanguageProvider'
import { clock,plannerFreeSlots } from '../../lib/planner'
import { localDate } from '../../lib/tasks'
import TimeWindows from '../ui/TimeWindows'

export default function CalendarAvailability({date,events,options,onChange,loading,error,onChooseWindow}){
  const {t}=useLanguage()

  let availability,issue=''
  try{availability=plannerFreeSlots({events},date,options)}catch(failure){issue=failure.message}
  return <section className="ms-calendar-availability" aria-label={t("Calendar availability window")}>
    <h3>{t("Find an event-free window")}</h3>
    <div className="ms-form-grid">{[['start','Availability starts'],['end','Availability ends']].map(([key,label])=><label className="ms-field" key={key}>{t(label)}<input type="time" value={options[key]} onChange={event=>onChange(old=>({...old,[key]:event.target.value}))}/></label>)}</div>
    <label className="ms-planning-toggle"><input type="checkbox" checked={options.respectAllDay} onChange={event=>onChange(old=>({...old,respectAllDay:event.target.checked}))}/>{t("Block all-day events in availability")}</label>
    <p className="ms-hint">{t("Uses all events, including hidden ones. Plan here asks before replacing an unsaved draft.")}</p>
    {loading?<p role="status">{t("Loading availability\u2026")}</p>:error?<p className="ms-hint">{t("Availability is unavailable until calendar loading errors are resolved.")}</p>:issue?<p className="ms-hint" role="status">{t(issue)}</p>:<TimeWindows availability={availability} canChoose={date>=localDate()} onChoose={onChooseWindow?row=>onChooseWindow({start:clock(row.start),end:clock(row.end),respectAllDay:options.respectAllDay}):undefined}/>}
  </section>
}
