import 'fake-indexeddb/auto'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { dbPromise, commitTaskChange, createLocalBackup, exportLocalBackup, stageBackupRecovery, getLocalTasks, getSyncQueue } from '../src/lib/db.js'
import { localDate } from '../src/lib/tasks.js'
import { habitDayStatus, habitRuleOn, shiftHabitDate } from '../src/lib/habits.js'
import { saveLocalHabit, saveHabitCompletion, recordHabitProgress, getLocalHabits, getHabitCompletions,
  getHabitSyncQueue, removeHabitSyncOperation, deleteLocalHabit, deleteHabitCompletion, undoHabitDay } from '../src/lib/habitPersistence.js'
import { restorePreservedHabit } from '../src/lib/habitRecovery.js'

const today=localDate(), yesterday=shiftHabitDate(today,-1)
const make=(extra={})=>saveLocalHabit({id:'habit-a',user_id:'alice',name:'Read',frequency:'daily',startDate:shiftHabitDate(today,-500),...extra})
beforeEach(async()=>{const db=await dbPromise;for(const name of db.objectStoreNames)await db.clear(name)})

test('concurrent duplicate one-time completions produce one occurrence and one queued completion',async()=>{
  await make()
  const rows=await Promise.all(['one','two'].map(id=>saveHabitCompletion({id,user_id:'alice',habit_id:'habit-a',date:today,completed:true,quantity:1})))
  assert.equal(rows[0].id,rows[1].id)
  assert.equal(rows[0].completed_at,rows[1].completed_at)
  assert.equal((await getHabitCompletions('alice','habit-a')).length,1)
  assert.equal((await getHabitSyncQueue('alice')).filter(op=>op.entity==='completion').length,1)
})

test('atomic quantity increments do not lose rapid updates and targets take effect tomorrow',async()=>{
  const habit=await make({trackingType:'quantity',targetQuantity:20,unit:'pages'})
  await Promise.all(Array.from({length:20},()=>recordHabitProgress('alice',habit.id,{delta:1})))
  const [completion]=await getHabitCompletions('alice',habit.id)
  assert.equal(completion.quantity,20);assert.equal(completion.completed,true)
  const edited=await saveLocalHabit({...habit,targetQuantity:40},{expectedRevision:habit.revision})
  assert.equal(habitRuleOn(edited,today).targetQuantity,20)
  assert.equal(habitRuleOn(edited,shiftHabitDate(today,1)).targetQuantity,40)
  assert.equal(habitDayStatus(edited,[completion],today).progress,100)
  assert.equal(habitDayStatus(edited,[completion],today).target,20)
  await assert.rejects(saveLocalHabit({...habit,name:'Stale edit'},{expectedRevision:habit.revision}),/changed in another window/)
})

test('malformed habits and impossible progress cannot enter persistence',async()=>{
  for(const patch of [{name:''},{frequency:'bad'},{frequency:'weekly',weekdays:[]},{weekdays:[99]},
    {trackingType:'quantity',targetQuantity:-1},{targetQuantity:Infinity}])await assert.rejects(make(patch))
  await make({trackingType:'quantity',targetQuantity:8})
  for(const quantity of [NaN,Infinity,-1,'bad'])await assert.rejects(recordHabitProgress('alice','habit-a',{quantity}))
  await assert.rejects(saveHabitCompletion({user_id:'alice',habit_id:'habit-a',date:'2026-02-30',completed:true}),/valid YYYY-MM-DD/)
  await assert.rejects(saveHabitCompletion({user_id:'alice',habit_id:'habit-a',date:today,quantity:2,completed:true}),/must match/)
  await assert.rejects(recordHabitProgress('alice','habit-a',{date:shiftHabitDate(today,1),quantity:1}),/Future/)
  assert.equal((await getHabitCompletions('alice','habit-a')).length,0)
})

test('weekly schedules reject unscheduled days; edits do not rewrite this week',async()=>{
  const weekday=new Date(`${today}T12:00:00`).getDay()
  const habit=await make({frequency:'weekly',weekdays:[weekday]})
  await assert.rejects(recordHabitProgress('alice',habit.id,{date:yesterday,complete:true}),/not scheduled/)
  await recordHabitProgress('alice',habit.id,{complete:true})
  const updated=await saveLocalHabit({...habit,weekdays:[(weekday+1)%7]})
  assert.deepEqual(habitRuleOn(updated,today).weekdays,[weekday])
  assert.deepEqual(habitRuleOn(updated,shiftHabitDate(today,1)).weekdays,[(weekday+1)%7])
})

