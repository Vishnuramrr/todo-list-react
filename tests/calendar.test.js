import 'fake-indexeddb/auto'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { calendarDays, calendarEntries, calendarShift, calendarReminder, eventOverlapPreview, eventsOnDay, moveCalendar, timedEventSummary, validateCalendarEvent } from '../src/lib/calendar.js'
import { calendarDB, checkpointCalendar, deleteCalendarEvent, exportCalendarBackup, readCalendar, restoreCalendarBackup, saveCalendarEvent } from '../src/lib/calendarStore.js'
import { dbPromise, commitTaskChange, createLocalBackup } from '../src/lib/db.js'
import { saveLocalHabit, recordHabitProgress } from '../src/lib/habitPersistence.js'
import { localDate } from '../src/lib/tasks.js'

const event=(extra={})=>({id:'event-a',title:'Planning',startDate:'2026-11-13',endDate:'2026-11-13',allDay:true,notes:'Private notes',...extra})
beforeEach(async()=>{const db=await calendarDB;for(const name of db.objectStoreNames)await db.clear(name)})

test('calendar ranges use Monday weeks, stable month grids and clamp month-end navigation',()=>{
  assert.equal(calendarDays('2026-11-13','month').length,42)
  assert.equal(calendarDays('2026-11-13','month')[0],'2026-10-26')
  assert.deepEqual(calendarDays('2026-11-13','week'),['2026-11-09','2026-11-10','2026-11-11','2026-11-12','2026-11-13','2026-11-14','2026-11-15'])
  assert.deepEqual(calendarDays('2026-11-13','day'),['2026-11-13'])
  assert.equal(moveCalendar('2028-01-31','month',1),'2028-02-29')
  assert.equal(moveCalendar('2026-03-31','month',-1),'2026-02-28')
  assert.equal(moveCalendar('2026-12-31','day',1),'2027-01-01')
  assert.equal(moveCalendar('2026-11-13','week',1),'2026-11-20')
  assert.equal(calendarShift('2026-03-08',1),'2026-03-09')
  assert.throws(()=>calendarDays('2026-02-30','month'),/valid/)
})
test('events validate times and dates, normalize all-day fields and span inclusive end dates',()=>{
  const saved=validateCalendarEvent(event({startTime:'invalid',endTime:'invalid'}))
  assert.equal(saved.startTime,'')
  for(const extra of [{title:' '},{startDate:'2026-02-30'},{endDate:'2026-11-12'},{allDay:'yes'},{allDay:false,startTime:'25:00',endTime:'26:00'},{allDay:false,startTime:'09:00',endTime:'09:00'}]) assert.throws(()=>validateCalendarEvent(event(extra)))
  assert.equal(validateCalendarEvent(event({allDay:false,startTime:'23:00',endTime:'01:00',endDate:'2026-11-14'})).endTime,'01:00')
  assert.equal(eventsOnDay([event({endDate:'2026-11-15'})],'2026-11-15').length,1)
  assert.equal(eventsOnDay([event({endDate:'2026-11-15'})],'2026-11-16').length,0)
})

test('optional reminder choices validate without changing legacy event serialization',()=>{
  assert.equal(calendarReminder(undefined),'inherit')
  assert.equal(Object.hasOwn(validateCalendarEvent(event()),'reminder'),false)
  for(const reminder of ['inherit','off',0,15,30,60])assert.equal(validateCalendarEvent(event({reminder})).reminder,reminder)
  for(const reminder of [null,true,'15',-1,10,Infinity,{},[]])assert.throws(()=>validateCalendarEvent(event({reminder})),/reminder/)
})

test('reminder edits are revision checked, checkpointed and restored as new copies without changing the current event',async()=>{
  const first=await saveCalendarEvent('alice',event({reminder:30}))
  const second=await saveCalendarEvent('alice',{...first,reminder:'off'},first.revision)
  const backup=(await readCalendar('alice')).backups[0]
  assert.equal((await exportCalendarBackup('alice',backup.id)).events[0].reminder,30)
  await assert.rejects(saveCalendarEvent('alice',{...first,reminder:15},first.revision),/changed/)
  const ids=await restoreCalendarBackup('alice',backup.id)
  const db=await calendarDB
  assert.equal((await db.get('events',ids[0])).reminder,30)
  assert.deepEqual(await db.get('events',second.id),second)
  await assert.rejects(exportCalendarBackup('bob',backup.id),/account/)
})

