import { useLanguage } from '../ui/LanguageProvider'
import Icon from '../ui/Icon'
import { taskDetails, localDate } from '../../lib/tasks'

export default function TaskCard({ task, onToggle, onEdit, onDuplicate, onDelete, onStatus, board = false }) {
  const {t,locale}=useLanguage()
  const details = taskDetails(task)
  const recurrence = task.localMeta?.recurrence || 'none'
  const overdue = !task.completed && task.deadline && task.deadline < localDate()
  return <article data-task-id={task.id} className={`task-row ms-task ${task.completed ? 'is-completed' : ''} ${board ? 'ms-board-card' : ''}`}
    draggable={board} onDragStart={(event) => { event.dataTransfer.setData('text/plain', String(task.id)); event.dataTransfer.effectAllowed = 'move' }}>
    <div className="ms-task-main">
      <input type="checkbox" checked={task.completed} onChange={() => onToggle(task.id)} aria-label={t("Mark {value0} as {value1}",{value0:task.title,value1:task.completed?t("pending"):t("completed")})} />
      <div className="ms-task-copy"><button className="ms-task-title" type="button" onClick={() => onEdit(task)}>{task.title}</button>
        <div className="ms-task-meta">
          {details.project && <span><Icon name="folder" size={12} />{details.project}</span>}
          {details.category && <span>{details.category}</span>}
          {details.subtasks.length > 0 && <span><Icon name="tasks" size={12} />{details.subtasks.filter((item) => item.completed).length}/{details.subtasks.length}</span>}
          {recurrence !== 'none' && <span><Icon name="repeat" size={12} />{t(recurrence)}</span>}
          {details.tags.slice(0, 3).map((tag) => <span className="ms-tag" key={tag}>#{tag}</span>)}
        </div>
      </div>
    </div>
    <div className="ms-task-trailing">
      <span className={`ms-priority ${task.priority.toLowerCase()}`}><span />{t(task.priority)}</span>
      {task.deadline && <span className={`ms-task-date ${overdue ? 'is-overdue' : ''}`}><Icon name="calendar" size={13} />{task.deadline === localDate() ? t('Today') : new Date(`${task.deadline}T12:00:00`).toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</span>}
      <div className="task-actions ms-task-actions">
        <button type="button" className="ms-icon-button" aria-label={t("Edit {value0}",{value0:task.title})} title={t("Edit task")} onClick={() => onEdit(task)}><Icon name="edit" size={15} /></button>
        <button type="button" className="ms-icon-button" aria-label={t("Duplicate {value0}",{value0:task.title})} title={t("Duplicate task")} onClick={() => onDuplicate(task.id)}><Icon name="copy" size={15} /></button>
        <button type="button" className="ms-icon-button ms-delete" aria-label={t("Delete {value0}",{value0:task.title})} title={t("Delete task")} onClick={() => onDelete(task)}><Icon name="trash" size={15} /></button>
      </div>
    </div>
    {board && <label className="ms-board-status"><span className="sr-only">{t("Move {value0}",{value0:task.title})}</span><select aria-label={t("Move {value0}",{value0:task.title})} value={details.status} onChange={(event) => onStatus(task.id, event.target.value)}><option value="pending">{t("To do")}</option><option value="in_progress">{t("In progress")}</option><option value="completed">{t("Done")}</option></select></label>}
  </article>
}
