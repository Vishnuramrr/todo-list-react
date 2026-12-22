import CompanionWidget from '../companion/CompanionWidget'
import ViewPreferenceNotice from '../ui/ViewPreferenceNotice'
import WidgetEmptyState from './WidgetEmptyState'
import { useLanguage } from '../ui/LanguageProvider'
import { cloneElement, useEffect, useState } from 'react'
import { getTaskOverview } from '../../lib/dashboard'
import { useUserPreference } from '../../hooks/useUserPreference'
import Icon from '../ui/Icon'
import './Dashboard.css'

export default function Dashboard({ user, thought, tasks = [], activity = [], loading, onViewTasks, onCreate, onEdit, onToggle, onDraftState,companion,companionLoading,companionError,onCustomizeCompanion }) {
  const {t,locale}=useLanguage()
  const [now, setNow] = useState(() => new Date())
  const [widgets,,layoutStatus] = useUserPreference(user.id,'dashboard-widgets')
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer) }, [])
  const name = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Friend'
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'
  const overview = getTaskOverview(tasks, now)
  const stats = [
    { label: 'Tasks completed', value: overview.completed, detail: t('{count}% of all tasks',{count:overview.progress}), icon: 'check', tone: 'green' },
    { label: 'Pending tasks', value: overview.pending, detail: t('{count} due today',{count:overview.dueToday.length}), icon: 'clock', tone: 'violet' },
    { label: 'Overdue tasks', value: overview.overdue, detail: t(overview.overdue ? 'A little attention needed' : 'Everything is up to date'), icon: 'alert', tone: 'amber' },
  ]
  const panels = {
    companion:(<section className="ms-widget ms-companion-widget" aria-label={t('Companion widget')}><CompanionWidget companion={companion} name={name} now={now} loading={companionLoading} error={companionError} onCustomize={onCustomizeCompanion}/></section>),
    today: (<section className="ms-widget ms-today-widget"><div className="ms-section-heading ms-panel-heading"><h2><span className="ms-panel-icon"><Icon name="tasks" size={20}/></span>{t("Today’s tasks")}<span className="ms-count">{overview.dueToday.length}</span></h2><button type="button" className="ms-text-button" onClick={onViewTasks}>{t("View all tasks")}<Icon name="arrow" size={14} /></button></div>
        {loading ? <p role="status" className="ms-hint">{t("Loading your tasks…")}</p> : overview.dueToday.length ? <ul className="dashboard-today-list">{overview.dueToday.map((task) => <li key={task.id} data-priority={task.priority.toLowerCase()}><input type="checkbox" checked={false} aria-label={t("Complete {value0}",{value0:task.title})} onChange={() => onToggle(task.id)} /><button type="button" className="ms-task-title" onClick={() => onEdit(task)}><span>{task.title}</span><Icon name="chevron" size={14}/></button><span className={`ms-priority ${task.priority.toLowerCase()}`}><span />{t(task.priority)}</span></li>)}</ul> : <WidgetEmptyState kind="today" title={tasks.length ? t("No pending tasks due today") : t("Your day starts here")} description={tasks.length ? t("Enjoy the breathing room, or plan your next step.") : t("Add your first task and make a little progress.")}><button type="button" className="ms-text-button" onClick={() => onCreate()}>{t("Create a task")}<Icon name="plus" size={14} /></button></WidgetEmptyState>}
        <button type="button" className="ms-add-row" onClick={() => onCreate()}><Icon name="plus" size={16} />{t("Add something to your day")}</button>
      </section>),
    progress: (<section className="ms-widget ms-progress-widget"><div className="ms-section-heading"><h2>{t("Daily progress")}</h2></div><div className="ms-progress-layout"><div className="ms-progress-ring" style={{ '--progress': `${overview.dailyProgress}%` }} role="progressbar" aria-label={t("Completion of tasks scheduled today")} aria-valuenow={overview.dailyProgress} aria-valuemin={0} aria-valuemax={100}><div><strong>{overview.dailyProgress}%</strong><span>{t("of today’s tasks")}</span></div></div><dl className="ms-progress-legend"><div><dt><span className="ms-legend-dot completed"/>{t("Completed today")}</dt><dd>{overview.todayCompleted}</dd></div><div><dt><span className="ms-legend-dot pending"/>{t("Pending today")}</dt><dd>{overview.todayTasks.length-overview.todayCompleted}</dd></div></dl></div><strong className="ms-progress-caption">{t("Your pace, your progress.")}</strong><p>{overview.todayTasks.length ? t('{done} of {total} tasks scheduled today are complete.',{done:overview.todayCompleted,total:overview.todayTasks.length}) : t("Schedule a task for today to get started.")}</p></section>),
  }
  return <section className="workspace-dashboard" aria-label={t("Home overview")} aria-busy={loading}>
    <header className="ms-page-heading"><div><span className="ms-eyebrow ms-greeting-label">{t(greeting)},</span><h1>{name.split(' ')[0]}<span className="ms-greeting-spark"><Icon name="spark" size={25} /></span></h1><p data-workspace-thought><span className="ms-thought-icon"><Icon name="leaf" size={20}/></span><span>{t(thought||'Make a little room for progress today.')}</span></p></div><div className="ms-heading-actions"><span className="ms-date"><Icon name="calendar" size={16} />{now.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })}</span><button type="button" className="ms-button ms-primary" onClick={() => onCreate()}><Icon name="plus" />{t("New task")}</button></div></header>
    <ViewPreferenceNotice status={layoutStatus}/>
    <div className="dashboard-stats">{stats.map((stat) => <article className="dashboard-stat-card" data-tone={stat.tone} key={stat.label}><div className="ms-stat-heading"><span>{t(stat.label)}</span><span className={`ms-stat-icon ${stat.tone}`}><Icon name={stat.icon} size={19} /></span></div><strong>{loading ? '…' : stat.value}</strong><p>{stat.detail}</p><span className="ms-stat-watermark" aria-hidden="true"><Icon name={stat.icon} size={96}/></span></article>)}</div>
    <div className="ms-dashboard-grid">
      {(widgets.order.filter(id=>panels[id]&&widgets[id]).length?widgets.order.filter(id=>panels[id]&&widgets[id]):['today','progress']).map(id=>cloneElement(panels[id],{key:id,'data-dashboard-widget':id}))}
    </div>
  </section>
}
