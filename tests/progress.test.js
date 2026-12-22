import 'fake-indexeddb/auto'
import { beforeEach,test } from 'node:test'
import assert from 'node:assert/strict'
import { analyticsReport, badges, dayChallenges, levelProgress, observations, progressTotals, reportCSV } from '../src/lib/progress.js'
import { checkpointProgress, exportProgressBackup, progressBackups, progressDB, progressSources, refreshProgress, restoreProgressBackup } from '../src/lib/progressStore.js'
import { dbPromise, commitTaskChange, createLocalBackup, stageBackupRecovery, restorePreservedTask } from '../src/lib/db.js'
import { personalDB } from '../src/lib/personalStore.js'
import { saveLocalHabit,recordHabitProgress,undoHabitDay } from '../src/lib/habitPersistence.js'
import { localDate } from '../src/lib/tasks.js'
import { shiftHabitDate } from '../src/lib/habits.js'

const today=localDate(),instant=new Date(`${today}T12:00:00`).toISOString(),empty=()=>({tasks:[],activity:[],habits:[],completions:[],sessions:[],aliases:[],recoveredTasks:[]})
const task=(extra={})=>({id:'task-a',user_id:'alice',title:'A real task',completed:true,priority:'Medium',deadline:null,details:{completedAt:instant},...extra})
beforeEach(async()=>{for(const db of [await progressDB,await dbPromise,await personalDB])for(const name of db.objectStoreNames)await db.clear(name)})

