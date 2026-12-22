const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const validTime = value => typeof value === 'string' && clock.test(value)
const minutes = value => Number(value.slice(0,2))*60+Number(value.slice(3))
const format = value => `${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`

// Legacy single-time reminders remain readable without rewriting stored habits.
export function habitReminder(input) {
  if(input == null)return null
  if(typeof input!=='object' || typeof input.browser!=='boolean' || typeof input.enabledAt!=='string' || !Number.isFinite(Date.parse(input.enabledAt)))throw new Error('Choose a valid habit reminder time.')
  const common={browser:input.browser,enabledAt:input.enabledAt}
  if(input.mode===undefined){if(!validTime(input.time))throw new Error('Choose a valid habit reminder time.');return {...common,time:input.time}}
  if(input.mode==='automatic'||input.mode==='interval'){
    if(!validTime(input.startTime)||!validTime(input.endTime)||minutes(input.endTime)<=minutes(input.startTime))throw new Error('End time must be after start time on the same day.')
    if(input.mode==='interval'&&(!Number.isInteger(input.intervalMinutes)||input.intervalMinutes<60||input.intervalMinutes>1440||input.intervalMinutes%60!==0))throw new Error('Choose a whole-number interval from 1 to 24 hours.')
    return {...common,mode:input.mode,startTime:input.startTime,endTime:input.endTime,...(input.mode==='interval'?{intervalMinutes:input.intervalMinutes}:{})}
  }
  if(input.mode==='manual'){
    if(!Array.isArray(input.times)||!input.times.length||input.times.length>1440||input.times.some(time=>!validTime(time)))throw new Error('Add valid manual reminder times.')
    if(new Set(input.times).size!==input.times.length)throw new Error('Each manual reminder time must be different.')
    return {...common,mode:'manual',times:[...input.times].sort()}
  }
  throw new Error('Choose automatic, fixed interval or custom reminders.')
}
export function habitReminderTimes(input,target=1) {
  const reminder=habitReminder(input)
  if(!reminder)return []
  if(!reminder.mode)return [reminder.time]
  if(reminder.mode==='manual')return reminder.times
  const count=Number(target),start=minutes(reminder.startTime),span=minutes(reminder.endTime)-start
  if(reminder.mode==='interval'){
    if(!Number.isInteger(count)||count<1||count>1000000000)throw new Error('Fixed interval reminders need a whole-number daily target.')
    const slots=Math.min(count,Math.ceil(span/reminder.intervalMinutes))
    return Array.from({length:slots},(_,index)=>format(start+index*reminder.intervalMinutes))
  }
  if(!Number.isInteger(count)||count<1||count>span)throw new Error('Automatic reminders need a whole-number daily target and at least one minute per reminder.')
  return Array.from({length:count},(_,index)=>format(start+Math.floor(span*index/count)))
}
export function editableHabitReminder(input,target=1) {
  const reminder=habitReminder(input)
  if(reminder?.mode==='automatic')return {mode:'manual',times:habitReminderTimes(reminder,target),browser:reminder.browser,enabledAt:reminder.enabledAt}
  return reminder&&!reminder.mode?{mode:'manual',times:[reminder.time],browser:reminder.browser,enabledAt:reminder.enabledAt}:reminder
}
