import { habitReminderTimes } from './habitReminders.js'
import { habitDayStatus,isHabitScheduled,validateHabit,habitReminder } from './habits.js'
import { taskIdentities } from './progress.js'
import { localDate } from './tasks.js'
import { calendarReminder } from './calendar.js'

export const notificationDefaults={enabled:false,browser:false,previews:false,tasks:true,habits:true,events:true,focus:true,time:'09:00',leadMinutes:15}
export function notificationValues(input){for(const field of ['enabled','browser','previews','tasks','habits','events','focus'])if(typeof input[field]!=='boolean')throw new Error('Use valid notification preferences.');if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.time) || ![0,15,30,60].includes(Number(input.leadMinutes)))throw new Error('Choose a valid reminder time and event lead time.');return Object.fromEntries([...['enabled','browser','previews','tasks','habits','events','focus'].map(key=>[key,input[key]]),['time',input.time],['leadMinutes',Number(input.leadMinutes)]])}
export function sameReminder(a,b){
  const legacyHabit=a.kind==='habit'&&b.kind==='habit'&&a.at===b.at&&[a,b].some(row=>/^\d{4}-\d{2}-\d{2}$/.test(row.occurrence))
  return a.kind===b.kind && (a.occurrence===b.occurrence||legacyHabit) && a.sourceIds.some(id=>b.sourceIds.includes(id))
}
export function habitReminderCandidates(source,now=Date.now()) {
  const today=localDate(new Date(now)),rows=[]
  for(const raw of source.habits){try{
    if(raw.localMeta?.archived)continue
    const reminder=habitReminder(raw.reminder)
    if(!reminder)continue
    const habit=validateHabit(raw,today),status=habitDayStatus(habit,source.completions[habit.id]||[],today)
    // When returning late, surface only the latest due slot instead of a burst of missed alerts.
    const due=habitReminderTimes(reminder,status.target).map(time=>({time,at:new Date(`${today}T${time}:00`).getTime()})).filter(slot=>slot.at<=now && slot.at>=Date.parse(reminder.enabledAt)).at(-1)
    if(due && isHabitScheduled(habit,today) && !status.completed && !status.needsReview)
      rows.push({kind:'habit',sourceIds:[String(habit.id)],occurrence:reminder.mode?`${today}:${due.time}`:today,title:habit.name,message:`Time for your habit. ${due.time}`,at:due.at,route:'habits',habitReminder:true,browser:reminder.browser})
  }catch{/* Invalid saved habits stay preserved for review. */}}
  return rows
}
export function eventReminderCandidates(events,pref,now=Date.now()) {
  const rows=[],options=pref.values
  for(const event of events||[]){
    if(event.archived)continue
    let reminder
    try{reminder=calendarReminder(event.reminder)}catch{continue}
    if(reminder==='off'||(reminder==='inherit'||!event.reminderDelivery)&&(!options.enabled||!options.events))continue
    const at=reminder==='inherit'
      ? event.allDay?new Date(`${event.startDate}T${options.time}:00`).getTime():new Date(`${event.startDate}T${event.startTime}:00`).getTime()-options.leadMinutes*60000
      : new Date(`${event.startDate}T${event.allDay?'00:00':event.startTime}:00`).getTime()-reminder*60000
    if(!Number.isFinite(at)||at>now||at<now-86400000)continue
    const delivery=event.reminderDelivery
    rows.push({kind:'event',sourceIds:[String(event.id)],occurrence:`${event.startDate}:${event.allDay?'all-day':event.startTime}`,title:event.title,message:event.allDay?'All-day event starts today.':`Event starts ${event.startDate} at ${event.startTime}.`,at,route:'calendar',eventReminder:true,browser:delivery?delivery.browser===true:options.enabled&&options.events&&options.browser,previews:delivery?delivery.previews===true:options.previews})
  }
  return rows
}
export function reminderCandidates(source,pref,now=Date.now()){
  const explicitHabits=[...habitReminderCandidates(source,now),...eventReminderCandidates(source.events,pref,now)]
  if(!pref.values.enabled)return explicitHabits
  const options=pref.values,today=localDate(new Date(now)),daily=new Date(`${today}T${options.time}:00`).getTime(),since=Date.parse(pref.enabledSince),rows=[...explicitHabits],identities=taskIdentities(source)
  const add=(kind,sourceIds,occurrence,title,message,at,route)=>{if(Number.isFinite(at) && at<=now && at>=now-86400000)rows.push({kind,sourceIds,occurrence,title,message,at,route})}
  if(options.tasks && daily<=now)for(const task of source.tasks.filter(row=>!row.completed && row.deadline && row.deadline<=today))add('task',identities(task.id),`${today}:${task.deadline}`,task.title,task.deadline<today?`Overdue since ${task.deadline}`:`Task due today · ${task.deadline}`,daily,'tasks')
  if(options.habits && daily<=now)for(const raw of source.habits){if(Object.hasOwn(raw,'reminder'))continue;try{const habit=validateHabit(raw,today),status=habitDayStatus(habit,source.completions[habit.id]||[],today);if(isHabitScheduled(habit,today) && !status.completed && !status.needsReview)add('habit',[String(habit.id)],today,habit.name,'Your scheduled habit is waiting.',daily,'habits')}catch{/* Keep invalid habit records preserved for review. */}}
  if(options.focus)for(const session of source.sessions){const at=Date.parse(session.ended_at);if(!session.recovered && session.outcome==='completed' && at>=since)add('focus',[String(session.id)],String(session.id),session.mode==='focus'?'Focus session complete':'Break complete','Your saved session is ready to review.',at,'focus')}
  return rows.sort((a,b)=>b.at-a.at)
}
