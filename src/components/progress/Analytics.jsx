import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { reportCSV } from '../../lib/progress'
import { insightsReport } from '../../lib/insights'
import { useWorkspace } from '../../hooks/useWorkspace'
import { PeriodComparison,ProjectInsights,OverdueInsights } from './InsightPanels'

function download(content,type,name){const url=URL.createObjectURL(new Blob([content],{type})),anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export default function Analytics({data,today,userId}){
  const {t}=useLanguage()

  const workspace=useWorkspace(userId)
  const [days,setDays]=useState(30),[metric,setMetric]=useState('tasks'),[end,setEnd]=useState('')
  let report,issue=''
  try{report=insightsReport(data.snapshot,data.awards,workspace.projects,data.overdueHistory||[],days,end||today,today)}catch{issue='Choose a valid report end date, no later than today.'}
  const maximum=Math.max(1,...(report?.daily||[]).map(row=>row[metric]))
  const canExport=Boolean(report),canExportFull=canExport&&!workspace.loading&&!workspace.error
  const label=metric==='tasks'?'First recorded task completions':metric==='focusMinutes'?'Saved focus minutes':'Completed habit occurrences'
  return <><div className="ms-progress-report-controls"><label className="ms-field">{t("Report period")}<select value={days} onChange={event=>setDays(Number(event.target.value))}><option value="7">{t("Last 7 days \xB7 weekly report")}</option><option value="30">{t("Last 30 days \xB7 monthly report")}</option><option value="90">{t("Last 90 days")}</option></select></label><label className="ms-field">{t("Report end date")}<input type="date" max={today} value={end||today} onChange={event=>setEnd(event.target.value)}/></label><span className="ms-hint">{report?.from} – {report?.to}</span><div className="ms-inline-actions"><button className="ms-button" disabled={!canExport} onClick={()=>download(reportCSV(report),'text/csv',`myspace-report-${report.from}-${report.to}.csv`)}>{t("Export report CSV")}</button><button className="ms-button" disabled={!canExportFull} onClick={()=>download(JSON.stringify(report,null,2),'application/json',`myspace-report-${report.from}-${report.to}.json`)}>{t("Export report JSON")}</button></div></div>
    <p className="ms-hint">{t("CSV contains daily values. JSON also includes comparisons, projects and observed overdue counts.")}</p>
    {issue?<p className="ms-notice" role="alert">{t(issue)}</p>:<>
    <div className="ms-analytics-stats">{[['Task completions',report.totals.tasks,'Known first completions in range'],['Habit consistency',report.totals.habitRate==null?'—':`${report.totals.habitRate}%`,t('{completed} / {scheduled} current scheduled occurrences',{completed:report.totals.completedHabits,scheduled:report.totals.scheduledHabits})],['Focus minutes',report.totals.focusMinutes,t('{count} completed sessions; partial time included',{count:report.totals.completedFocus})],['Active projects',workspace.loading||workspace.error||report.projectIssues?'—':report.projects.filter(row=>row.status==='active').length,'Current project status']].map(([name,value,detail])=><article className="ms-progress-card" key={name}><span>{t(name)}</span><strong>{value}</strong><p>{t(detail)}</p></article>)}</div>
    <PeriodComparison report={report}/>
    <section className="ms-progress-card ms-progress-section"><div className="ms-section-heading"><h2>{t("Daily activity")}</h2><label className="ms-field">{t("Chart metric")}<select value={metric} onChange={event=>setMetric(event.target.value)}><option value="tasks">{t("Task completions")}</option><option value="completedHabits">{t("Habit completions")}</option><option value="focusMinutes">{t("Focus minutes")}</option></select></label></div><p className="ms-hint">{t("{value0}. Only known local dates are included.",{value0:t(label)})}</p><div className="ms-daily-chart" role="img" aria-label={t("{value0}, {value1} to {value2}. Full values are in the report table.",{value0:t(label),value1:report.from,value2:report.to})}>{report.daily.map(row=><div key={row.date} className="ms-chart-column" title={`${row.date}: ${row[metric]}`}><span style={{height:`${row[metric]/maximum*100}%`}} /></div>)}</div><div className="ms-chart-range"><span>{report.from}</span><span>{report.to}</span></div>{!report.daily.some(row=>row[metric]>0) && <p className="ms-hint">{t("No recorded activity for this metric in the selected range.")}</p>}
      <details className="ms-report-table ms-daily-report-table"><summary>{t("View report table")}</summary><div tabIndex={0} role="region" aria-label={t("Daily productivity report")}><table><thead><tr><th>{t("Date")}</th><th>{t("Tasks")}</th><th>{t("Habits")}</th><th>{t("Scheduled")}</th><th>{t("Focus min")}</th><th>{t("XP")}</th></tr></thead><tbody>{report.daily.map(row=><tr key={row.date}><th>{row.date}</th><td>{row.tasks}</td><td>{row.completedHabits}</td><td>{row.scheduledHabits}</td><td>{row.focusMinutes}</td><td>{row.xp}</td></tr>)}</tbody></table></div></details>
    </section>
    <ProjectInsights report={report} loading={workspace.loading} error={workspace.error} onRetry={()=>{void workspace.reload().catch(()=>{})}}/>
    <OverdueInsights report={report}/>
    <section className="ms-progress-card ms-progress-section"><h2>{t("Current task overview")}</h2><div className="ms-progress-backlog">{[['Completed',report.backlog.completed],['Pending',report.backlog.pending],['Overdue',report.backlog.overdue]].map(([label,value])=><p key={label}><strong>{value}</strong><span>{t(label)}</span></p>)}</div><p className="ms-hint">{t("These are current task states, independent of rewards already earned. {value0} task completions have no known original completion date and remain outside dated reports.",{value0:report.undatedCompletions})}</p></section>
    </>}
  </>
}