test('ownership and completion identities cannot cross accounts, habits or dates',async()=>{
  await make()
  await make({id:'habit-b',user_id:'bob'})
  const saved=await saveHabitCompletion({id:'completion-a',user_id:'alice',habit_id:'habit-a',date:today,completed:true})
  await assert.rejects(saveHabitCompletion({...saved,user_id:'bob',habit_id:'habit-b'}),/another owner/)
  await assert.rejects(saveHabitCompletion({...saved,date:yesterday}),/another owner, habit or date/)
  await assert.rejects(recordHabitProgress('bob','habit-a',{complete:true}),/not found/)
  assert.equal((await getHabitCompletions('bob','habit-b')).length,0)
})

test('legacy duplicates remain intact and are flagged until explicitly undone or recovered',async()=>{
  const habit=await make(),db=await dbPromise
  for(const id of ['legacy-one','legacy-two'])await db.put('habitCompletions',{id,user_id:'alice',habit_id:habit.id,date:today,completed:true})
  await assert.rejects(recordHabitProgress('alice',habit.id,{complete:true}),/Duplicate/)
  const rows=await getHabitCompletions('alice',habit.id)
  assert.equal(rows.length,2);assert.equal(habitDayStatus(habit,rows,today).needsReview,true)
  assert.equal(await undoHabitDay('alice',habit.id),true)
  assert.equal((await getHabitCompletions('alice',habit.id)).length,0)
  assert.equal((await getHabitCompletions('alice',habit.id,{includeArchived:true})).length,2)
})

test('legacy timestamp-only history is included by an inclusive local date range',async()=>{
  const habit=await make(),db=await dbPromise
  await db.put('habitCompletions',{id:'legacy',user_id:'alice',habit_id:habit.id,completed_at:new Date(`${yesterday}T12:00:00`).toISOString(),completed:true})
  assert.equal((await getHabitCompletions('alice',habit.id,{from:yesterday,to:yesterday})).length,1)
})

test('habit deletion keeps raw history and queues child deletes before the parent',async()=>{
  await make();await recordHabitProgress('alice','habit-a',{complete:true})
  assert.equal(await deleteLocalHabit('alice','habit-a'),true)
  assert.equal((await getLocalHabits('alice')).length,0)
  assert.equal((await getLocalHabits('alice',{includeArchived:true})).length,1)
  assert.equal((await getHabitCompletions('alice','habit-a',{includeArchived:true})).length,1)
  const deletes=(await getHabitSyncQueue('alice')).filter(op=>op.action==='delete')
  assert.deepEqual(deletes.map(op=>op.entity),['completion','habit'])
})

test('habit acknowledgements remove only the exact uploaded operation, never newer work',async()=>{
  await make();const [sent]=await getHabitSyncQueue('alice')
  await make({name:'Latest'})
  assert.equal(await removeHabitSyncOperation('alice',sent.queueId,'wrong'),false)
  assert.equal(await removeHabitSyncOperation('bob',sent.queueId,sent.revision),false)
  assert.equal(await removeHabitSyncOperation('alice',sent.queueId,sent.revision),true)
  assert.equal((await getHabitSyncQueue('alice')).length,1)
})

test('habit checkpoints, writes and recovery leave tasks, task queues, aliases and cloud snapshots unchanged',async()=>{
  const db=await dbPromise
  await commitTaskChange('alice','local-task',{id:'local-task',user_id:'alice',title:'Keep task',priority:'Medium',completed:false,deadline:null,details:{notes:'Keep notes'}})
  await db.put('taskAliases','remote-old','alice:local-old')
  await db.put('cloudSnapshots',{id:'remote-old',user_id:'alice',title:'Snapshot'},'alice:remote-old')
  const tasks=await getLocalTasks('alice'),queue=await getSyncQueue('alice')
  await make();await recordHabitProgress('alice','habit-a',{complete:true})
  const backupId=await createLocalBackup('alice'),backup=await exportLocalBackup('alice',backupId)
  assert.equal(backup.payload.habits.length,1);assert.equal(backup.payload.habitCompletions.length,1)
  const review=await stageBackupRecovery('alice',backupId),record=review.records.find(row=>row.habit)
  const result=await restorePreservedHabit('alice',record.key)
  assert.notEqual(result.habitId,'habit-a');assert.equal(result.activeHistory,1)
  assert.equal((await getLocalHabits('alice')).length,2)
  assert.equal((await getHabitCompletions('alice',result.habitId)).length,1)
  assert.deepEqual(await getLocalTasks('alice'),tasks);assert.deepEqual(await getSyncQueue('alice'),queue)
  assert.equal(await db.get('taskAliases','alice:local-old'),'remote-old')
  assert.equal((await db.get('cloudSnapshots','alice:remote-old')).title,'Snapshot')
  assert.deepEqual((await exportLocalBackup('alice',backupId)).payload,backup.payload)
  await assert.rejects(restorePreservedHabit('alice',record.key),/already been restored/)
  await assert.rejects(restorePreservedHabit('bob',record.key),/No recoverable habit/)
})

