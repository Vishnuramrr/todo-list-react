import { habitDayStatus,isHabitScheduled,requireDate,validateHabit } from './habits.js'
import { localDate } from './tasks.js'
import { taskIdentities } from './progress.js'

export const plannerDefaults={start:'09:00',end:'17:00',taskMinutes:25,habitMinutes:10,breakMinutes:5,respectAllDay:false}
export function validatePlanName(name){
  if(typeof name!=='string'||name.trim().length>80||/[\r\n\u0000-\u001f\u007f]/.test(name))throw new Error('Plan names must be a single line of 80 characters or fewer.')
  return name.trim()
}
export function planLabel(plan){return typeof plan.name==='string'&&plan.name.trim()?plan.name.trim():'Daily plan'}
export function copyPlan(plan,name){
  const normalized=validatePlanName(name)
  if(!normalized)throw new Error('Give the new plan a name.')
  const {id,revision,user_id,updated_at,restored,archived,...snapshot}=structuredClone(validatePlan(plan))
  return {...snapshot,id:crypto.randomUUID(),revision:null,name:normalized}
}
export function planFormState(plan){
  validatePlan(plan)
  const rows=[...plan.blocks,...plan.unplaced]
  return {options:{...plan.options,date:plan.date},selected:[...new Set(rows.map(row=>row.key))],estimates:Object.fromEntries(rows.map(row=>[row.key,row.minutes]))}
}
export function minutes(time){if(typeof time!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error('Use valid local times.');const [hour,minute]=time.split(':').map(Number);return hour*60+minute}
export function clock(value){return `${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`}
export function plannerOptions(input){requireDate(input.date);const start=minutes(input.start),end=minutes(input.end);if(end<=start||end-start>960)throw new Error('Choose a same-day planning window of up to 16 hours.');const result={date:input.date,start:input.start,end:input.end,respectAllDay:Boolean(input.respectAllDay)};for(const [key,min,max]of[['taskMinutes',5,240],['habitMinutes',5,120],['breakMinutes',0,30]]){const value=Number(input[key]);if(!Number.isInteger(value)||value<min||value>max)throw new Error(`${key} must be a whole number from ${min} to ${max}.`);result[key]=value}return result}
export function plannerCandidates(source,date){requireDate(date);const candidates=[],seen=new Set(),identities=taskIdentities(source);for(const task of source.tasks)if(!task.completed&&(!task.details?.startDate||task.details.startDate<=date)){const ids=identities(task.id);if(ids.some(id=>seen.has(id)))continue;ids.forEach(id=>seen.add(id));candidates.push({key:`task:${ids.find(id=>id.startsWith('local-'))||ids[0]}`,kind:'task',sourceIds:ids,title:task.title,priority:task.priority||'Medium',deadline:task.deadline||null,reason:task.deadline&&task.deadline<date?'Overdue':task.deadline===date?'Due today':task.deadline?'Upcoming deadline':'No deadline'})}for(const raw of source.habits){try{const habit=validateHabit(raw,date),status=habitDayStatus(habit,source.completions[habit.id]||[],date);if(isHabitScheduled(habit,date)&&!status.completed&&!status.needsReview)candidates.push({key:`habit:${habit.id}`,kind:'habit',sourceIds:[String(habit.id)],title:habit.name,reason:'Scheduled habit'})}catch{/* Invalid source records remain in their original module for review. */}}return candidates.sort((a,b)=>{const score=row=>row.kind==='habit'?2:row.deadline&&row.deadline<=date?0:3;return score(a)-score(b)||({High:0,Medium:1,Low:2}[a.priority]??1)-({High:0,Medium:1,Low:2}[b.priority]??1)||(a.deadline||'9999').localeCompare(b.deadline||'9999')||a.title.localeCompare(b.title)})}
export function plannerEvents(source,date,options){const start=minutes(options.start),end=minutes(options.end),ranges=[];for(const event of source.events.filter(row=>!row.archived&&row.startDate<=date&&row.endDate>=date)){if(event.allDay){if(options.respectAllDay)ranges.push({start,end,titles:[event.title]});continue}const a=event.startDate<date?0:minutes(event.startTime),b=event.endDate>date?1440:minutes(event.endTime);if(b>start&&a<end)ranges.push({start:Math.max(start,a),end:Math.min(end,b),titles:[event.title]})}ranges.sort((a,b)=>a.start-b.start);const merged=[];for(const range of ranges){const last=merged.at(-1);if(last&&range.start<=last.end){last.end=Math.max(last.end,range.end);last.titles=[...new Set([...last.titles,...range.titles])]}else merged.push({...range})}return merged}
export function eventSignature(source,date){return JSON.stringify(source.events.filter(row=>!row.archived&&row.startDate<=date&&row.endDate>=date).map(row=>[row.id,row.startDate,row.endDate,row.startTime,row.endTime,row.allDay]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))))}
export function plannerFreeSlots(source,date,input){
  const options=plannerOptions({...plannerDefaults,...input,date})
  const start=minutes(options.start),end=minutes(options.end),fixed=plannerEvents(source,date,options),slots=[]
  let cursor=start
  for(const range of fixed){if(range.start>cursor)slots.push({start:cursor,end:range.start});cursor=Math.max(cursor,range.end)}
  if(cursor<end)slots.push({start:cursor,end})
  const availableMinutes=slots.reduce((sum,row)=>sum+row.end-row.start,0)
  return {slots,availableMinutes,busyMinutes:end-start-availableMinutes,largestGap:Math.max(0,...slots.map(row=>row.end-row.start))}
}
export function plannerCapacity(source,input,selectedKeys,estimates={}){
  const options=plannerOptions(input),windowMinutes=minutes(options.end)-minutes(options.start)
  const busyMinutes=plannerEvents(source,options.date,options).reduce((sum,row)=>sum+row.end-row.start,0)
  const selected=plannerCandidates(source,options.date).filter(row=>selectedKeys.includes(row.key))
  const workMinutes=selected.reduce((sum,row)=>{const value=Number(estimates[row.key]??(row.kind==='task'?options.taskMinutes:options.habitMinutes));if(!Number.isInteger(value)||value<5||value>240)throw new Error('Each time estimate must be a whole number from 5 to 240 minutes.');return sum+value},0)
  return {windowMinutes,busyMinutes,availableMinutes:windowMinutes-busyMinutes,workMinutes,selectedCount:selected.length}
}
export function refreshPlanCalendar(plan,source){
  return validatePlan({...plan,fixed:plannerEvents(source,plan.date,plan.options),eventSignature:eventSignature(source,plan.date)})
}
export function planValidationMessage(plan,source){
  try{refreshPlanCalendar(plan,source);return ''}catch(error){return error.message}
}
export function reviewReflowPlan(proposal,source){
  if(proposal.eventSignature!==eventSignature(source,proposal.date))throw new Error('Calendar events changed since this preview. Refresh the preview before applying it.')
  return refreshPlanCalendar(proposal,source)
}
function placeWork(rows,fixed,options,locked=[]){
  const start=minutes(options.start),end=minutes(options.end),occupied=fixed.map(row=>({...row})),blocks=[],unplaced=[]
  for(const block of locked)occupied.push({start:Math.max(start,block.start-options.breakMinutes),end:Math.min(end,block.end+options.breakMinutes)})
  for(const row of rows){
    if(!Number.isInteger(row.minutes)||row.minutes<5||row.minutes>240)throw new Error('Each time estimate must be a whole number from 5 to 240 minutes.')
    const {start:oldStart,end:oldEnd,...work}=row
    let cursor=start
    for(const range of [...occupied].sort((a,b)=>a.start-b.start)){if(cursor+work.minutes<=range.start)break;cursor=Math.max(cursor,range.end)}
    if(cursor+work.minutes>end){unplaced.push(work);continue}
    blocks.push({...work,start:cursor,end:cursor+work.minutes})
    // Reserve breaks on both sides: later items may fill an earlier short gap.
    occupied.push({start:Math.max(start,cursor-options.breakMinutes),end:Math.min(end,cursor+work.minutes+options.breakMinutes)})
  }
  return {blocks,unplaced}
}
export function generatePlan(source,input,selectedKeys,estimates={},today=localDate()){
  const options=plannerOptions(input);if(options.date<today)throw new Error('Choose today or a future date to generate a new plan.')
  const rows=plannerCandidates(source,options.date).filter(row=>selectedKeys.includes(row.key)).map(row=>({...row,minutes:Number(estimates[row.key]??(row.kind==='task'?options.taskMinutes:options.habitMinutes))}))
  const fixed=plannerEvents(source,options.date,options)
  return {date:options.date,options,...placeWork(rows,fixed,options),fixed,eventSignature:eventSignature(source,options.date),generated_at:new Date().toISOString(),engine:'local-rules-v1'}
}
export function reflowPlan(plan,source,today=localDate()){
  const base=validatePlan({...plan,blocks:[],fixed:[],unplaced:[]})
  if(base.date<today)throw new Error('Historical plans remain snapshots. Choose today or a future plan to rearrange.')
  if(!Array.isArray(plan.blocks)||!Array.isArray(plan.unplaced))throw new Error('This plan needs review before rearranging.')
  const rows=[...plan.blocks,...plan.unplaced],seen=new Set()
  for(const row of rows){
    if(typeof row.key!=='string'||seen.has(row.key)||!['task','habit'].includes(row.kind)||typeof row.title!=='string'||!Array.isArray(row.sourceIds)||!row.sourceIds.length||row.sourceIds.some(id=>typeof id!=='string'))throw new Error('Plan work records need review before rearranging.')
    if(row.locked!==undefined&&typeof row.locked!=='boolean')throw new Error('Plan time locks need review before rearranging.')
    seen.add(row.key)
  }
  const fixed=plannerEvents(source,base.date,base.options)
  if(plan.unplaced.some(row=>row.locked))throw new Error('An unplaced item cannot keep a time. Review that item before rearranging.')
  const locked=plan.blocks.filter(row=>row.locked)
  try{validatePlan({...base,blocks:locked,fixed})}catch(error){throw new Error(`A locked block needs attention. Adjust or unlock it before rearranging. ${error.message}`)}
  const lockedKeys=new Set(locked.map(row=>row.key)),placed=placeWork(rows.filter(row=>!lockedKeys.has(row.key)),fixed,base.options,locked)
  const byKey=new Map([...locked,...placed.blocks].map(row=>[row.key,row]))
  return validatePlan({...base,blocks:rows.filter(row=>byKey.has(row.key)).map(row=>({...byKey.get(row.key)})),unplaced:placed.unplaced,fixed,eventSignature:eventSignature(source,base.date),generated_at:new Date().toISOString()})
}
export function unplacePlanBlock(plan,key,today=localDate()){
  requireDate(plan.date);if(plan.date<today)throw new Error('Historical plans remain snapshots. Choose today or a future plan.')
  if(!Array.isArray(plan.blocks)||!Array.isArray(plan.unplaced))throw new Error('This plan needs review before moving work.')
  const next=structuredClone(plan),matches=next.blocks.filter(row=>row.key===key),block=matches[0]
  if(matches.length!==1||next.unplaced.some(row=>row.key===key))throw new Error('This work item is unavailable, duplicated or already unplaced.')
  if(block.locked)throw new Error('Unlock this block before moving it out of the schedule.')
  const {start,end,locked,...work}=block
  return {...next,blocks:next.blocks.filter(row=>row.key!==key),unplaced:[...next.unplaced,work]}
}
export function placeUnplannedWork(plan,key,source,today=localDate()){
  if(plan.date<today)throw new Error('Historical plans remain snapshots. Choose today or a future plan.')
  const current=refreshPlanCalendar(structuredClone(plan),source),matches=current.unplaced.filter(row=>row.key===key),work=matches[0]
  if(matches.length!==1||current.blocks.some(row=>row.key===key))throw new Error('This unplaced work is unavailable or duplicated.')
  const result=placeWork([work],current.fixed,current.options,current.blocks)
  if(!result.blocks.length)throw new Error('No gap fits this estimate and required breaks. Shorten the estimate, free a block or review a rearrangement.')
  return validatePlan({...current,blocks:[...current.blocks,...result.blocks],unplaced:current.unplaced.filter(row=>row.key!==key)})
}
export function validatePlan(plan){requireDate(plan.date);if(plan.name!==undefined)validatePlanName(plan.name);const options=plannerOptions({...plan.options,date:plan.date}),start=minutes(options.start),end=minutes(options.end);if(!Array.isArray(plan.blocks)||plan.blocks.length>150||!Array.isArray(plan.fixed)||!Array.isArray(plan.unplaced)||plan.fixed.some(range=>!Number.isInteger(range.start)||!Number.isInteger(range.end)||range.start<start||range.end>end||range.end<=range.start||!Array.isArray(range.titles)))throw new Error('Saved plan has invalid blocks.');if(plan.unplaced.some(row=>!Number.isInteger(row.minutes)||row.minutes<5||row.minutes>240))throw new Error('Each unplaced estimate must be a whole number from 5 to 240 minutes.');const ordered=[...plan.blocks].sort((a,b)=>a.start-b.start);for(const [index,block]of ordered.entries()){if(block.locked!==undefined&&typeof block.locked!=='boolean')throw new Error('Plan time locks must be enabled or disabled.');if(!Number.isInteger(block.minutes)||block.minutes<5||block.minutes>240)throw new Error('Each planned duration must be a whole number from 5 to 240 minutes.');if(!['task','habit'].includes(block.kind)||typeof block.title!=='string'||!Array.isArray(block.sourceIds)||block.sourceIds.some(id=>typeof id!=='string')||!Number.isInteger(block.start)||!Number.isInteger(block.end)||block.start<start||block.end>end||block.end<=block.start||block.minutes!==block.end-block.start)throw new Error('Plan blocks must stay inside the planning window.');if(index&&ordered[index-1].end+options.breakMinutes>block.start)throw new Error('Plan blocks overlap or leave too little break time.');if(plan.fixed.some(range=>range.start<block.end&&range.end>block.start))throw new Error('A plan block overlaps a calendar event.')}return {...plan,options,...(plan.name!==undefined?{name:validatePlanName(plan.name)}:{})}}
export function findPlannedTask(block,source){const identities=taskIdentities(source);return source.tasks.find(row=>identities(row.id).some(id=>block.sourceIds.includes(id)))}
export function planWarnings(plan,source){const warnings=[];if(plan.eventSignature!==eventSignature(source,plan.date))warnings.push('Calendar events changed since this plan was generated. Review or regenerate before using it.');for(const block of plan.blocks){if(block.kind==='task'){const task=findPlannedTask(block,source);if(!task)warnings.push(`${block.title}: task is currently unavailable.`);else if(task.completed)warnings.push(`${block.title}: task is now completed.`);else if(task.details?.startDate>plan.date||(task.deadline||null)!==block.deadline)warnings.push(`${block.title}: task dates changed.`)}else{const habit=source.habits.find(row=>String(row.id)===block.sourceIds[0]);try{if(!habit||!isHabitScheduled(habit,plan.date)||habitDayStatus(habit,source.completions[habit.id]||[],plan.date).completed)warnings.push(`${block.title}: habit schedule or progress changed.`)}catch{warnings.push(`${block.title}: habit needs review.`)}}}return warnings}
