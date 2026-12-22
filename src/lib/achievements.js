import { badges,levelProgress } from './progress.js'
import { validDate } from './tasks.js'

const groups={
  'first-task':'task','ten-tasks':'task','fifty-tasks':'task',
  'first-habit':'habit','thirty-habits':'habit','habit-streak':'streak',
  'first-focus':'focus','two-hours':'focus','level-five':'all',
}
// Presentation only. Unlock flags/targets stay governed by the existing rules.
// Dates describe ledger verification, never an inferred original completion.
export function achievementDetails(awards,now=Date.now()){
  const active=awards.filter(row=>!row.suppressed)
  return badges(awards).map(badge=>{
    const group=groups[badge.id],rows=active.filter(row=>group==='all'||row.kind===group)
    const validTime=row=>typeof row.observed_at==='string'&&validDate(row.observed_at.slice(0,10))&&Number.isFinite(Date.parse(row.observed_at))&&Date.parse(row.observed_at)<=now
    const dated=rows.every(validTime),sorted=[...rows].sort((a,b)=>(Date.parse(a.observed_at)||0)-(Date.parse(b.observed_at)||0)||String(a.key).localeCompare(String(b.key)))
    let value=badge.id==='level-five'?1:0,xp=0,verifiedAt=null
    for(const row of sorted){
      xp+=Number.isFinite(row.xp)?row.xp:0
      value=badge.id==='level-five'?levelProgress(xp).level:badge.id==='two-hours'?value+(row.minutes||0):value+1
      if(value>=badge.target){if(badge.unlocked&&dated)verifiedAt=row.observed_at;break}
    }
    const activityXp=rows.reduce((sum,row)=>sum+(Number.isFinite(row.xp)&&row.xp>0?row.xp:0),0)
    return {...badge,group,verifiedAt,activityXp,percent:Math.min(100,Math.round(Math.max(0,badge.value)/badge.target*100))}
  })
}
