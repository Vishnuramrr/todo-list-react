import { habitDayStatus,isHabitScheduled,requireDate,validateHabit } from './habits.js'
import { findPlannedTask } from './planner.js'

export function planSourceStatus(block,date,source){
  if(!source)return {state:'loading',label:'Source status loading'}
  try{
    requireDate(date)
    if(block.kind==='task'){
      const task=findPlannedTask(block,source)
      if(!task)return {state:'unavailable',label:'Task unavailable'}
      if(task.completed)return {state:'completed',label:'Task complete'}
      if(task.title!==block.title||task.details?.startDate>date||(task.deadline||null)!==(block.deadline||null))return {state:'review',label:'Review task changes'}
      return {state:'pending',label:'Task pending'}
    }
    if(block.kind==='habit'){
      const raw=source.habits.find(row=>String(row.id)===block.sourceIds[0])
      if(!raw||raw.archived||raw.localMeta?.archived)return {state:'unavailable',label:'Habit unavailable'}
      const habit=validateHabit(raw,date)
      if(!isHabitScheduled(habit,date))return {state:'review',label:'Review habit schedule'}
      const status=habitDayStatus(habit,source.completions[habit.id]||[],date)
      if(status.needsReview)return {state:'review',label:'Review habit history'}
      return status.completed?{state:'completed',label:'Habit complete'}:{state:'pending',label:'Habit pending'}
    }
    return {state:'review',label:'Review source type'}
  }catch{return {state:'review',label:'Source needs review'}}
}

export function planSourceSummary(plan,source){
  const counts={total:plan.blocks.length,completed:0,pending:0,review:0,unavailable:0,loaded:Boolean(source)}
  if(!source)return counts
  for(const block of plan.blocks){const status=planSourceStatus(block,plan.date,source);counts[status.state]++}
  return counts
}
