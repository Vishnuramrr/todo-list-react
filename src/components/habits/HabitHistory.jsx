import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { Dialog } from '../ui/Dialog'
import Icon from '../ui/Icon'
import { localDate } from '../../lib/tasks'
import { habitDayStatus } from '../../lib/habits'

export default function HabitHistory({ habit, rows, today, onClose }) {
  const {locale}=useLanguage()

  const {t}=useLanguage()

  const [month, setMonth] = useState(() => `${today.slice(0, 7)}-01`)
  const [selected, setSelected] = useState(today)
  const first = new Date(`${month}T12:00:00`), offset = (first.getDay() + 6) % 7
  const days = Array.from({ length: 42 }, (_, index) => { const day = new Date(first); day.setDate(1 - offset + index); return localDate(day) })
  const getStatus = (date) => { try { return habitDayStatus(habit, rows, date) } catch { return { needsReview: true, scheduled: false } } }
  const chosen = getStatus(selected)
  const move = (delta) => { const day = new Date(first); day.setMonth(day.getMonth() + delta); setMonth(localDate(day)) }
  return <Dialog title={t("History: {value0}",{value0:habit.name})} onClose={onClose}>
    <div className="ms-editor-body ms-habit-history">
      <div className="ms-section-heading"><h3>{first.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</h3><div className="ms-inline-actions"><button className="ms-icon-button" aria-label={t("Previous habit month")} onClick={() => move(-1)}>‹</button><button className="ms-button" onClick={() => { setMonth(`${today.slice(0, 7)}-01`); setSelected(today) }}>{t("Today")}</button><button className="ms-icon-button" aria-label={t("Next habit month")} onClick={() => move(1)}>›</button></div></div>
      <div className="ms-habit-calendar" aria-label={t("Habit completion calendar")}>
        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day, index) => <span className="ms-habit-day-label" key={index}>{t(day)}</span>)}
        {days.map((date) => {
          const status = getStatus(date), label = status.needsReview ? 'Needs review' : date > today ? 'Future' : status.completed ? 'Completed' : !status.scheduled ? 'Not scheduled' : status.quantity > 0 ? 'In progress' : 'Not completed'
          return <button type="button" key={date} className={`ms-habit-day ${date.slice(0, 7) !== month.slice(0, 7) ? 'outside' : ''} ${label === 'Completed' ? 'done' : ''}`} aria-label={`${date}: ${t(label)}`} aria-pressed={selected === date} aria-current={date === today ? 'date' : undefined} onClick={() => setSelected(date)}><span>{Number(date.slice(-2))}</span>{label === 'Completed' && <Icon name="check" size={12} />}</button>
        })}
      </div>
      <p className="ms-hint">{t("Highlighted days are completed. Select a day to inspect its saved progress.")}</p>
      <div className="ms-habit-history-detail" role="status"><strong>{selected}</strong><p>{chosen.needsReview?t("Saved history needs review. Records remain preserved."):chosen.completion?`${chosen.quantity} / ${chosen.target} ${chosen.unit||''} · ${t(chosen.completed?'Completed':'In progress')}`:selected>today?t("No progress recorded for this future date."):chosen.scheduled?t("No progress recorded."):t("Not scheduled.")}</p></div>
    </div>
    <footer className="ms-dialog-footer"><button className="ms-button" onClick={onClose}>{t("Close history")}</button></footer>
  </Dialog>
}
