import { analyticsReport,dated } from './progress.js'
import { requireDate,shiftHabitDate } from './habits.js'
import { projectTasks,projectValues } from './workspace.js'

export function taskReview(owner,snapshot,date,at=new Date().toISOString()){
  requireDate(date)
  const tasks=snapshot.tasks.filter(row=>!row.localMeta?.archived),pending=tasks.filter(row=>!row.completed)
  return {user_id:owner,date,at,total:tasks.length,pending:pending.length,overdue:pending.filter(row=>row.deadline&&row.deadline<date).length}
}
export function validTaskReview(row,owner){
  try{requireDate(row.date)}catch{return false}
  return row.user_id===owner&&typeof row.at==='string'&&Number.isFinite(Date.parse(row.at))&&['total','pending','overdue'].every(key=>Number.isInteger(row[key])&&row[key]>=0)&&row.overdue<=row.pending&&row.pending<=row.total
}
export function taskReviewHistory(owner,backups){
  const byDate=new Map()
  for(const backup of backups)for(const row of Array.isArray(backup.observations)?backup.observations:[]){
    if(!validTaskReview(row,owner))continue
    const previous=byDate.get(row.date)
    if(!previous||Date.parse(row.at)>=Date.parse(previous.at))byDate.set(row.date,row)
  }
  return [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date))
}
export function insightsReport(snapshot,awards,projects,history,days,end,today){
  requireDate(end);requireDate(today)
  if(end>today)throw new Error('Report end date cannot be in the future.')
  const report=analyticsReport(snapshot,awards,days,end),previous=analyticsReport(snapshot,awards,days,shiftHabitDate(report.from,-1))
  const comparison=['tasks','completedHabits','focusMinutes'].map(key=>({key,current:report.totals[key],previous:previous.totals[key],change:report.totals[key]-previous.totals[key],percent:previous.totals[key]?Math.round((report.totals[key]-previous.totals[key])/previous.totals[key]*100):null}))
  const current=taskReview('',snapshot,today)
  let projectIssues=0
  const projectRows=projects.filter(row=>!row.archived).flatMap(project=>{
    try{projectValues(project)}catch{projectIssues++;return []}
    const linked=projectTasks(project,snapshot.tasks.filter(row=>!row.localMeta?.archived),snapshot.aliases)
    const focus=snapshot.sessions.filter(row=>!row.recovered&&row.mode==='focus'&&['completed','stopped'].includes(row.outcome)&&row.context?.project?.id===project.id&&Number.isFinite(row.elapsedMs)&&row.elapsedMs>=0&&row.elapsedMs<=row.plannedMs&&dated(row.ended_at,today)>=report.from&&dated(row.ended_at,today)<=end)
    return [{id:project.id,name:project.name,status:project.status,deadline:project.deadline||null,total:linked.total,completed:linked.completed,pending:linked.total-linked.completed,percent:linked.percent,missing:linked.missing,focusMinutes:Math.floor(focus.reduce((sum,row)=>sum+row.elapsedMs,0)/60000)}]
  })
  return {...report,format:2,backlog:{total:current.total,completed:current.total-current.pending,pending:current.pending,overdue:current.overdue},asOf:today,comparison:{from:previous.from,to:previous.to,metrics:comparison},projects:projectRows,projectIssues,overdueHistory:history.filter(row=>row.date>=report.from&&row.date<=end)}
}
