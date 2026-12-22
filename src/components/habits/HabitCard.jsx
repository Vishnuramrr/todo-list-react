import { habitReminderTimes } from '../../lib/habitReminders'
import { useLanguage } from '../ui/LanguageProvider'
import { useEffect, useState } from 'react'
import Icon from '../ui/Icon'
import { habitRuleOn } from '../../lib/habits'
import { weekdays } from './HabitEditor'

export default function HabitCard({ habit, status, streak, issue, today, busy, onComplete, onQuantity, onAdjust, onUndo, onEdit, onDelete, onHistory }) {
  const {t}=useLanguage()

  const [quantity, setQuantity] = useState(String(status?.quantity ?? 0))
  useEffect(() => { setQuantity(String(status?.quantity ?? 0)) }, [status?.quantity, today])
  let schedule = 'Schedule needs review'
  try { const rule = habitRuleOn(habit, today); schedule = rule.frequency === 'daily' ? 'Every day' : rule.weekdays.map((day) => t(weekdays[day])).join(' · ') } catch { /* Preserve invalid legacy records for review. */ }
  let reminderTimes=[]
  try{reminderTimes=habitReminderTimes(habit.reminder,status?.target??1)}catch{/* Keep invalid settings available in the editor. */}
  const blocked = busy || status?.needsReview || !status?.scheduled || Boolean(issue)
  return <article className={`ms-habit-card ${status?.completed ? 'is-done' : ''}`} data-habit-id={habit.id}>
    <div className="ms-habit-row-identity"><span className="ms-habit-symbol"><Icon name={status?.completed ? 'check' : 'repeat'} /></span><div><h3>{habit.name}</h3><p className="ms-hint">{t(schedule)}{habit.startDate>today?t(" \xB7 Starts {value0}",{value0:habit.startDate}):''}</p>{habit.reminder&&<p className="ms-habit-reminder-label"><Icon name="bell" size={12}/>{reminderTimes.slice(0,3).join(' · ')}{reminderTimes.length>3?` +${reminderTimes.length-3}`:''}</p>}</div></div>
    {issue && <p className="ms-habit-warning" role="alert">{t("{value0} Your saved records are preserved. Review the habit details.",{value0:issue})}</p>}
    <div className="ms-habit-row-progress"><div className="ms-habit-progress-copy"><strong>{status?.completed?t("Completed today"):!status?.scheduled?t("Not scheduled today"):t("Your progress today")}</strong><span>{status?.progress || 0}%</span></div>
    <progress max="100" value={status?.progress || 0} aria-label={t("{value0} daily progress",{value0:habit.name})} />
    {status?.trackingType === 'quantity' ? <form className="ms-habit-quantity" onSubmit={(event) => { event.preventDefault(); onQuantity(quantity) }}>
      <label>{t("Progress")}<input type="number" aria-label={t("Quantity for {value0}",{value0:habit.name})} min="0" max="1000000000" step="any" required disabled={blocked} value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label><span>/ {status.target} {status.unit}</span>
      <button type="button" className="ms-button" disabled={blocked} onClick={() => onAdjust(1)}>+1</button><button type="submit" className="ms-button" disabled={blocked}>{t("Save progress")}</button>
    </form> : <button className="ms-button ms-primary ms-habit-complete" disabled={blocked || status?.completed} onClick={onComplete}><Icon name="check" size={16} />{status?.completed?t("Done for today"):t("Mark complete")}</button>}
    {status?.completion && <button type="button" className="ms-text-button" disabled={busy} onClick={onUndo}>{t("Undo today's progress")}</button>}
    </div>
    <div className="ms-habit-row-actions"><div className="ms-inline-actions">
      <button className="ms-icon-button" disabled={busy} aria-label={t("Edit {value0}",{value0:habit.name})} onClick={onEdit}><Icon name="edit" size={16} /></button>
      <button className="ms-icon-button" disabled={busy} aria-label={t("Delete {value0}",{value0:habit.name})} onClick={onDelete}><Icon name="trash" size={16} /></button>
    </div></div>
    <footer className="ms-habit-card-footer"><span><strong>{streak.currentStreak}</strong>{t(" current \xB7 ")}<strong>{streak.bestStreak}</strong>{t(" best")}<span className="ms-habit-streak-label">{t("Scheduled-day streaks")}</span></span><button className="ms-text-button" disabled={busy} onClick={onHistory}>{t("View history")}<Icon name="chevron" size={13} /></button></footer>
  </article>
}
