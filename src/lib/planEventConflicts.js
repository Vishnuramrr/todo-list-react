import { validateCalendarEvent } from './calendar.js'
import { minutes,plannerOptions } from './planner.js'

// Read-only: use current events, never the fixed ranges saved in a plan snapshot.
export function planEventConflicts(plan,source){
  if(!source)return {loaded:false,conflicts:[],invalidEvents:0,invalidBlocks:0}
  const options=plannerOptions({...plan.options,date:plan.date}),ranges=[]
  let invalidEvents=0,invalidBlocks=0
  for(const row of source.events){
    if(row.archived)continue
    try{
      // Reminder metadata cannot make an occupied interval available to a plan.
      const event=validateCalendarEvent({...row,reminder:undefined})
      if(event.startDate>plan.date||event.endDate<plan.date||event.allDay&&!options.respectAllDay)continue
      const start=event.allDay||event.startDate<plan.date?0:minutes(event.startTime)
      const end=event.allDay||event.endDate>plan.date?1440:minutes(event.endTime)
      if(end>start)ranges.push({id:row.id,title:event.title,start,end})
    }catch{invalidEvents++}
  }
  const conflicts=[]
  for(const block of plan.blocks){
    if(!Number.isInteger(block.start)||!Number.isInteger(block.end)||block.start<0||block.end>1440||block.end<=block.start){invalidBlocks++;continue}
    const overlaps=ranges.filter(event=>event.start<block.end&&event.end>block.start)
      .map(event=>({...event,start:Math.max(event.start,block.start),end:Math.min(event.end,block.end)}))
      .sort((a,b)=>a.start-b.start||a.title.localeCompare(b.title))
    if(overlaps.length)conflicts.push({key:block.key,title:block.title,start:block.start,end:block.end,locked:Boolean(block.locked),overlaps})
  }
  return {loaded:true,conflicts:conflicts.sort((a,b)=>a.start-b.start||a.title.localeCompare(b.title)),invalidEvents,invalidBlocks}
}
