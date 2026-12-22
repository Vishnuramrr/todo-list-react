import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import Icon from '../ui/Icon'
import { localDate } from '../../lib/tasks'

export default function TaskCalendar({ tasks, onEdit, onCreate, onReschedule }) {
  const {locale}=useLanguage()

  const {t}=useLanguage()

  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const today = localDate()
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const start = new Date(first)
  start.setDate(1 - ((first.getDay() + 6) % 7))
  const days = Array.from({ length: 42 }, (_, index) => { const date = new Date(start); date.setDate(start.getDate() + index); return date })
  const [selected, setSelected] = useState(today)
  const scheduled = tasks.filter((task) => task.deadline === selected)
  return <section className="ms-calendar" aria-label={t("Task deadline calendar")}>
    <header><div><h3>{month.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</h3><p className="ms-hint">{t("Select a day to see its tasks. Drag a task to reschedule.")}</p></div><div className="ms-inline-actions">
      <button type="button" className="ms-icon-button" aria-label={t("Previous month")} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon name="chevron" style={{ transform: 'rotate(180deg)' }} /></button>
      <button type="button" className="ms-button" onClick={() => { setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setSelected(today) }}>{t("Today")}</button>
      <button type="button" className="ms-icon-button" aria-label={t("Next month")} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Icon name="chevron" /></button>
    </div></header>
    <div className="ms-calendar-weekdays">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <span key={day}>{t(day)}</span>)}</div>
    <div className="ms-calendar-grid">{days.map((date) => {
      const key = localDate(date)
      const due = tasks.filter((task) => task.deadline === key)
      return <div key={key} className={`ms-calendar-day ${date.getMonth() !== month.getMonth() ? 'outside' : ''} ${selected === key ? 'selected' : ''}`}
        onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
          event.preventDefault(); const task = tasks.find((item) => String(item.id) === event.dataTransfer.getData('text/plain'))
          if (task) onReschedule(task, key)
        }}>
        <button type="button" aria-label={t("{value0}, {value1} tasks",{value0:key,value1:due.length})} aria-pressed={selected === key} className={`ms-day-number ${key === today ? 'today' : ''}`} onClick={() => setSelected(key)}>{date.getDate()}<span className="ms-mobile-day-count">{due.length || ''}</span></button>
        <div className="ms-calendar-pills">{due.slice(0, 2).map((task) => <button key={task.id} type="button" draggable onDragStart={(event) => event.dataTransfer.setData('text/plain', String(task.id))} onClick={() => onEdit(task)} className={task.completed ? 'completed' : ''}>{task.title}</button>)}{due.length > 2 && <small>{t("+{value0} more",{value0:due.length-2})}</small>}</div>
      </div>
    })}</div>
    <div className="ms-calendar-agenda"><div className="ms-section-heading"><h3>{new Date(`${selected}T12:00:00`).toLocaleDateString(locale, { month: 'long', day: 'numeric' })}</h3><button type="button" className="ms-button" onClick={() => onCreate(selected)}><Icon name="plus" size={15} />{t("Add task")}</button></div>
      {scheduled.length ? scheduled.map((task) => <button type="button" key={task.id} className="ms-agenda-task" onClick={() => onEdit(task)}><span>{task.title}</span><span className={`ms-priority ${task.priority.toLowerCase()}`}>{task.priority}</span></button>) : <p className="ms-hint">{t("No tasks scheduled for this day.")}</p>}
      {tasks.some((task) => !task.deadline) && <p className="ms-hint">{t("{value0} tasks have no deadline and appear in List and Board.",{value0:tasks.filter(task=>!task.deadline).length})}</p>}
    </div>
  </section>
}