test('timed summary merges busy minutes, reports pairwise overlaps and excludes adjacent, all-day and archived events',()=>{
  const timed=(id,startTime,endTime,extra={})=>event({id,allDay:false,startTime,endTime,...extra})
  const rows=[timed('a','09:00','10:00'),timed('b','09:30','10:30'),timed('c','10:30','11:00'),event(),timed('hidden','09:00','12:00',{archived:true})]
  const before=structuredClone(rows),summary=timedEventSummary(rows,'2026-11-13')
  assert.equal(summary.busyMinutes,120);assert.equal(summary.eventCount,3)
  assert.equal(summary.overlaps.length,1)
  assert.deepEqual(summary.overlaps[0].ids,['a','b'])
  assert.equal(summary.overlaps[0].start,570);assert.equal(summary.overlaps[0].end,600)
  assert.deepEqual(rows,before)
})

test('timed summary clips overnight events, omits zero-length midnight endings and flags invalid records',()=>{
  const overnight=event({id:'overnight',allDay:false,startDate:'2026-11-12',endDate:'2026-11-13',startTime:'23:00',endTime:'01:00'})
  assert.equal(timedEventSummary([overnight],'2026-11-12').busyMinutes,60)
  assert.equal(timedEventSummary([overnight],'2026-11-13').busyMinutes,60)
  assert.equal(timedEventSummary([{...overnight,endTime:'00:00'}],'2026-11-13').eventCount,0)
  assert.equal(timedEventSummary([{...overnight,startTime:'invalid'}],'2026-11-13').invalidCount,1)
  assert.equal(timedEventSummary([],'2026-11-13').busyMinutes,0)
})

test('event-editor overlap preview handles multi-day intervals, excludes the edited event and adjacent/all-day/archived records',()=>{
  const draft=event({id:'editing',allDay:false,startDate:'2026-11-13',endDate:'2026-11-14',startTime:'23:00',endTime:'01:00'})
  const events=[draft,event({id:'overlap',allDay:false,startDate:'2026-11-14',endDate:'2026-11-14',startTime:'00:30',endTime:'02:00'}),
    event({id:'adjacent',allDay:false,startDate:'2026-11-14',endDate:'2026-11-14',startTime:'01:00',endTime:'02:00'}),event({id:'all-day'}),
    event({id:'archived',archived:true,allDay:false,startTime:'23:15',endTime:'23:30'})]
  const before=structuredClone({draft,events}),preview=eventOverlapPreview(draft,events)
  assert.equal(preview.conflicts.length,1);assert.equal(preview.conflicts[0].id,'overlap')
  assert.equal(preview.conflicts[0].start,'2026-11-14T00:30');assert.equal(preview.conflicts[0].end,'2026-11-14T01:00')
  assert.deepEqual({draft,events},before)
})

test('overlap preview rejects invalid drafts and flags invalid saved records without modifying them',()=>{
  const draft=event({id:'new',allDay:false,startTime:'09:00',endTime:'10:00'})
  assert.throws(()=>eventOverlapPreview({...draft,endTime:'08:00'},[]),/after/)
  const records=[event({id:'broken',allDay:false,startTime:'invalid',endTime:'10:00'})]
  assert.equal(eventOverlapPreview(draft,records).invalidCount,1)
  assert.deepEqual(eventOverlapPreview({...draft,allDay:true},records),{conflicts:[],invalidCount:0})
})
test('invalid reminder metadata never frees occupied time or hides overlapping events',()=>{
  const saved=event({id:'busy',allDay:false,startTime:'09:00',endTime:'10:00',reminder:'invalid'})
  const draft=event({id:'new',allDay:false,startTime:'09:30',endTime:'10:30',reminder:null})
  const before=structuredClone({saved,draft})
  assert.throws(()=>validateCalendarEvent(saved),/reminder/)
  assert.equal(eventOverlapPreview(draft,[saved]).conflicts[0].id,'busy')
  const summary=timedEventSummary([saved,draft],'2026-11-13')
  assert.equal(summary.eventCount,2);assert.equal(summary.busyMinutes,90)
  assert.equal(summary.overlaps.length,1);assert.equal(summary.invalidCount,0)
  assert.deepEqual({saved,draft},before)
})

