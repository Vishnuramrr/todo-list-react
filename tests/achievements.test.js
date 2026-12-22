import { test } from 'node:test'
import assert from 'node:assert/strict'
import { achievementDetails } from '../src/lib/achievements.js'
import { badges,progressTotals } from '../src/lib/progress.js'

const now=Date.parse('2026-11-17T12:00:00Z')
const task=index=>({key:`task-${index}`,kind:'task',xp:20,date:'2026-01-01',observed_at:`2026-11-${String(index).padStart(2,'0')}T10:00:00Z`,suppressed:false})
test('redesigned cards preserve every existing unlock flag, target and progress value without mutating rewards',()=>{
  const awards=[task(1),{key:'habit',kind:'habit',xp:10,observed_at:'2026-11-02T10:00:00Z'},{key:'suppressed',kind:'task',xp:1000,suppressed:true}],before=structuredClone(awards),totals=progressTotals(awards)
  const rows=achievementDetails(awards,now),original=badges(awards)
  for(const row of rows){const badge=original.find(item=>item.id===row.id);for(const key of ['unlocked','value','target','title','description'])assert.equal(row[key],badge[key])}
  assert.deepEqual(awards,before);assert.deepEqual(progressTotals(awards),totals)
  assert.equal(rows.find(row=>row.id==='first-task').activityXp,20)
  assert.equal(rows.find(row=>row.id==='first-task').verifiedAt,task(1).observed_at)
})
test('verification dates follow threshold crossing in recorded ledger time, not completion dates or display ordering',()=>{
  const awards=Array.from({length:10},(_,index)=>task(index+1)).reverse()
  const rows=achievementDetails(awards,now)
  assert.equal(rows.find(row=>row.id==='first-task').verifiedAt,task(1).observed_at)
  assert.equal(rows.find(row=>row.id==='ten-tasks').verifiedAt,task(10).observed_at)
  assert.equal(rows.find(row=>row.id==='fifty-tasks').verifiedAt,null)
  assert.equal(rows.find(row=>row.id==='ten-tasks').activityXp,200)
})
test('focus-minute and level milestones use existing units and XP without introducing bonus awards',()=>{
  const focus=[{key:'a',kind:'focus',xp:120,minutes:70,observed_at:'2026-11-01T10:00:00Z'},{key:'b',kind:'focus',xp:120,minutes:50,observed_at:'2026-11-02T10:00:00Z'}]
  const rows=achievementDetails(focus,now)
  assert.equal(rows.find(row=>row.id==='two-hours').verifiedAt,focus[1].observed_at)
  const xp=Array.from({length:6},(_,index)=>({key:`streak-${index}`,kind:'streak',xp:300,observed_at:task(index+1).observed_at}))
  assert.equal(achievementDetails(xp,now).find(row=>row.id==='level-five').verifiedAt,xp[5].observed_at)
  assert.equal(progressTotals(xp).xp,1800)
})
test('unknown, invalid or future verification timestamps remain unknown without relocking earned achievements',()=>{
  for(const observed_at of [undefined,'bad','2026-02-30T10:00:00Z','2027-01-01T00:00:00Z']){
    const badge=achievementDetails([{...task(1),observed_at}],now).find(row=>row.id==='first-task')
    assert.equal(badge.unlocked,true);assert.equal(badge.verifiedAt,null)
  }
  assert.equal(achievementDetails([],now).filter(row=>row.unlocked).length,0)
})
