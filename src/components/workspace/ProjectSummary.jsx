import { useLanguage } from '../ui/LanguageProvider'
import { localDate } from '../../lib/tasks'
import { projectRecentActivity,projectStatusLabel } from '../../lib/workspace'
import Icon from '../ui/Icon'

export function ProjectSummary({project,progress}){
  const {t,locale}=useLanguage()
  const date=value=>value?new Date(`${value}T12:00:00`).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'}):t('Not set')
  const overdue=project.status!=='done'&&project.deadline&&project.deadline<localDate()
  return <section className="ms-project-summary" aria-label={t('Project overview')}>
    <div className="ms-project-dates"><span className={`ms-project-status ${project.status}`}>{t(projectStatusLabel(project.status))}</span><span><Icon name="calendar" size={14}/>{t('Start date')}: {date(project.startDate)}</span><span className={overdue?'ms-project-overdue':''}>{t('Deadline')}: {date(project.deadline)}{overdue&&` · ${t('Overdue')}`}</span></div>
    <dl className="ms-project-stats">{[['Total tasks',progress.total],['Completed tasks',progress.completed],['Pending tasks',progress.total-progress.completed]].map(([label,value])=><div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>
    <div className="ms-project-progress-label"><strong>{t('Project progress')}</strong><span>{progress.percent}%</span></div><progress max="100" value={progress.percent} aria-label={t('{value0} project progress',{value0:project.name})}/>
  </section>
}

export function ProjectActivity({project,files,tasks}){
  const {t,locale}=useLanguage(),rows=projectRecentActivity(project,files,tasks)
  return <section className="ms-project-activity" aria-label={t('Recent project activity')}><h3>{t('Recent project activity')}</h3>{!rows.length?<p className="ms-hint">{t('No dated activity available.')}</p>:<ul>{rows.map(row=><li key={row.key}><span className="ms-project-activity-icon"><Icon name={row.key.startsWith('task:')?'check':row.key.startsWith('file:')?'folder':'edit'} size={14}/></span><div><strong>{t(row.label)}</strong>{row.title&&<span>{row.title}</span>}</div><time dateTime={row.at}>{new Date(row.at).toLocaleString(locale,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</time></li>)}</ul>}</section>
}