test('levels use quadratic thresholds and award badges only from actual eligible totals',()=>{
  assert.equal(levelProgress(0).level,1);assert.equal(levelProgress(99).remaining,1);assert.equal(levelProgress(100).level,2);assert.equal(levelProgress(1600).level,5)
  assert.equal(levelProgress(399).percent,99)
  assert.equal(badges([]).filter(row=>row.unlocked).length,0)
  assert.equal(badges([{kind:'task',xp:20,suppressed:false}]).find(row=>row.id==='first-task').unlocked,true)
})
test('undated tasks remain undated; future focus and recovered history cannot earn rewards',()=>{
  const source=empty();source.tasks=[task({details:{}}),task({id:'restored'})];source.recoveredTasks=['restored']
  source.sessions=[{id:'recovered',mode:'focus',outcome:'completed',recovered:true,elapsedMs:60000,plannedMs:60000,ended_at:instant},{id:'future',mode:'focus',outcome:'completed',elapsedMs:60000,plannedMs:60000,ended_at:'2099-01-01T12:00:00Z'}]
  const result=observations(source,today)
  assert.equal(result.rows.length,1);assert.equal(result.rows[0].date,null);assert.equal(result.issues.length,1)
})
test('habit quantity snapshots, duplicate history, real streaks and recovered copies are handled conservatively',()=>{
  const source=empty(),habit={id:'habit',user_id:'alice',name:'Read',frequency:'daily',startDate:today,trackingType:'quantity',targetQuantity:5}
  source.habits=[habit];source.completions=[{id:'done',habit_id:'habit',date:today,trackingType:'quantity',target:3,quantity:3,completed:true}]
  assert.equal(observations(source,today).rows.filter(row=>row.kind==='habit').length,1)
  source.completions.push({...source.completions[0],id:'duplicate'})
  assert.equal(observations(source,today).rows.length,0)
  source.completions=[{...source.completions[0],localMeta:{restoredFrom:'old'}}]
  assert.equal(observations(source,today).rows.length,0)
})
test('daily challenges and reports distinguish earned history from current task state and undated data',()=>{
  const awards=[...Array.from({length:3},(_,index)=>({kind:'task',date:today,xp:20,key:String(index)})),{kind:'task',date:null,xp:20},{kind:'focus',date:today,xp:50,minutes:25}]
  assert.equal(dayChallenges(awards,today).find(row=>row.id==='tasks').value,3)
  const source=empty();source.tasks=[task({completed:false})];source.sessions=[{mode:'focus',outcome:'stopped',elapsedMs:30000,plannedMs:60000,ended_at:instant},{mode:'focus',outcome:'completed',elapsedMs:1500000,plannedMs:1500000,ended_at:instant},{mode:'focus',recovered:true,elapsedMs:60000,plannedMs:60000,ended_at:instant}]
  const report=analyticsReport(source,awards,7,today)
  assert.equal(report.daily.length,7);assert.equal(report.totals.tasks,3);assert.equal(report.undatedCompletions,1);assert.equal(report.backlog.completed,0);assert.equal(report.backlog.pending,1)
  assert.equal(report.totals.focusMinutes,25);assert.equal(report.totals.habitRate,null)
  assert.equal(reportCSV(report).split('\r\n').length,8)
  assert.throws(()=>analyticsReport(source,awards,365,today),/7, 30 or 90/)
})
test('verified 7 and 30 occurrence streaks award distinct milestones from actual scheduled history',()=>{
  const source=empty();source.habits=[{id:'habit',user_id:'alice',name:'Read',frequency:'daily',startDate:shiftHabitDate(today,-29)}]
  source.completions=Array.from({length:30},(_,index)=>({id:`h-${index}`,habit_id:'habit',date:shiftHabitDate(today,-index),completed:true}))
  const result=observations(source,today)
  assert.deepEqual(result.rows.filter(row=>row.kind==='streak').map(row=>row.xp),[75,300])
  assert.equal(result.rows.filter(row=>row.kind==='habit').length,30)
})
test('repeat observations, concurrent refresh and undo/recomplete award one task identity',async()=>{
  await commitTaskChange('alice','task-a',task())
  await Promise.all([refreshProgress('alice'),refreshProgress('alice')])
  assert.equal((await refreshProgress('alice')).totals.xp,20)
  await commitTaskChange('alice','task-a',task({completed:false}))
  await commitTaskChange('alice','task-a',task())
  const data=await refreshProgress('alice')
  assert.equal(data.totals.tasks,1);assert.equal(data.totals.xp,20)
  const db=await progressDB,count=(await db.getAll('backups')).length
  await refreshProgress('alice');assert.equal((await db.getAll('backups')).length,count)
})
test('new activity identity preserves a completion after rapid reopen and physical deletion before observation',async()=>{
  await commitTaskChange('alice','task-a',task({completed:false}))
  await commitTaskChange('alice','task-a',task())
  await commitTaskChange('alice','task-a',task({completed:false}))
  await commitTaskChange('alice','task-a')
  const data=await refreshProgress('alice')
  assert.equal(data.totals.tasks,1);assert.equal(data.awards[0].date,today)
})
test('task alias changes and later identity merges cannot double-award cloud/local copies',async()=>{
  const db=await dbPromise
  await commitTaskChange('alice','local-a',task({id:'local-a'}))
  await refreshProgress('alice')
  await db.put('tasks',task({id:'remote-b'}))
  assert.equal((await refreshProgress('alice')).totals.tasks,2)
  await db.put('taskAliases','remote-b','alice:local-a')
  const data=await refreshProgress('alice')
  assert.equal(data.totals.tasks,1);assert.equal(data.totals.xp,20)
  assert.equal(data.awards.filter(row=>row.supersededBy).length,1)
})
test('recovered tasks and existing archived completion copies do not farm extra rewards',async()=>{
  await commitTaskChange('alice','task-a',task())
  await refreshProgress('alice')
  const id=await createLocalBackup('alice'),review=await stageBackupRecovery('alice',id),record=review.records.find(row=>row.task)
  const restored=await restorePreservedTask('alice',record.key)
  const data=await refreshProgress('alice')
  assert.equal(data.totals.tasks,1)
  const source=await progressSources('alice');assert.equal(source.recoveredTasks.includes(restored),true)
})
test('habit undo/recompletion rewards one occurrence, focus rewards once and daily challenges are idempotent',async()=>{
  await saveLocalHabit({id:'habit-a',user_id:'alice',name:'Read'})
  await recordHabitProgress('alice','habit-a',{complete:true})
  await refreshProgress('alice');await undoHabitDay('alice','habit-a');await recordHabitProgress('alice','habit-a',{complete:true})
  const db=await personalDB
  await db.put('sessions',{id:'focus-a',user_id:'alice',format:1,mode:'focus',outcome:'completed',plannedMs:1500000,elapsedMs:1500000,ended_at:instant,date:today})
  for(let index=0;index<3;index++)await commitTaskChange('alice',`t-${index}`,task({id:`t-${index}`}))
  const data=await refreshProgress('alice')
  assert.equal(data.totals.habits,1);assert.equal(data.totals.focus,1)
  assert.equal(data.awards.filter(row=>row.kind==='challenge' && !row.suppressed).length,2)
  assert.equal((await refreshProgress('alice')).totals.xp,data.totals.xp)
})
test('progress recovery merges missing evidence without replaying rewards or changing source databases',async()=>{
  await commitTaskChange('alice','task-a',task());await refreshProgress('alice');await checkpointProgress('alice')
  const backup=(await progressBackups('alice'))[0],saved=await exportProgressBackup('alice',backup.id),db=await dbPromise
  const source=async()=>Object.fromEntries(await Promise.all([...db.objectStoreNames].map(async name=>[name,await db.getAll(name)])))
  const before=await source(),first=await restoreProgressBackup('alice',backup.id),second=await restoreProgressBackup('alice',backup.id)
  assert.equal(first.totals.xp,20);assert.equal(second.totals.xp,20);assert.deepEqual(await source(),before)
  assert.deepEqual(await exportProgressBackup('alice',backup.id),saved)
  await assert.rejects(exportProgressBackup('bob',backup.id),/unavailable/)
  assert.equal((await refreshProgress('bob')).totals.xp,0)
})
test('progress quota failure rolls back the ledger while committed tasks stay intact and can be reconciled later',async()=>{
  await commitTaskChange('alice','task-a',task())
  const add=IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add=function(...args){if(this.name==='backups')throw new DOMException('Storage full','QuotaExceededError');return add.apply(this,args)}
  try{await assert.rejects(refreshProgress('alice'),/Storage full/)}finally{IDBObjectStore.prototype.add=add}
  assert.equal((await(await dbPromise).get('tasks','task-a')).completed,true)
  assert.equal((await(await progressDB).getAll('awards')).length,0)
  assert.equal((await refreshProgress('alice')).totals.xp,20)
})
test('recovery repairs missing identity links and can recover historical rewards whose source records are no longer available',async()=>{
  const taskDB=await dbPromise,db=await progressDB
  await taskDB.put('tasks',task())
  await refreshProgress('alice');await checkpointProgress('alice')
  const id=(await progressBackups('alice'))[0].id
  await db.clear('bindings')
  assert.equal((await restoreProgressBackup('alice',id)).totals.xp,20)
  await db.clear('awards');await db.clear('bindings');await taskDB.clear('tasks')
  const restored=await restoreProgressBackup('alice',id)
  assert.equal(restored.totals.xp,20)
  assert.equal((await restoreProgressBackup('alice',id)).totals.xp,20)
})
