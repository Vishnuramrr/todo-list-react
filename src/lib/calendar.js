import { localDate } from './tasks.js'
import { habitDayStatus, isHabitScheduled, requireDate, shiftHabitDate, validateHabit } from './habits.js'

export const calendarShift = shiftHabitDate
export function calendarDays(anchor, view) {
  requireDate(anchor)
  const date = new Date(`${anchor}T12:00:00`)
  if (!['month','week','day'].includes(view)) throw new Error('Choose a month, week or day view.')
  if (view === 'month') date.setDate(1)
  if (view !== 'day') date.setDate(date.getDate() - (date.getDay() + 6) % 7)
  const first = localDate(date)
  return Array.from({ length: view === 'month' ? 42 : view === 'week' ? 7 : 1 }, (_, index) => calendarShift(first, index))
}
export function moveCalendar(anchor, view, delta) {
  requireDate(anchor)
  if (view === 'day' || view === 'week') return calendarShift(anchor, delta * (view === 'week' ? 7 : 1))
  if (view !== 'month') throw new Error('Invalid calendar view.')
  const date = new Date(`${anchor}T12:00:00`), day = date.getDate()
  date.setDate(1); date.setMonth(date.getMonth() + delta)
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  date.setDate(Math.min(day, last))
  return localDate(date)
}
export function calendarReminder(value) {
  if (value === undefined || value === 'inherit') return 'inherit'
  if (value === 'off' || (Number.isInteger(value) && [0,15,30,60].includes(value))) return value
  throw new Error('Choose a valid event reminder.')
}
export function validateCalendarEvent(input) {
  if (!input || typeof input.title !== 'string' || !input.title.trim() || input.title.trim().length > 200) throw new Error('Event title must contain 1–200 characters.')
  requireDate(input.startDate); requireDate(input.endDate)
  if (input.endDate < input.startDate) throw new Error('Event end date must not precede its start date.')
  if (typeof input.allDay !== 'boolean') throw new Error('Choose all-day or timed event.')
  if (typeof (input.notes ?? '') !== 'string' || (input.notes || '').length > 10000) throw new Error('Event notes must be 10,000 characters or fewer.')
  const reminder = calendarReminder(input.reminder)
  if(input.reminderDelivery!==undefined && (!input.reminderDelivery||typeof input.reminderDelivery.browser!=='boolean'||typeof input.reminderDelivery.previews!=='boolean'))throw new Error('Choose valid event notification preferences.')
  if (!input.allDay) {
    if (![input.startTime,input.endTime].every(time => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))) throw new Error('Choose valid event start and end times.')
    if (`${input.endDate}T${input.endTime}` <= `${input.startDate}T${input.startTime}`) throw new Error('Event end must be after its start.')
  }
  return { title: input.title.trim(), startDate: input.startDate, endDate: input.endDate, allDay: input.allDay,
    startTime: input.allDay ? '' : input.startTime, endTime: input.allDay ? '' : input.endTime, notes: input.notes || '',
    ...(input.reminder !== undefined ? { reminder } : {}),
    ...(input.reminderDelivery!==undefined?{reminderDelivery:{browser:input.reminderDelivery.browser,previews:input.reminderDelivery.previews}}:{}) }
}
export function eventsOnDay(events, date) {
  return events.filter(event => !event.archived && event.startDate <= date && event.endDate >= date)
    .sort((a,b) => (a.allDay ? '' : a.startDate === date ? a.startTime : '').localeCompare(b.allDay ? '' : b.startDate === date ? b.startTime : '') || a.title.localeCompare(b.title))
}
export function eventOverlapPreview(draft,events){
  // Reminder settings must never remove otherwise valid occupied time.
  const valid=validateCalendarEvent({...draft,reminder:undefined}),conflicts=[];let invalidCount=0
  if(valid.allDay)return {conflicts,invalidCount}
  const start=`${valid.startDate}T${valid.startTime}`,end=`${valid.endDate}T${valid.endTime}`
  for(const event of events){
    if(event.archived||event.allDay===true||(draft.id!=null&&String(event.id)===String(draft.id)))continue
    try{
      const other=validateCalendarEvent({...event,reminder:undefined}),otherStart=`${other.startDate}T${other.startTime}`,otherEnd=`${other.endDate}T${other.endTime}`
      if(start<otherEnd&&otherStart<end)conflicts.push({id:event.id,title:other.title,start:start>otherStart?start:otherStart,end:end<otherEnd?end:otherEnd})
    }catch{invalidCount++}
  }
  return {conflicts:conflicts.sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title)),invalidCount}
}
export function timedEventSummary(events,date){
  requireDate(date)
  const ranges=[];let invalidCount=0
  for(const event of eventsOnDay(events,date)){
    if(event.allDay)continue
    try{
      const valid=validateCalendarEvent({...event,reminder:undefined}),value=time=>{const [h,m]=time.split(':').map(Number);return h*60+m}
      const start=valid.startDate<date?0:value(valid.startTime),end=valid.endDate>date?1440:value(valid.endTime)
      if(end>start)ranges.push({id:event.id,title:valid.title,start,end})
    }catch{invalidCount++}
  }
  ranges.sort((a,b)=>a.start-b.start||a.end-b.end)
  const overlaps=[],merged=[]
  for(let index=0;index<ranges.length;index++){
    const range=ranges[index],last=merged.at(-1)
    if(last&&range.start<=last.end)last.end=Math.max(last.end,range.end)
    else merged.push({start:range.start,end:range.end})
    for(let next=index+1;next<ranges.length&&ranges[next].start<range.end;next++){
      const other=ranges[next]
      overlaps.push({ids:[range.id,other.id],titles:[range.title,other.title],start:Math.max(range.start,other.start),end:Math.min(range.end,other.end)})
    }
  }
  return {eventCount:ranges.length,busyMinutes:merged.reduce((sum,row)=>sum+row.end-row.start,0),overlaps,invalidCount}
}
export function calendarEntries(date, tasks, habits, completions, events) {
  const entries = tasks.filter(task => task.deadline === date).map(task => ({ key: `task:${task.id}`, kind: 'task', title: task.title, completed: task.completed, task }))
  for (const habit of habits) {
    try {
      const valid = validateHabit(habit)
      if (isHabitScheduled(valid, date)) {
        const status = habitDayStatus(valid, completions[habit.id] || [], date)
        entries.push({ key: `habit:${habit.id}`, kind: 'habit', title: habit.name, completed: status.completed && !status.needsReview, status, habit })
      }
    } catch { /* Invalid records stay preserved and are reported by useHabits. */ }
  }
  return [...eventsOnDay(events,date).map(event => ({ key: `event:${event.id}`, kind: 'event', title: event.title, event })), ...entries]
}
