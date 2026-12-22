import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import Icon from '../ui/Icon'
import { calendarReminder } from '../../lib/calendar'

function ReminderStatus({ value }) {
  const {t}=useLanguage()
  let reminder
  try { reminder=calendarReminder(value) } catch { return <span className="ms-event-reminder-status">{t('Event reminder needs review.')}</span> }
  return <span className="ms-event-reminder-status"><Icon name="bell" size={12}/>{t(reminder==='inherit'?'Use notification settings':reminder==='off'?'No reminder':reminder===0?'At event start':'{minutes} minutes before',{minutes:reminder})}</span>
}

function TaskDate({ task, busy, onReschedule }) {
  const {t}=useLanguage()

  const [date,setDate]=useState(task.deadline || '')
  return <form className="ms-calendar-reschedule" onSubmit={e=>{e.preventDefault();onReschedule(task,date)}}><label>{t("Deadline")}<input type="date" required aria-label={t("Reschedule {value0}",{value0:task.title})} value={date} disabled={busy} onChange={e=>setDate(e.target.value)} /></label><button type="submit" className="ms-button" disabled={busy || date===task.deadline}>{t("Save date")}</button></form>
}
export default function CalendarAgenda({ date, entries, today, busy, onOpen, onReschedule, onCreateTask, onCreateEvent, onOpenHabits,filtered=false }) {
  const {t,locale}=useLanguage()

  return <section className="ms-smart-agenda" aria-label={t("Selected day schedule")}><div className="ms-section-heading"><div><h2>{new Date(`${date}T12:00:00`).toLocaleDateString(locale,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</h2></div><div className="ms-inline-actions"><button className="ms-button ms-primary" disabled={busy} onClick={()=>onCreateTask(date)}><Icon name="plus" size={14}/>{t("Add task")}</button><button className="ms-button" disabled={busy} onClick={()=>onCreateEvent(date)}>{t("Add event")}</button></div></div>
    {!entries.length && <p className="ms-hint">{filtered?t("No matching items. Reset filters to see everything."):t("Nothing planned yet. What do you need to do?")}</p>}
    {entries.map(entry=><article className={`ms-smart-agenda-item ${entry.kind}`} key={entry.key} data-calendar-entry={entry.key}>
      <span className={`ms-calendar-kind ${entry.kind}`}><Icon name={entry.kind==='habit'?'repeat':entry.kind==='event'?'calendar':'tasks'} size={14} />{entry.kind==='habit'?t("Habit"):entry.kind==='event'?t("Event"):t("Task")}</span>
      <div className="ms-smart-item-copy"><button type="button" className="ms-calendar-entry-title" disabled={busy} onClick={()=>onOpen(entry,date)}>{entry.title}</button>
        {entry.kind==='task' && <p className="ms-hint">{t("{value0} \xB7 {value1} priority",{value0:entry.completed?t("Completed"):t("Pending"),value1:t(entry.task.priority||"Medium")})}</p>}
        {entry.kind==='habit' && <p className="ms-hint">{t("{value0} \xB7 Device only",{value0:entry.status.needsReview?t("History needs review"):entry.completed?t("Completed"):date>today?t("Scheduled"):`${entry.status.quantity} / ${entry.status.target} ${entry.status.unit||''}`})}</p>}
        {entry.kind==='event' && <><p className="ms-hint">{t("{value0}{value1} \xB7 Device only",{value0:entry.event.allDay?t("All day"):`${entry.event.startDate} ${entry.event.startTime} – ${entry.event.endDate} ${entry.event.endTime}`,value1:entry.event.allDay&&entry.event.endDate!==entry.event.startDate?` · ${entry.event.startDate} – ${entry.event.endDate}`:''})}</p>{entry.event.notes && <p className="ms-calendar-event-notes">{entry.event.notes}</p>}<ReminderStatus value={entry.event.reminder}/></>}
      </div>
      {entry.kind==='task' && <TaskDate key={`${entry.task.id}:${entry.task.deadline}`} task={entry.task} busy={busy} onReschedule={onReschedule} />}
      {entry.kind==='habit' && <button className="ms-text-button" onClick={onOpenHabits}>{t("Open Habits")}</button>}
    </article>)}
  </section>
}
