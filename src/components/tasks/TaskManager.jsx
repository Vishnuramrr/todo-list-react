import ViewPreferenceNotice from '../ui/ViewPreferenceNotice'
import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import Icon from '../ui/Icon'
import TaskCard from './TaskCard'
import TaskCalendar from './TaskCalendar'
import { filterTasks, taskDetails } from '../../lib/tasks'
import { useUserPreference } from '../../hooks/useUserPreference'

export default function TaskManager({ store, userId, onCreate, onEdit, onDelete, onClear, search, setSearch, initialView }) {
  const {t}=useLanguage()
  const [options, setOptions] = useState({ priority: 'All', category: 'All' })
  const [preference, setPreference, viewStatus] = useUserPreference(userId, 'tasks-view')
  const view = initialView || (preference.view === 'board' ? 'board' : 'list')
  const set = (key, value) => setOptions((current) => ({ ...current, [key]: value }))
  const tasks = filterTasks(store.tasks, { ...options, status: 'All', project: 'All', sort: 'newest', search })
  const categories = [...new Set(store.tasks.map((task) => taskDetails(task).category).filter(Boolean))]
  const cardProps = { onToggle: store.toggleTask, onEdit, onDuplicate: store.duplicateTask, onDelete, onStatus: store.setStatus }
  return <section className="ms-task-manager" aria-label={t("Task manager")}>
    <header className="ms-page-heading"><div><span className="ms-eyebrow">{t("MAKE ROOM FOR WHAT MATTERS")}</span><h1>{t(initialView === 'calendar' ? 'Task calendar' : 'My Tasks')}<span className="ms-count">{store.tasks.length}</span></h1><p>{t("Manage and track your daily activities.")}</p></div><button type="button" className="ms-button ms-primary" onClick={() => onCreate()}><Icon name="plus" />{t("New task")}</button></header>
    <ViewPreferenceNotice status={viewStatus}/>
    <div className="ms-task-toolbar"><label className="ms-search"><Icon name="search" /><input data-task-search aria-label={t("Search tasks")} placeholder={t("Search tasks, tags, projects…")} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {!initialView && <div className="ms-view-switch ms-task-view-switch" role="group" aria-label={t("Task view")}>{[['list', '📋'], ['board', '🗂️']].map(([value, emoji]) => {
        const label = t("{value0} view",{value0:t(value[0].toUpperCase()+value.slice(1))})
        return <button type="button" key={value} aria-pressed={view === value} aria-label={label} title={label} onClick={() => setPreference({ view: value })}><span className="ms-task-view-emoji" aria-hidden="true">{emoji}</span><span>{t(value[0].toUpperCase() + value.slice(1))}</span></button>
      })}</div>}
    </div>
    <div className="ms-filter-bar">
      <div className="ms-select-filters"><select aria-label={t("Filter priority")} value={options.priority} onChange={(event) => set('priority', event.target.value)}><option value="All">{t("Priority")}</option>{['High', 'Medium', 'Low'].map((priority) => <option key={priority} value={priority}>{t(priority)}</option>)}</select>
        <select aria-label={t("Filter category")} value={options.category} onChange={(event) => set('category', event.target.value)}><option value="All">{t("Category")}</option>{categories.map((value) => <option value={value} key={value}>{value}</option>)}</select>
      </div>
    </div>
    {store.loading ? <div className="ms-empty" role="status">{t("Loading your tasks…")}</div> : view === 'calendar' ? <TaskCalendar tasks={tasks} onEdit={onEdit} onCreate={onCreate} onReschedule={(task, deadline) => store.saveTask({ ...task, deadline }, task.id)} /> : !tasks.length ?
      <div className="ms-empty"><div className="ms-empty-icon"><Icon name="tasks" size={28} /></div><h3>{store.tasks.length ? t("No tasks match your filters") : t("A little space for your next big thing")}</h3><p>{store.tasks.length ? t("Try a different search or reset your filters.") : t("Create your first task. One small step is a great start.")}</p><button type="button" className="ms-button" onClick={() => { if (store.tasks.length) { setSearch(''); setOptions({ priority: 'All', category: 'All' }) } else onCreate() }}>{store.tasks.length ? t("Reset filters") : t("Create a task")}</button></div> :
      view === 'board' ? <div className="ms-board">{[['pending', 'To do'], ['in_progress', 'In progress'], ['completed', 'Done']].map(([status, label]) => {
        const column = tasks.filter((task) => taskDetails(task).status === status)
        return <section className={`ms-board-column ${status}`} key={status} aria-label={t(label)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const task = tasks.find((item) => String(item.id) === event.dataTransfer.getData('text/plain')); if (task) store.setStatus(task.id, status) }}><h3><span className="ms-status-dot" />{t(label)}<span>{column.length}</span></h3>{column.map((task) => <TaskCard key={task.id} task={task} {...cardProps} board />)}{!column.length && <p className="ms-board-empty">{t("Move a task here, or use the status menu on a card.")}</p>}</section>
      })}</div> : <div className="ms-task-list"><div className="ms-list-heading"><span>{t("TASK")}</span><span>{t("PRIORITY · DUE DATE")}</span></div>{tasks.map((task) => <TaskCard key={task.id} task={task} {...cardProps} />)}</div>}
    <footer className="ms-task-footer"><span>{t('{shown} shown · {remaining} remaining',{shown:tasks.length,remaining:store.tasks.filter(task=>!task.completed).length})}</span><button type="button" className="ms-text-button" disabled={!store.tasks.some((task) => task.completed)} onClick={onClear}>{t("Clear completed")}</button></footer>
  </section>
}
