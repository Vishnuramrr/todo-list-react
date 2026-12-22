import { completionDate, completionStatus, habitDayStatus, habitStreaks, isHabitScheduled, requireDate, shiftHabitDate, validateHabit } from './habits.js'
import { localDate, validDate } from './tasks.js'

export const xpRules={task:20,habit:10,focusPerMinute:2,focusCap:120}
export function dated(value,today){if(typeof value!=='string' || !validDate(value.slice(0,10)))return null;if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value<=today?value:null;const time=Date.parse(value);if(!Number.isFinite(time))return null;const day=localDate(new Date(time));return day<=today?day:null}
export function levelProgress(xp){const total=Math.max(0,Number.isFinite(xp)?xp:0),level=Math.floor(Math.sqrt(total/100))+1,from=100*(level-1)**2,to=100*level**2;return {level,from,to,remaining:to-total,percent:Math.min(99,Math.round((total-from)/(to-from)*100))}}
export function taskIdentities(snapshot){
  const graph=new Map(),link=(a,b)=>{a=String(a);b=String(b);if(!graph.has(a))graph.set(a,new Set());if(!graph.has(b))graph.set(b,new Set());graph.get(a).add(b);graph.get(b).add(a)}
  for(const [a,b] of snapshot.aliases)link(a,b)
  for(const task of snapshot.tasks){link(task.id,task.id);if(task.localMeta?.remoteId!=null)link(task.id,task.localMeta.remoteId)}
  return id=>{const result=new Set(),pending=[String(id)];while(pending.length){const value=pending.pop();if(result.has(value))continue;result.add(value);for(const next of graph.get(value)||[])pending.push(next)}return [...result].sort()}
}
export function observations(snapshot,today=localDate()){
  requireDate(today)
  const rows=[],issues=[],identities=taskIdentities(snapshot),recovered=new Set(snapshot.recoveredTasks.map(String))
  for(const task of snapshot.tasks){
    const ids=identities(task.id)
    if(task.completed!==true || ids.some(id=>recovered.has(id)))continue
    rows.push({kind:'task',identities:ids,date:dated(task.details?.completedAt,today),xp:xpRules.task,label:'Task completed'})
  }
  for(const event of snapshot.activity || []){
    if(event.task_id==null || !['Completed','Created'].includes(event.action) || event.completed!==true)continue
    const ids=identities(event.task_id),date=dated(event.created_at,today)
    if(date && !ids.some(id=>recovered.has(id)))rows.push({kind:'task',identities:ids,date,xp:xpRules.task,label:'Task completed'})
  }
  for(const raw of snapshot.habits){
    let habit
    try{habit=validateHabit(raw,today)}catch{issues.push('A saved habit has invalid scheduling data and was excluded.');continue}
    const all=snapshot.completions.filter(row=>String(row.habit_id)===String(habit.id)),groups=new Map()
    for(const row of all){const date=completionDate(row);if(!date || date>today || row.localMeta?.restoredFrom)continue;groups.set(date,[...(groups.get(date)||[]),row])}
    for(const [date,records] of groups){
      if(records.filter(row=>!row.localMeta?.archived).length>1){issues.push('Duplicate habit history needs review; no new reward was inferred.');continue}
      try{if(isHabitScheduled(habit,date) && records.some(row=>completionStatus(habit,row,date).completed))rows.push({kind:'habit',identities:[`${habit.id}:${date}`],date,xp:xpRules.habit,label:'Habit occurrence completed'})}catch{issues.push('Invalid habit quantity history was excluded.')}
    }
    if(!habit.localMeta?.restoredFrom){
      const eligible=all.filter(row=>!row.localMeta?.restoredFrom)
      try{const best=habitStreaks(habit,eligible,today).bestStreak;for(const [days,xp] of [[7,75],[30,300]])if(best>=days)rows.push({kind:'streak',identities:[`${habit.id}:${days}`],date:null,xp,label:`${days}-occurrence habit streak`})}catch{issues.push('A habit streak could not be verified.')}
    }
  }
  for(const session of snapshot.sessions){
    if(session.recovered || session.mode!=='focus' || session.outcome!=='completed')continue
    const date=dated(session.ended_at,today),minutes=Math.floor(session.elapsedMs/60000)
    if(!date || !Number.isFinite(session.plannedMs) || session.plannedMs<60000 || session.elapsedMs!==session.plannedMs || minutes<1){issues.push('An invalid or future-dated focus record was excluded.');continue}
    rows.push({kind:'focus',identities:[String(session.id)],date,xp:Math.min(xpRules.focusCap,minutes*xpRules.focusPerMinute),minutes,label:'Focus session completed'})
  }
  rows.sort((a,b)=>(a.date || '9999-12-31').localeCompare(b.date || '9999-12-31'))
  return {rows,issues:[...new Set(issues)]}
}
export function progressTotals(awards){
  const active=awards.filter(row=>!row.suppressed),base=active.filter(row=>['task','habit','focus'].includes(row.kind))
  return {xp:active.reduce((sum,row)=>sum+row.xp,0),tasks:base.filter(row=>row.kind==='task').length,habits:base.filter(row=>row.kind==='habit').length,focus:base.filter(row=>row.kind==='focus').length,focusMinutes:base.filter(row=>row.kind==='focus').reduce((sum,row)=>sum+(row.minutes||0),0),streaks:active.filter(row=>row.kind==='streak').length,undated:base.filter(row=>!row.date).length}
}
export const challengeRules=[{id:'tasks',title:'Three small wins',description:'Complete 3 distinct tasks in one day.',target:3,xp:30},{id:'habits',title:'Keep your rhythm',description:'Complete 3 habit occurrences in one day.',target:3,xp:20},{id:'focus',title:'Make room for focus',description:'Finish 25 minutes of focus sessions in one day.',target:25,xp:25}]
export function dayChallenges(awards,date){const rows=awards.filter(row=>!row.suppressed && row.date===date);return challengeRules.map(rule=>({...rule,value:rule.id==='tasks'?rows.filter(row=>row.kind==='task').length:rule.id==='habits'?rows.filter(row=>row.kind==='habit').length:rows.filter(row=>row.kind==='focus').reduce((sum,row)=>sum+(row.minutes||0),0)}))}
export function badges(awards){const totals=progressTotals(awards);return [
  ['first-task','First step','Complete a task.',totals.tasks,1,'tasks'],['ten-tasks','Finding momentum','Complete 10 distinct tasks.',totals.tasks,10,'tasks'],['fifty-tasks','Making space','Complete 50 distinct tasks.',totals.tasks,50,'tasks'],
  ['first-habit','A new rhythm','Complete a habit occurrence.',totals.habits,1,'repeat'],['thirty-habits','Consistency counts','Complete 30 habit occurrences.',totals.habits,30,'repeat'],['habit-streak','Keep showing up','Verify a 7-occurrence habit streak.',totals.streaks,1,'repeat'],
  ['first-focus','Room to think','Complete a focus session.',totals.focus,1,'clock'],['two-hours','Deep work','Complete 120 focus minutes.',totals.focusMinutes,120,'clock'],['level-five','Growing your space','Reach level 5.',levelProgress(totals.xp).level,5,'award']
].map(([id,title,description,value,target,icon])=>({id,title,description,value,target,icon,unlocked:value>=target}))}
export function analyticsReport(snapshot,awards,days=30,today=localDate()){
  if(![7,30,90].includes(days))throw new Error('Choose a 7, 30 or 90 day report.')
  requireDate(today)
  const from=shiftHabitDate(today,1-days),dates=Array.from({length:days},(_,index)=>shiftHabitDate(from,index)),valid=[]
  for(const raw of snapshot.habits.filter(row=>!row.localMeta?.archived)){try{valid.push(validateHabit(raw,today))}catch{/* Already reported by observation review. */}}
  const daily=dates.map(date=>{
    const rewards=awards.filter(row=>!row.suppressed && row.date===date),sessions=snapshot.sessions.filter(row=>!row.recovered && row.mode==='focus' && dated(row.ended_at,today)===date && Number.isFinite(row.elapsedMs) && row.elapsedMs>=0 && row.elapsedMs<=row.plannedMs)
    let scheduled=0,done=0
    for(const habit of valid){try{if(isHabitScheduled(habit,date)){scheduled++;const status=habitDayStatus(habit,snapshot.completions.filter(row=>String(row.habit_id)===String(habit.id)),date);if(status.completed && !status.needsReview)done++}}catch{/* Preserve invalid records without fabricating completion. */}}
    return {date,tasks:rewards.filter(row=>row.kind==='task').length,habitAwards:rewards.filter(row=>row.kind==='habit').length,scheduledHabits:scheduled,completedHabits:done,focusMinutes:Math.floor(sessions.reduce((sum,row)=>sum+row.elapsedMs,0)/60000),completedFocus:sessions.filter(row=>row.outcome==='completed').length,xp:rewards.reduce((sum,row)=>sum+row.xp,0)}
  })
  const totals=daily.reduce((result,row)=>{for(const key of ['tasks','scheduledHabits','completedHabits','focusMinutes','completedFocus','xp'])result[key]+=row[key];return result},{tasks:0,scheduledHabits:0,completedHabits:0,focusMinutes:0,completedFocus:0,xp:0})
  const current=snapshot.tasks.filter(task=>!task.localMeta?.archived),completed=current.filter(task=>task.completed).length
  return {format:1,from,to:today,days,daily,totals:{...totals,habitRate:totals.scheduledHabits?Math.round(totals.completedHabits/totals.scheduledHabits*100):null},backlog:{total:current.length,completed,pending:current.length-completed,overdue:current.filter(task=>!task.completed && task.deadline && task.deadline<today).length},undatedCompletions:progressTotals(awards).undated}
}
export function reportCSV(report){const fields=['date','tasks','habitAwards','scheduledHabits','completedHabits','focusMinutes','completedFocus','xp'];return [fields.join(','),...report.daily.map(row=>fields.map(key=>`"${String(row[key]).replaceAll('"','""')}"`).join(','))].join('\r\n')}
