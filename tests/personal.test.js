import 'fake-indexeddb/auto'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { focusDefaults, focusSettings, focusSummary, formatFocus, journalValues, remainingFocus } from '../src/lib/personal.js'
import { changeFocus, checkpointPersonal, deleteJournal, exportPersonalBackup, personalDB, readPersonal, restorePersonalBackup, saveJournal } from '../src/lib/personalStore.js'
import { dbPromise, commitTaskChange } from '../src/lib/db.js'
import { saveLocalHabit } from '../src/lib/habitPersistence.js'
import { calendarDB, saveCalendarEvent } from '../src/lib/calendarStore.js'
import { saveProject,workspaceDB } from '../src/lib/workspaceStore.js'
import { preferencesDB, readPreferences } from '../src/lib/preferenceStore.js'

const entry=(extra={})=>({id:'entry-a',title:'A moment',date:'2026-11-13',content:'Private reflection\nA second line',mood:'good',...extra})
const base=Date.parse('2026-11-13T12:00:00Z')
const options={focusMinutes:1,shortMinutes:1,longMinutes:2,targetMinutes:60}
const setting=()=>changeFocus('alice','settings',{revision:null,settings:options,now:base})
beforeEach(async()=>{const db=await personalDB;for(const name of db.objectStoreNames)await db.clear(name)})

