import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { useHabits } from '../../hooks/useHabits'
import Icon from '../ui/Icon'
import { Dialog } from '../ui/Dialog'
import HabitCard from './HabitCard'
import HabitEditor from './HabitEditor'
import HabitHistory from './HabitHistory'
import './HabitsPage.css'

export default function HabitsPage({ userId }) {
  const {t}=useLanguage()

  const store = useHabits(userId)
  const [editor, setEditor] = useState(null), [history, setHistory] = useState(null), [confirm, setConfirm] = useState(null)
  const [filter, setFilter] = useState('today'), [message, setMessage] = useState(''), [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const busy = working || store.saving
  const scheduled = store.habits.filter((habit) => store.getHabitStatus(habit.id)?.scheduled)
  const completed = scheduled.filter((habit) => store.getHabitStatus(habit.id)?.completed && !store.habitIssues[habit.id]).length
  const shown = store.habits.filter((habit) => filter === 'all' || store.getHabitStatus(habit.id)?.scheduled || store.habitIssues[habit.id])
  async function run(action, text) {
    setError(''); setMessage(''); setWorking(true)
    try { const result = await action(); setMessage(text); return result } catch (failure) { setError(failure.message); throw failure } finally { setWorking(false) }
  }
  const act = (action, text) => { void run(action, text).catch(() => {}) }
  return <section className="ms-habits-page" aria-label={t("Habits")}>
    <div className="ms-page-heading"><div><span className="ms-eyebrow">{t("SMALL STEPS, LASTING CHANGE")}</span><h1>{t("Habits ")}<span className="ms-count">{store.habits.length}</span></h1><p>{t("Make a little room for the routines that matter.")}</p></div><button className="ms-button ms-primary" disabled={busy || store.loading} onClick={() => setEditor({ habit: null })}><Icon name="plus" size={16} />{t("New habit")}</button></div>
    {(error || store.error) && <div className="ms-notice ms-notice-error" role="alert"><span>{t(error||store.error)}</span><button className="ms-button" disabled={busy} onClick={() => act(store.reloadHabits, 'Habits reloaded.')}>{t("Reload habits")}</button></div>}
    {message && <p role="status" className="ms-hint">{t(message)}</p>}
    <div className="ms-habit-stats">
      <article><span>{t("Today")}</span><strong>{completed}<small> / {scheduled.length}</small></strong><p>{t("Scheduled habits completed")}</p></article>
      <article><span>{t("Daily rhythm")}</span><strong>{scheduled.length ? Math.round(completed / scheduled.length * 100) : 0}%</strong><p>{scheduled.length?t("Of today\u2019s scheduled habits"):t("No habits scheduled today")}</p></article>
      <article><span>{t("This week")}</span><strong>{store.weeklyStats.completionRate}%</strong><p>{t("{value0} of {value1} occurrences \xB7 Mon\u2013today",{value0:store.weeklyStats.completed,value1:store.weeklyStats.scheduled})}</p></article>
    </div>
    <div className="ms-section-heading ms-habit-list-heading"><h2>{t("Your rhythm")}</h2><div className="ms-status-filters" aria-label={t("Filter habits")}>{[['today','Today'],['all','All habits']].map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{t(label)}</button>)}</div></div>
    {store.loading && <p role="status">{t("Loading your habits\u2026")}</p>}
    {!store.loading && !shown.length && <div className="ms-empty"><span className="ms-empty-icon"><Icon name="repeat" size={25} /></span><h3>{store.habits.length?t("A little breathing room"):t("Start with one small habit")}</h3><p>{store.habits.length?t("No habits are scheduled for today. See all habits to explore your routines."):t("Choose a daily routine or a few days each week. Your progress starts here.")}</p><button className="ms-button" disabled={busy} onClick={() => store.habits.length ? setFilter('all') : setEditor({ habit: null })}>{store.habits.length?t("See all habits"):t("Create your first habit")}</button></div>}
    <div className="ms-habits-grid">{shown.map((habit) => <HabitCard key={habit.id} habit={habit} status={store.getHabitStatus(habit.id)} streak={store.getHabitStreak(habit.id)} today={store.today} issue={store.habitIssues[habit.id]} busy={busy || store.loading}
      onComplete={() => act(() => store.completeHabit(habit.id), 'Habit completed. A small step forward.')}
      onQuantity={(quantity) => act(() => store.updateHabitProgress(habit.id, quantity), '')}
      onAdjust={(delta) => act(() => store.adjustHabitProgress(habit.id, delta), '')}
      onUndo={() => setConfirm({ habit, undo: true })} onEdit={() => setEditor({ habit })} onDelete={() => setConfirm({ habit })} onHistory={() => setHistory(habit)} />)}</div>
    {editor && <HabitEditor habit={editor.habit} onClose={() => setEditor(null)} onSave={(draft) => run(() => editor.habit ? store.updateHabit(editor.habit.id, draft, { expectedRevision: editor.habit.revision }) : store.addHabit(draft), editor.habit ? 'Habit saved. Schedule and target changes begin on the next applicable day.' : 'Habit created on this device.')} />}
    {history && <HabitHistory habit={history} rows={store.completions[history.id] || []} today={store.today} onClose={() => setHistory(null)} />}
    {confirm && <Dialog title={confirm.undo?t("Undo today's progress?"):t("Delete habit?")} onClose={() => { if (!busy) setConfirm(null) }}><p className="ms-dialog-copy">{t("{value0} Saved records remain preserved in local history and backups.",{value0:confirm.undo?t("Reset today\u2019s progress for \u201C{value0}\u201D?",{value0:confirm.habit.name}):t("Remove \u201C{value0}\u201D from your active habits?",{value0:confirm.habit.name})})}</p><footer className="ms-dialog-footer"><button className="ms-button" disabled={busy} onClick={() => setConfirm(null)}>{t("Cancel")}</button><button className="ms-button ms-danger" disabled={busy} onClick={async () => { try { await run(() => confirm.undo ? store.undoCompletion(confirm.habit.id) : store.removeHabit(confirm.habit.id), confirm.undo ? 'Today’s progress was reset. Saved history is preserved.' : 'Habit removed. Saved records are preserved.'); setConfirm(null) } catch { /* Keep confirmation open for retry. */ } }}>{busy?t("Saving\u2026"):confirm.undo?t("Undo progress"):t("Delete habit")}</button></footer>{error && <p role="alert" className="ms-dialog-copy">{t(error)}</p>}</Dialog>}
  </section>
}
