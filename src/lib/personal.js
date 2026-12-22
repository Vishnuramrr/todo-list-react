import { requireDate } from './habits.js'
import { localDate } from './tasks.js'

export const focusDefaults = { focusMinutes:25, shortMinutes:5, longMinutes:15, targetMinutes:120 }
export const moods = ['great','good','okay','low','hard']
// Display labels stay separate from persisted mood keys for existing entries.
export const moodLabels = { great: 'Excellent', good: 'Satisfactory', okay: 'Average', low: 'Below Average', hard: 'Challenging' }
export function focusSettings(input) {
  const result={}
  for(const [key,max] of [['focusMinutes',180],['shortMinutes',60],['longMinutes',120],['targetMinutes',1440]]) {
    const value=Number(input?.[key])
    if(!Number.isInteger(value) || value<1 || value>max)throw new Error(`${key.replace('Minutes','')} must be a whole number from 1 to ${max} minutes.`)
    result[key]=value
  }
  return result
}
export function journalValues(input) {
  requireDate(input.date)
  if(typeof input.title!=='string' || input.title.trim().length>200)throw new Error('Use a journal title of 200 characters or fewer.')
  if(typeof input.content!=='string' || !input.content.trim() || input.content.length>50000)throw new Error('Write an entry containing 1–50,000 characters.')
  if(input.mood!=='' && !moods.includes(input.mood))throw new Error('Choose a listed mood or leave it unset.')
  return {title:input.title.trim() || 'Daily reflection',content:input.content,date:input.date,mood:input.mood}
}
export function remainingFocus(state, now=Date.now()) {
  if(!state)return 0
  return state.status==='running'?Math.max(0,Math.min(state.durationMs,state.deadline-now)):state.remainingMs
}
export function formatFocus(ms) {
  const seconds=Math.ceil(Math.max(0,ms)/1000)
  return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`
}
export function focusSummary(sessions,today=localDate()) {
  const rows=sessions.filter(row=>row.mode==='focus' && !row.recovered && row.date===today)
  return {completed:rows.filter(row=>row.outcome==='completed').length,minutes:Math.floor(rows.reduce((total,row)=>total+row.elapsedMs,0)/60000)}
}