test('personal input validation checks focus bounds, journal dates, content and moods',()=>{
  assert.deepEqual(focusSettings(focusDefaults),focusDefaults)
  for(const extra of [{focusMinutes:0},{shortMinutes:61},{longMinutes:1.5},{targetMinutes:Infinity}])assert.throws(()=>focusSettings({...focusDefaults,...extra}))
  for(const extra of [{content:' '},{date:'2026-02-30'},{title:'x'.repeat(201)},{mood:'unsupported'}])assert.throws(()=>journalValues(entry(extra)))
  assert.equal(journalValues(entry({title:''})).title,'Daily reflection')
  assert.equal(journalValues(entry({content:'<script>plain text</script>'})).content,'<script>plain text</script>')
  assert.equal(formatFocus(59999),'01:00');assert.equal(formatFocus(-1),'00:00')
  assert.equal(remainingFocus({status:'running',deadline:100,durationMs:60},110),0)
  assert.equal(remainingFocus({status:'running',deadline:100,durationMs:60},0),60)
})
test('focus pauses and resumes without counting paused time; concurrent completion records one session',async()=>{
  const settings=await setting(),started=await changeFocus('alice','start',{revision:settings.revision,mode:'focus',now:base})
  const paused=await changeFocus('alice','pause',{revision:started.revision,now:base+30000})
  assert.equal(paused.remainingMs,30000)
  const resumed=await changeFocus('alice','resume',{revision:paused.revision,now:base+600000})
  assert.equal(resumed.deadline,base+630000)
  await Promise.all([changeFocus('alice','settle',{now:base+630000}),changeFocus('alice','settle',{now:base+630001})])
  const data=await readPersonal('alice')
  assert.equal(data.sessions.length,1);assert.equal(data.sessions[0].elapsedMs,60000)
  assert.equal(data.focus.status,'finished');assert.equal(data.focus.cycles,1)
})
test('late pause completes an expired run; breaks do not increase focus cycles or focus totals',async()=>{
  const config=await setting(),run=await changeFocus('alice','start',{revision:config.revision,mode:'focus',now:base})
  const finished=await changeFocus('alice','pause',{revision:run.revision,now:base+120000})
  assert.equal(finished.status,'finished')
  const rest=await changeFocus('alice','start',{revision:finished.revision,mode:'short',now:base+120001})
  await changeFocus('alice','settle',{now:rest.deadline})
  const data=await readPersonal('alice')
  assert.equal(data.focus.cycles,1);assert.equal(data.sessions.length,2)
  assert.equal(focusSummary(data.sessions,data.sessions.find(row=>row.mode==='focus').date).completed,1)
})
test('focus state persists and stale actions, overlapping starts and active setting changes are rejected',async()=>{
  const config=await setting(),run=await changeFocus('alice','start',{revision:config.revision,mode:'focus',now:base})
  await assert.rejects(changeFocus('alice','pause',{revision:config.revision,now:base+1}),/changed/)
  await assert.rejects(changeFocus('alice','start',{revision:run.revision,mode:'long',now:base+1}),/already active/)
  await assert.rejects(changeFocus('alice','settings',{revision:run.revision,settings:options,now:base+1}),/current session/)
  await assert.rejects(changeFocus('bob','pause',{revision:run.revision,now:base+1}),/changed/)
  assert.deepEqual((await readPersonal('alice')).focus,run)
  assert.equal((await readPersonal('bob')).focus.status,'idle')
})
test('ended focus sessions save actual elapsed time without marking an incomplete Pomodoro complete',async()=>{
  const config=await changeFocus('alice','settings',{revision:null,settings:{...options,focusMinutes:3},now:base})
  const run=await changeFocus('alice','start',{revision:config.revision,mode:'focus',now:base})
  const paused=await changeFocus('alice','pause',{revision:run.revision,now:base+70000})
  await changeFocus('alice','stop',{revision:paused.revision,now:base+120000})
  const data=await readPersonal('alice'),session=data.sessions[0]
  assert.equal(session.elapsedMs,70000);assert.equal(session.outcome,'stopped')
  assert.deepEqual(focusSummary(data.sessions,session.date),{completed:0,minutes:1})
  assert.deepEqual(focusSummary([{...session,recovered:true}],session.date),{completed:0,minutes:0})
})
test('journal CRUD preserves ownership, archived entries and exact editor revisions',async()=>{
  const first=await saveJournal('alice',entry()),updated=await saveJournal('alice',entry({content:'Newer reflection'}),first.revision)
  assert.equal((await readPersonal('bob')).entries.length,0)
  await assert.rejects(saveJournal('bob',entry(),updated.revision),/unavailable/)
  await assert.rejects(saveJournal('alice',entry({content:'Stale'}),first.revision),/changed/)
  await assert.rejects(deleteJournal('bob',first.id,updated.revision),/unavailable/)
  await assert.rejects(deleteJournal('alice',first.id,first.revision),/changed/)
  await deleteJournal('alice',first.id,updated.revision)
  assert.equal((await readPersonal('alice')).entries.length,0)
  assert.equal((await(await personalDB).get('entries',first.id)).content,'Newer reflection')
  await assert.rejects(saveJournal('alice',entry(),updated.revision),/unavailable/)
})
test('personal recovery restores new journal/session identities, preserves current records and never restarts a timer',async()=>{
  const original=await saveJournal('alice',entry()),config=await setting(),run=await changeFocus('alice','start',{revision:config.revision,mode:'focus',now:base})
  await changeFocus('alice','settle',{now:run.deadline})
  await checkpointPersonal('alice')
  const id=(await readPersonal('alice')).backups[0].id,backup=await exportPersonalBackup('alice',id),before=(await readPersonal('alice')).focus
  await restorePersonalBackup('alice',id)
  const data=await readPersonal('alice')
  assert.equal(data.entries.length,2);assert.equal(data.sessions.length,2)
  assert.equal(data.entries.some(row=>row.id===original.id),true)
  assert.equal(data.sessions.filter(row=>row.recovered).length,1)
  assert.equal(focusSummary(data.sessions,data.sessions[0].date).completed,1)
  assert.deepEqual(data.focus,before)
  assert.deepEqual(await exportPersonalBackup('alice',id),backup)
  await assert.rejects(restorePersonalBackup('alice',id),/already restored/)
  await assert.rejects(restorePersonalBackup('bob',id),/unavailable/)
  await assert.rejects(exportPersonalBackup('bob',id),/unavailable/)
})
test('quota failure and partial recovery rollback preserve entries, timer, history and restore markers',async()=>{
  await saveJournal('alice',entry());const before=await readPersonal('alice'),add=IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add=function(...args){if(this.name==='backups')throw new DOMException('Storage full','QuotaExceededError');return add.apply(this,args)}
  try{await assert.rejects(saveJournal('alice',entry({id:'blocked'})),/Storage full/);await assert.rejects(setting(),/Storage full/)}finally{IDBObjectStore.prototype.add=add}
  assert.deepEqual(await readPersonal('alice'),before)
  const db=await personalDB,id=await db.add('backups',{format:1,user_id:'alice',created_at:new Date().toISOString(),payload:{entries:[{...(await db.get('entries','entry-a'))},{...(await db.get('entries','entry-a')),id:'wrong-owner',user_id:'bob'}],sessions:[],focus:null}})
  const raw=await db.getAll('entries'),backups=await db.getAll('backups')
  await assert.rejects(restorePersonalBackup('alice',id),/ownership/)
  assert.deepEqual(await db.getAll('entries'),raw);assert.deepEqual(await db.getAll('backups'),backups)
  assert.equal((await db.getAll('restores')).length,0)
})
test('Phase 4 storage leaves every existing task, habit, event and preference store unchanged',async()=>{
  const tasks=await dbPromise,calendar=await calendarDB,prefs=await preferencesDB,owner='phase4-isolation'
  await commitTaskChange(owner,'keep-task',{id:'keep-task',user_id:owner,title:'Keep task',priority:'Medium',completed:false,deadline:null})
  await saveLocalHabit({id:'keep-habit',user_id:owner,name:'Keep habit'})
  await saveCalendarEvent(owner,{id:'keep-event',title:'Keep event',startDate:'2026-11-13',endDate:'2026-11-13',allDay:true})
  await readPreferences(owner)
  const snapshot=async db=>({version:db.version,stores:Object.fromEntries(await Promise.all([...db.objectStoreNames].map(async name=>[name,await db.getAll(name)])))})
  const before=await Promise.all([tasks,calendar,prefs].map(snapshot))
  const journal=await saveJournal(owner,entry())
  await changeFocus(owner,'settings',{revision:null,settings:options,now:base})
  await checkpointPersonal(owner)
  await restorePersonalBackup(owner,(await readPersonal(owner)).backups[0].id)
  await deleteJournal(owner,journal.id,journal.revision)
  assert.deepEqual(await Promise.all([tasks,calendar,prefs].map(snapshot)),before)
})