test('combined schedule includes actual task deadlines, versioned habit occurrences and local events',()=>{
  const habit={id:'h',user_id:'alice',name:'Read',startDate:'2026-11-09',frequency:'weekly',weekdays:[1,5]}
  const rows=calendarEntries('2026-11-13',[{id:'t',title:'Due',deadline:'2026-11-13'}],[habit],{h:[{date:'2026-11-13',completed:true}]},[event()])
  assert.deepEqual(rows.map(row=>row.kind),['event','task','habit'])
  assert.equal(rows[2].completed,true)
  assert.equal(calendarEntries('2026-11-12',[],[habit],{},[]).length,0)
  assert.equal(calendarEntries('2026-11-13',[],[{...habit,startDate:'2026-11-14'}],{},[]).length,0)
  assert.equal(calendarEntries('2026-11-13',[],[{...habit,frequency:'invalid'}],{},[]).length,0)
})
test('calendar updates use exact revisions and enforce ownership for reads, writes and deletes',async()=>{
  const saved=await saveCalendarEvent('alice',event())
  assert.equal((await readCalendar('bob')).events.length,0)
  await assert.rejects(saveCalendarEvent('bob',event(),saved.revision),/unavailable/)
  await assert.rejects(deleteCalendarEvent('bob',saved.id,saved.revision),/unavailable/)
  const updated=await saveCalendarEvent('alice',event({title:'Newer'}),saved.revision)
  await assert.rejects(saveCalendarEvent('alice',event({title:'Stale'}),saved.revision),/changed/)
  await assert.rejects(deleteCalendarEvent('alice',saved.id,saved.revision),/changed/)
  assert.equal((await readCalendar('alice')).events[0].title,'Newer')
  assert.notEqual(updated.revision,saved.revision)
})
test('event deletion archives raw data and immutable checkpoints restore only new event copies',async()=>{
  const saved=await saveCalendarEvent('alice',event())
  await checkpointCalendar('alice')
  const before=await readCalendar('alice'),id=before.backups[0].id,backup=await exportCalendarBackup('alice',id)
  await deleteCalendarEvent('alice',saved.id,saved.revision)
  assert.equal((await readCalendar('alice')).events.length,0)
  assert.equal((await (await calendarDB).get('events',saved.id)).archived,true)
  const ids=await restoreCalendarBackup('alice',id)
  assert.equal(ids.length,1);assert.notEqual(ids[0],saved.id)
  assert.equal((await readCalendar('alice')).events[0].notes,'Private notes')
  assert.deepEqual(await exportCalendarBackup('alice',id),backup)
  await assert.rejects(restoreCalendarBackup('alice',id),/already/)
  await assert.rejects(exportCalendarBackup('bob',id),/unavailable/)
  await assert.rejects(restoreCalendarBackup('bob',id),/unavailable/)
})
test('checkpoint quota failures and partial recovery errors roll back events and restoration acknowledgements',async()=>{
  await saveCalendarEvent('alice',event())
  const baseline=await readCalendar('alice'),add=IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add=function(...args){if(this.name==='backups')throw new DOMException('Storage full','QuotaExceededError');return add.apply(this,args)}
  try{await assert.rejects(saveCalendarEvent('alice',event({id:'blocked'})),/Storage full/)}finally{IDBObjectStore.prototype.add=add}
  assert.deepEqual(await readCalendar('alice'),baseline)
  const db=await calendarDB
  const bad=await db.add('backups',{user_id:'alice',format:1,created_at:new Date().toISOString(),events:[{...(await db.get('events','event-a'))},{...(await db.get('events','event-a')),id:'bad',user_id:'bob'}]})
  const rawBefore=await db.getAll('events'),backupsBefore=await db.getAll('backups')
  await assert.rejects(restoreCalendarBackup('alice',bad),/ownership/)
  assert.deepEqual(await db.getAll('events'),rawBefore)
  assert.deepEqual(await db.getAll('backups'),backupsBefore)
  assert.equal((await db.getAll('restores')).length,0)
})
test('calendar operations leave the entire existing task/habit database and version unchanged',async()=>{
  const db=await dbPromise,owner='calendar-isolation'
  await commitTaskChange(owner,'task-local',{id:'task-local',user_id:owner,title:'Keep task',priority:'Medium',completed:false,deadline:null})
  await saveLocalHabit({id:'habit-isolated',user_id:owner,name:'Keep habit'})
  await recordHabitProgress(owner,'habit-isolated',{date:localDate(),complete:true})
  await createLocalBackup(owner)
  const state=async()=>Object.fromEntries(await Promise.all([...db.objectStoreNames].map(async name=>[name,await db.getAll(name)])))
  const before=await state(),version=db.version
  const saved=await saveCalendarEvent(owner,event())
  await checkpointCalendar(owner)
  const id=(await readCalendar(owner)).backups[0].id
  await deleteCalendarEvent(owner,saved.id,saved.revision)
  await restoreCalendarBackup(owner,id)
  assert.equal(db.version,version)
  assert.deepEqual(await state(),before)
})
