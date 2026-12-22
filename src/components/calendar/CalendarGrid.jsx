import { useLanguage } from '../ui/LanguageProvider'
import Icon from '../ui/Icon'

export default function CalendarGrid({ days, view, anchor, selected, today, entriesFor, busy, onSelect, onCreate, canCreate, onOpen, onDrop }) {
  const {t,locale}=useLanguage()

  if(view==='day')return null
  return <div className={`ms-smart-grid-wrap ${view}`}>
    <div className="ms-smart-weekdays">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><span key={day}>{t(day)}</span>)}</div>
    <div className="ms-smart-grid" aria-label={t("{value0} schedule",{value0:view})}>{days.map(date=>{
      const entries=entriesFor(date)
      return <div key={date} data-calendar-date={date} className={`ms-smart-day ${view==='month' && date.slice(0,7)!==anchor.slice(0,7)?'outside':''} ${selected===date?'selected':''}`} onDragOver={e=>{if(!busy)e.preventDefault()}} onDrop={e=>{e.preventDefault();if(!busy)onDrop(e.dataTransfer.getData('application/x-myspace-task') || e.dataTransfer.getData('text/plain'),date)}}>
        <div className="ms-smart-day-heading"><button type="button" className="ms-smart-day-number" disabled={!canCreate || busy} aria-label={t('{date}: add event',{date})} title={t('Add event on {date}',{date})} aria-current={date===today?'date':undefined} onClick={()=>onCreate(date)}><span>{view==='week'?new Date(`${date}T12:00:00`).toLocaleDateString(locale,{weekday:'short',day:'numeric'}):Number(date.slice(-2))}</span><Icon name="plus" size={11}/></button><button type="button" className="ms-day-schedule-button" aria-label={t('View schedule for {date}',{date})} aria-pressed={selected===date} onClick={()=>onSelect(date)} title={t('{value0}: {value1} scheduled items',{value0:date,value1:entries.length})}><Icon name="list" size={13}/>{entries.length>0&&<span>{entries.length}</span>}</button></div>
        <div className="ms-smart-pills">{entries.slice(0,view==='week'?5:3).map(entry=><button type="button" className={`ms-smart-pill ${entry.kind} ${entry.completed?'completed':''}`} key={entry.key} disabled={busy} draggable={entry.kind==='task' && !busy} aria-label={`${t(entry.kind)}: ${entry.title}`} onDragStart={e=>{if(entry.kind==='task'){e.dataTransfer.setData('application/x-myspace-task',String(entry.task.id));e.dataTransfer.setData('text/plain',String(entry.task.id))}}} onClick={()=>onOpen(entry,date)}><Icon name={entry.kind==='habit'?'repeat':entry.kind==='event'?'calendar':'tasks'} size={11} /><span>{entry.title}</span></button>)}{entries.length>(view==='week'?5:3) && <button type="button" className="ms-text-button" onClick={()=>onSelect(date)}>{t("+{value0} more",{value0:entries.length-(view==='week'?5:3)})}</button>}</div>
      </div>
    })}</div>
  </div>
}