test('focus context resolves owned task/project records, survives pause/reset and restores snapshots without changing sources',async()=>{
  const owner='focus-context-owner',task={id:'linked-focus-task',user_id:owner,title:'Real focus work',completed:false,priority:'Medium',deadline:null}
  await commitTaskChange(owner,task.id,task)
  const project=await saveProject(owner,{id:'focus-project',name:'Focus project',description:'',notes:'',status:'active',taskRefs:[task.id]})
  const taskDb=await dbPromise,workspace=await workspaceDB
  const beforeTasks=await taskDb.getAll('tasks'),beforeQueue=await taskDb.getAll('syncQueue'),beforeProjects=await workspace.getAll('projects')
  const config=await changeFocus(owner,'settings',{revision:null,settings:options,now:base})
  const run=await changeFocus(owner,'start',{revision:config.revision,mode:'focus',context:{taskId:task.id,projectId:project.id,task:{title:'Spoofed'}},now:base})
  assert.deepEqual(run.context,{task:{id:task.id,title:task.title},project:{id:project.id,name:project.name}})
  const paused=await changeFocus(owner,'pause',{revision:run.revision,now:base+20000})
  const reset=await changeFocus(owner,'reset',{revision:paused.revision,now:base+30000})
  assert.equal(reset.status,'idle');assert.equal(reset.remainingMs,60000)
  let data=await readPersonal(owner)
  assert.equal(data.sessions.length,1);assert.equal(data.sessions[0].elapsedMs,20000)
  assert.equal(data.sessions[0].outcome,'stopped');assert.deepEqual(data.sessions[0].context,run.context)
  await checkpointPersonal(owner);const checkpoint=(await readPersonal(owner)).backups[0].id
  await restorePersonalBackup(owner,checkpoint);data=await readPersonal(owner)
  assert.deepEqual(data.sessions.find(row=>row.recovered).context,run.context)
  assert.deepEqual(await taskDb.getAll('tasks'),beforeTasks);assert.deepEqual(await taskDb.getAll('syncQueue'),beforeQueue)
  assert.deepEqual(await workspace.getAll('projects'),beforeProjects)
  const bob=(await readPersonal('bob')).focus
  await assert.rejects(changeFocus('bob','start',{revision:bob.revision,mode:'focus',context:{taskId:task.id},now:base}),/unavailable/)
  await assert.rejects(changeFocus('bob','start',{revision:bob.revision,mode:'focus',context:{projectId:project.id},now:base}),/unavailable/)
  assert.deepEqual((await readPersonal('bob')).focus,bob)
})

test('reset after expiry records completion once, and subsequent resets preserve history',async()=>{
  const config=await setting(),run=await changeFocus('alice','start',{revision:config.revision,mode:'focus',now:base})
  const reset=await changeFocus('alice','reset',{revision:run.revision,now:base+120000})
  assert.equal(reset.status,'idle');assert.equal(reset.cycles,1)
  const before=(await readPersonal('alice')).sessions
  assert.equal(before.length,1);assert.equal(before[0].outcome,'completed')
  const next=await changeFocus('alice','reset',{revision:reset.revision,now:base+120001})
  assert.deepEqual((await readPersonal('alice')).sessions,before)
  assert.equal(next.remainingMs,60000)
})

test('Today focus totals only saved same-day focus, sums partial seconds before rounding and excludes breaks/recovered dates',()=>{
 const day='2026-12-21',row={mode:'focus',date:day,outcome:'stopped',elapsedMs:30000}
 assert.deepEqual(focusSummary([{...row,elapsedMs:45000}],day),{completed:0,minutes:0})
 assert.deepEqual(focusSummary([row,{...row,elapsedMs:45000},{...row,outcome:'completed',elapsedMs:120000},{...row,mode:'short',elapsedMs:300000},{...row,mode:'long',elapsedMs:300000},{...row,recovered:true,elapsedMs:600000},{...row,date:'2026-12-20',elapsedMs:600000}],day),{completed:1,minutes:3})
 assert.deepEqual(focusSummary([],day),{completed:0,minutes:0})
})
test('a focus session crossing midnight belongs to its local completion day, not its start day',async()=>{
 const start=new Date('2026-12-21T23:59:30').getTime(),end=start+60000
 const config=await changeFocus('midnight-owner','settings',{revision:null,settings:options,now:start})
 await changeFocus('midnight-owner','start',{revision:config.revision,mode:'focus',now:start})
 await changeFocus('midnight-owner','settle',{now:end})
 const data=await readPersonal('midnight-owner')
 assert.deepEqual(focusSummary(data.sessions,'2026-12-21'),{completed:0,minutes:0})
 assert.deepEqual(focusSummary(data.sessions,'2026-12-22'),{completed:1,minutes:1})
})