test('recovery requires explicit choices for duplicate dates, preserves unselected history and never replays old operations',async()=>{
  const habit=await make(),db=await dbPromise
  for(const id of ['a','b'])await db.put('habitCompletions',{id,user_id:'alice',habit_id:habit.id,date:today,completed:true,quantity:1,target:1})
  const backupId=await createLocalBackup('alice'),review=await stageBackupRecovery('alice',backupId),record=review.records.find(row=>row.habit)
  const before=(await getHabitSyncQueue('alice')).length
  await assert.rejects(restorePreservedHabit('alice',record.key),/Choose which saved completion/)
  assert.equal((await getLocalHabits('alice')).length,1)
  const result=await restorePreservedHabit('alice',record.key,{completionChoices:{[today]:'b'}})
  assert.equal((await getHabitCompletions('alice',result.habitId)).length,1)
  assert.equal((await getHabitCompletions('alice',result.habitId,{includeArchived:true})).length,2)
  const queue=await getHabitSyncQueue('alice')
  assert.equal(queue.length,before+2)
  assert.equal(queue.filter(op=>op.action==='delete').length,0)
})

test('backup quota failure aborts habit edits and recovery without losing current state',async()=>{
  await make();const id=await createLocalBackup('alice'),review=await stageBackupRecovery('alice',id),record=review.records.find(row=>row.habit)
  const db=await dbPromise,before=await getLocalHabits('alice'),queue=await getHabitSyncQueue('alice')
  const add=IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add=function(...args){if(this.name==='backups')throw new DOMException('Storage full','QuotaExceededError');return add.apply(this,args)}
  try {
    await assert.rejects(make({name:'Blocked edit'}),/Storage full/)
    await assert.rejects(restorePreservedHabit('alice',record.key),/Storage full/)
  } finally {IDBObjectStore.prototype.add=add}
  assert.deepEqual(await getLocalHabits('alice'),before);assert.deepEqual(await getHabitSyncQueue('alice'),queue)
  assert.equal((await db.get('preservationConflicts',record.key)).state,'needs-review')
})

test('archived completion identities cannot overwrite preserved history',async()=>{
  await make()
  const row=await saveHabitCompletion({id:'saved-history',user_id:'alice',habit_id:'habit-a',date:today,completed:true})
  await deleteHabitCompletion('alice',row.id)
  await assert.rejects(saveHabitCompletion({...row,completed:false,quantity:0}),/archived/)
  const history=await getHabitCompletions('alice','habit-a',{includeArchived:true})
  assert.equal(history[0].completed,true)
  assert.equal(history[0].localMeta.archived,true)
  await recordHabitProgress('alice','habit-a',{complete:true})
  assert.equal((await getHabitCompletions('alice','habit-a',{includeArchived:true})).length,2)
})

test('failure halfway through recovery rolls back copies, operations and review acknowledgements',async()=>{
  await make();await recordHabitProgress('alice','habit-a',{complete:true})
  const db=await dbPromise,id=await createLocalBackup('alice'),review=await stageBackupRecovery('alice',id),record=review.records.find(row=>row.habit)
  const before=await getLocalHabits('alice'),queue=await getHabitSyncQueue('alice')
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(...args){if(this.name==='habitCompletions')throw new DOMException('Storage full','QuotaExceededError');return put.apply(this,args)}
  try {await assert.rejects(restorePreservedHabit('alice',record.key),/Storage full/)}
  finally {IDBObjectStore.prototype.put=put}
  assert.deepEqual(await getLocalHabits('alice'),before)
  assert.deepEqual(await getHabitSyncQueue('alice'),queue)
  assert.equal((await db.get('preservationConflicts',record.key)).state,'needs-review')
  assert.equal((await getHabitCompletions('alice','habit-a')).length,1)
})
