import 'fake-indexeddb/auto'
import { beforeEach,test } from 'node:test'
import assert from 'node:assert/strict'
import { insightsReport,taskReview,taskReviewHistory } from '../src/lib/insights.js'
import { progressDB,refreshProgress,checkpointProgress,exportProgressBackup,restoreProgressBackup,progressBackups } from '../src/lib/progressStore.js'
import { dbPromise,commitTaskChange } from '../src/lib/db.js'
import { personalDB } from '../src/lib/personalStore.js'
import { localDate } from '../src/lib/tasks.js'
import { shiftHabitDate } from '../src/lib/habits.js'

const today=localDate(),source=()=>({tasks:[],habits:[],completions:[],sessions:[],aliases:[],activity:[],recoveredTasks:[]})
beforeEach(async()=>{for(const db of [await progressDB,await dbPromise,await personalDB])for(const name of db.objectStoreNames)await db.clear(name)})

test('equal-period comparisons respect report dates, zero baselines and current backlog without mutating source data',()=>{
  const snapshot=source(),end=shiftHabitDate(today,-7)
  snapshot.tasks=[{id:'pending',completed:false,deadline:shiftHabitDate(today,-1)}]
  const awards=[{kind:'task',date:end,xp:20},{kind:'task',date:shiftHabitDate(end,-8),xp:20},{kind:'task',date:today,xp:20},{kind:'task',date:end,xp:20,suppressed:true}]
  const before=structuredClone({snapshot,awards}),report=insightsReport(snapshot,awards,[],[],7,end,today)
  assert.equal(report.totals.tasks,1);assert.equal(report.comparison.metrics[0].previous,1)
  assert.equal(report.comparison.metrics[0].change,0);assert.equal(report.comparison.metrics[1].percent,null)
  assert.equal(report.backlog.overdue,1,'Current overdue remains current even for a past report')
  assert.equal(report.asOf,today);assert.deepEqual({snapshot,awards},before)
  assert.throws(()=>insightsReport(snapshot,awards,[],[],7,shiftHabitDate(today,1),today),/future/)
})

test('project reports resolve aliases once and count only linked, dated, non-recovered focus time',()=>{
  const snapshot=source()
  snapshot.tasks=[{id:'remote',title:'Done',completed:true},{id:'pending',title:'Pending',completed:false}]
  snapshot.aliases=[['local','remote']]
  const project={id:'project',name:'Real project',status:'active',taskRefs:['local','pending','missing']}
  const session={mode:'focus',outcome:'completed',elapsedMs:60000,plannedMs:60000,ended_at:`${today}T10:00:00`,context:{project:{id:project.id}}}
  snapshot.sessions=[session,{...session,id:'partial',outcome:'stopped',elapsedMs:30000},{...session,recovered:true},{...session,mode:'short'},{...session,context:{project:{id:'other'}}},{...session,ended_at:'2099-01-01T10:00:00'}]
  const report=insightsReport(snapshot,[],[project,{...project,id:'archived',archived:true},{id:'bad',taskRefs:null}],[],7,today,today)
  assert.equal(report.projects.length,1);assert.equal(report.projects[0].total,2);assert.equal(report.projects[0].percent,50)
  assert.equal(report.projects[0].missing,1);assert.equal(report.projects[0].focusMinutes,1);assert.equal(report.projectIssues,1)
})

test('overdue observations retain gaps, use latest valid owner samples and preserve raw checkpoints',()=>{
  const snapshot=source();snapshot.tasks=[{completed:false,deadline:shiftHabitDate(today,-1)}]
  const earlier=taskReview('alice',snapshot,shiftHabitDate(today,-2),'2026-01-01T10:00:00Z')
  const latest=taskReview('alice',snapshot,today,'2026-01-01T12:00:00Z')
  const backups=[{observations:[earlier,{...latest,overdue:0,at:'2026-01-01T11:00:00Z'}]},{observations:[latest,{...latest,user_id:'bob'},{...latest,overdue:999}]},{observations:'invalid'}],before=structuredClone(backups)
  const history=taskReviewHistory('alice',backups)
  assert.equal(history.length,2);assert.equal(history[1].overdue,1)
  const report=insightsReport(snapshot,[],[],history,7,today,today)
  assert.equal(report.overdueHistory.length,2);assert.equal(report.daily.length,7)
  assert.deepEqual(backups,before)
})

test('observed counts checkpoint only on changes, merge recovery safely and roll back on quota failure',async()=>{
  const db=await dbPromise,task={id:'task',user_id:'alice',title:'Actual task',priority:'Medium',completed:false,deadline:shiftHabitDate(today,-1)}
  await commitTaskChange('alice',task.id,task)
  const taskBefore=await db.getAll('tasks'),queueBefore=await db.getAll('syncQueue')
  let data=await refreshProgress('alice');assert.equal(data.overdueHistory[0].overdue,1)
  const count=(await progressBackups('alice')).length
  await refreshProgress('alice');assert.equal((await progressBackups('alice')).length,count)
  await checkpointProgress('alice');const checkpoint=(await progressBackups('alice'))[0].id,saved=await exportProgressBackup('alice',checkpoint)
  assert.equal(saved.observations[0].overdue,1)
  await db.put('tasks',{...task,deadline:null})
  data=await refreshProgress('alice');assert.equal(data.overdueHistory[0].overdue,0)
  const restored=await restoreProgressBackup('alice',checkpoint)
  assert.equal(restored.overdueHistory[0].overdue,0);assert.deepEqual(await exportProgressBackup('alice',checkpoint),saved)
  assert.deepEqual(await db.getAll('syncQueue'),queueBefore)
  await db.put('tasks',task)
  const progress=await progressDB,beforeBackups=await progress.getAll('backups'),beforeAwards=await progress.getAll('awards'),add=IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add=function(...args){if(this.name==='backups')throw new DOMException('Storage full','QuotaExceededError');return add.apply(this,args)}
  try{await assert.rejects(refreshProgress('alice'),/Storage full/)}finally{IDBObjectStore.prototype.add=add}
  assert.deepEqual(await progress.getAll('backups'),beforeBackups);assert.deepEqual(await progress.getAll('awards'),beforeAwards)
  assert.deepEqual(await db.getAll('tasks'),taskBefore)
  await assert.rejects(restoreProgressBackup('bob',checkpoint),/unavailable/)
})
