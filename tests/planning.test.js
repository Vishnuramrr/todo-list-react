import 'fake-indexeddb/auto'
import { beforeEach,test } from 'node:test'
import assert from 'node:assert/strict'
import { generatePlan,planFormState,planValidationMessage,plannerCandidates,plannerCapacity,plannerDefaults,plannerFreeSlots,planWarnings,reflowPlan,reviewReflowPlan,refreshPlanCalendar,unplacePlanBlock,placeUnplannedWork,validatePlan,validatePlanName,planLabel,copyPlan,clock } from '../src/lib/planner.js'
import { checkpointPlanning,exportPlanningBackup,planningDB,readPlanning,restorePlanningBackup,savePlan } from '../src/lib/planningStore.js'
import { dbPromise,commitTaskChange } from '../src/lib/db.js'
import { calendarDB } from '../src/lib/calendarStore.js'
import { personalDB } from '../src/lib/personalStore.js'
import { progressDB } from '../src/lib/progressStore.js'
import { workspaceDB } from '../src/lib/workspaceStore.js'
import { notificationDB } from '../src/lib/notificationStore.js'
import { localDate } from '../src/lib/tasks.js'

const date=localDate(),source=()=>({tasks:[{id:'local-task',user_id:'alice',title:'Important work',priority:'High',deadline:date,completed:false},{id:'low',user_id:'alice',title:'Another task',priority:'Low',deadline:null,completed:false}],habits:[{id:'habit',user_id:'alice',name:'Read',startDate:date,frequency:'daily'}],completions:{},events:[{id:'event',title:'Meeting',startDate:date,endDate:date,allDay:false,startTime:'09:00',endTime:'09:30'}],aliases:[]})
const generated=()=>{const data=source();return {...generatePlan(data,{...plannerDefaults,date},plannerCandidates(data,date).map(row=>row.key)),id:crypto.randomUUID()}}
beforeEach(async()=>{const db=await planningDB;for(const name of db.objectStoreNames)await db.clear(name)})

test('rearrangement review rejects calendar changes without altering drafts, and a refreshed preview can be reviewed',()=>{
  const data=source(),plan=generated(),proposal=reflowPlan(plan,data),before=structuredClone({plan,proposal,data})
  assert.deepEqual(reviewReflowPlan(proposal,data),proposal)
  const added={id:'new',title:'New meeting',startDate:date,endDate:date,allDay:false,startTime:clock(proposal.blocks[0].start),endTime:clock(proposal.blocks[0].end)}
  const changed={...data,events:[...data.events,added]}
  assert.throws(()=>reviewReflowPlan(proposal,changed),/Refresh the preview/)
  const refreshed=reflowPlan(plan,changed)
  assert.doesNotThrow(()=>reviewReflowPlan(refreshed,changed))
  assert.deepEqual({plan,proposal,data},before)
  assert.throws(()=>reviewReflowPlan(proposal,{...data,events:[]}),/Calendar events changed/)
  assert.throws(()=>reviewReflowPlan(proposal,{...data,events:[{...data.events[0],endTime:'09:35'}]}),/Calendar events changed/)
  assert.doesNotThrow(()=>reviewReflowPlan(proposal,{...data,events:[{...data.events[0],notes:'Private note edit'}]}))
})

test('local planning places selected work around actual events, honors breaks and leaves source records unchanged',()=>{
  const data=source(),before=structuredClone(data),rows=plannerCandidates(data,date),plan=generatePlan(data,{...plannerDefaults,date},rows.map(row=>row.key))
  assert.equal(clock(plan.blocks[0].start),'09:30')
  assert.equal(plan.blocks[0].kind,'task');assert.equal(plan.blocks[0].priority,'High')
  assert.equal(plan.blocks[1].start>=plan.blocks[0].end+5,true)
  validatePlan(plan);assert.deepEqual(data,before)
})

test('capacity counts merged calendar occupancy once and selected work without mutating source data',()=>{
  const data=source(),before=structuredClone(data)
  data.events.push({...data.events[0],id:'overlap',startTime:'09:15',endTime:'10:00'})
  const selected=plannerCandidates(data,date).map(row=>row.key),summary=plannerCapacity(data,{...plannerDefaults,date},selected,{'task:local-task':40})
  assert.deepEqual(summary,{windowMinutes:480,busyMinutes:60,availableMinutes:420,workMinutes:75,selectedCount:3})
  data.events.pop();assert.deepEqual(data,before)
  data.events.push({id:'away',title:'Away',allDay:true,startDate:date,endDate:date})
  assert.equal(plannerCapacity(data,{...plannerDefaults,date,respectAllDay:true},selected).availableMinutes,0)
  assert.throws(()=>plannerCapacity(data,{...plannerDefaults,date},selected,{'task:local-task':-1}),/estimate/)
})

test('event-free windows reveal fragmented capacity, merge adjacent bookings and preserve sources',()=>{
  const data=source();data.events=[{id:'a',title:'Call',allDay:false,startDate:date,endDate:date,startTime:'09:30',endTime:'10:00'},
    {id:'b',title:'Follow-up',allDay:false,startDate:date,endDate:date,startTime:'10:00',endTime:'10:15'}]
  const before=structuredClone(data),options={...plannerDefaults,date,start:'09:00',end:'11:00'}
  assert.deepEqual(plannerFreeSlots(data,date,options),{slots:[{start:540,end:570},{start:615,end:660}],availableMinutes:75,busyMinutes:45,largestGap:45})
  const plan=generatePlan(data,options,['task:local-task'],{'task:local-task':50})
  assert.equal(plan.unplaced.length,1)
  assert.deepEqual(data,before)
})

test('free windows honor all-day blocking, multi-day clipping, empty days and invalid windows',()=>{
  const data=source(),options={start:'09:00',end:'10:00',respectAllDay:false}
  data.events=[{id:'away',title:'Away',allDay:true,startDate:date,endDate:date}]
  assert.equal(plannerFreeSlots(data,date,options).availableMinutes,60)
  assert.deepEqual(plannerFreeSlots(data,date,{...options,respectAllDay:true}),{slots:[],availableMinutes:0,busyMinutes:60,largestGap:0})
  data.events=[{id:'overnight',title:'Travel',allDay:false,startDate:'2000-01-01',endDate:date,startTime:'23:00',endTime:'09:15'}]
  assert.deepEqual(plannerFreeSlots(data,date,options).slots,[{start:555,end:600}])
  data.events[0].archived=true
  assert.equal(plannerFreeSlots(data,date,options).largestGap,60)
  assert.throws(()=>plannerFreeSlots(data,date,{start:'10:00',end:'09:00'}),/same-day/)
  assert.throws(()=>plannerFreeSlots(data,date,{start:'',end:'10:00'}),/valid local times/)
})

test('gap filling preserves breaks before and after earlier placed work, even across a one-minute event',()=>{
  const data={...source(),habits:[],tasks:['A long','B medium','C short'].map((title,index)=>({id:String(index),title,priority:'High',deadline:date,completed:false})),events:[{id:'short',title:'Brief call',allDay:false,startDate:date,endDate:date,startTime:'09:25',endTime:'09:26'}]}
  const plan=generatePlan(data,{...plannerDefaults,date},['task:0','task:1','task:2'],{'task:0':30,'task:1':25,'task:2':20})
  validatePlan(plan)
  assert.equal(clock(plan.blocks.find(row=>row.key==='task:0').start),'09:26')
  assert.equal(clock(plan.blocks.find(row=>row.key==='task:1').start),'10:01')
  assert.equal(clock(plan.blocks.find(row=>row.key==='task:2').start),'09:00')
})

test('rearrangement preserves every work item, edited duration, IDs and revision without changing source or saved snapshot',()=>{
  const plan={...generated(),revision:'original-revision'}
  plan.blocks[0].minutes=40;plan.blocks[0].end=plan.blocks[0].start+40
  const data=source();data.events.push({id:'new',title:'New appointment',allDay:false,startDate:date,endDate:date,startTime:'09:30',endTime:'10:00'})
  data.tasks=[] // Unavailable source work must not silently disappear.
  const before=structuredClone(plan),sourceBefore=structuredClone(data),result=reflowPlan(plan,data)
  validatePlan(result)
  assert.equal(result.id,plan.id);assert.equal(result.revision,plan.revision)
  assert.equal(result.blocks[0].minutes,40);assert.equal(clock(result.blocks[0].start),'10:00')
  assert.deepEqual(new Set([...result.blocks,...result.unplaced].map(row=>row.key)),new Set([...plan.blocks,...plan.unplaced].map(row=>row.key)))
  assert.deepEqual(plan,before);assert.deepEqual(data,sourceBefore)
})

test('rearrangement retains unplaced work and refuses invalid durations or past dates without dropping data',()=>{
  const plan=generated(),data=source();plan.options.respectAllDay=true
  data.events.push({id:'away',title:'Away',allDay:true,startDate:date,endDate:date})
  const result=reflowPlan(plan,data)
  assert.equal(result.blocks.length,0);assert.equal(result.unplaced.length,plan.blocks.length)
  assert.equal(result.unplaced.some(row=>Object.hasOwn(row,'start')),false)
  const recovered=reflowPlan(result,source())
  assert.equal(recovered.blocks.length,plan.blocks.length)
  assert.throws(()=>reflowPlan({...plan,date:'2000-01-01'},data,date),/Historical/)
  const invalid=structuredClone(plan);invalid.blocks[0].minutes=''
  assert.throws(()=>reflowPlan(invalid,data),/estimate/)
})

test('time locks retain exact times while other work rearranges with breaks on both sides',()=>{
  const plan=generated(),locked=plan.blocks[0]
  locked.start=720;locked.end=720+locked.minutes;locked.locked=true
  const data=source();data.events=[{id:'busy',title:'Morning booking',allDay:false,startDate:date,endDate:date,startTime:'09:00',endTime:'11:50'}]
  const before=structuredClone(plan),result=reflowPlan(plan,data)
  const after=result.blocks.find(row=>row.key===locked.key)
  assert.deepEqual(after,locked)
  validatePlan(result)
  for(const row of result.blocks.filter(row=>!row.locked))assert.ok(row.end+plan.options.breakMinutes<=locked.start||row.start>=locked.end+plan.options.breakMinutes)
  assert.deepEqual(plan,before)
})

test('a conflicting locked block is never silently moved or discarded',()=>{
  const plan=generated(),data=source(),locked=plan.blocks[0];locked.locked=true
  data.events.push({id:'new',title:'New event',allDay:false,startDate:date,endDate:date,startTime:clock(locked.start),endTime:clock(locked.end)})
  const before=structuredClone(plan)
  assert.throws(()=>reflowPlan(plan,data),/locked block needs attention/)
  assert.deepEqual(plan,before)
  locked.locked=false
  assert.doesNotThrow(()=>validatePlan(reflowPlan(plan,data)))
})

test('locks persist through save and restore as new copies while preserving the original revision and source snapshots',async()=>{
  const plan=generated();plan.blocks[0].locked=true
  const saved=await savePlan('alice',plan),before=structuredClone(saved)
  await checkpointPlanning('alice')
  const backup=(await readPlanning('alice')).backups[0].id
  await restorePlanningBackup('alice',backup)
  const rows=(await readPlanning('alice')).plans
  assert.equal(rows.length,2)
  assert.equal(rows.every(row=>row.blocks[0].locked===true),true)
  assert.deepEqual(rows.find(row=>row.id===saved.id),before)
  const malformed=generated();malformed.blocks[0].locked='true'
  assert.throws(()=>savePlan('alice',malformed),/time locks/)
})

test('unplacing and manually placing work preserve other block times, locks, IDs and original snapshots',()=>{
  const plan={...generated(),revision:'before-edit'};plan.blocks[0].locked=true
  const target=plan.blocks[1],before=structuredClone(plan),data=source(),sourceBefore=structuredClone(data)
  const waiting=unplacePlanBlock(plan,target.key)
  assert.equal(waiting.blocks.length,plan.blocks.length-1)
  assert.equal(waiting.unplaced[0].key,target.key)
  assert.equal(Object.hasOwn(waiting.unplaced[0],'start'),false)
  waiting.unplaced[0].minutes=30
  const placed=placeUnplannedWork(waiting,target.key,data)
  assert.equal(placed.unplaced.length,0);assert.equal(placed.id,plan.id);assert.equal(placed.revision,plan.revision)
  for(const row of waiting.blocks)assert.deepEqual(placed.blocks.find(block=>block.key===row.key),row)
  assert.equal(placed.blocks.find(row=>row.key===target.key).minutes,30)
  validatePlan(placed)
  assert.deepEqual(plan,before);assert.deepEqual(data,sourceBefore)
})

test('manual placement preserves unplaced records when no gap fits or an estimate is invalid, and locked work cannot be unplaced',()=>{
  const plan=generated();plan.blocks[0].locked=true
  assert.throws(()=>unplacePlanBlock(plan,plan.blocks[0].key),/Unlock/)
  const target=plan.blocks[1],waiting=unplacePlanBlock(plan,target.key),data=source()
  data.events.push({id:'full',title:'Full day',allDay:true,startDate:date,endDate:date});waiting.options.respectAllDay=true
  // Existing blocks also conflict, so placement refuses instead of moving them.
  const before=structuredClone(waiting)
  assert.throws(()=>placeUnplannedWork(waiting,target.key,data),/calendar event/)
  assert.deepEqual(waiting,before)
  const limited=unplacePlanBlock(plan,target.key)
  limited.options.end=clock(Math.max(...limited.blocks.map(row=>row.end)))
  limited.unplaced[0].minutes=240
  const limitedBefore=structuredClone(limited)
  assert.throws(()=>placeUnplannedWork(limited,target.key,source()),/No gap fits/)
  assert.deepEqual(limited,limitedBefore)
  waiting.unplaced[0].minutes=''
  assert.throws(()=>validatePlan(waiting),/unplaced estimate/)
  assert.throws(()=>placeUnplannedWork({...before,date:'2000-01-01'},target.key,data,date),/Historical/)
})

test('saved unplaced work is recoverable as a new copy without altering the current plan',async()=>{
  const saved=await savePlan('alice',generated()),target=saved.blocks[1]
  const waiting=await savePlan('alice',unplacePlanBlock(saved,target.key),saved.revision)
  await checkpointPlanning('alice')
  await restorePlanningBackup('alice',(await readPlanning('alice')).backups[0].id)
  const rows=(await readPlanning('alice')).plans
  assert.equal(rows.length,2)
  assert.equal(rows.every(row=>row.unplaced.some(work=>work.key===target.key)),true)
  assert.deepEqual(rows.find(row=>row.id===waiting.id),waiting)
})

test('optional plan names validate without changing unnamed legacy plans or treating text as markup',()=>{
  const plan=generated()
  assert.equal(planLabel(plan),'Daily plan')
  assert.equal(Object.hasOwn(validatePlan(plan),'name'),false)
  assert.equal(validatePlanName('  Focused day  '),'Focused day')
  assert.equal(validatePlan({...plan,name:'  Focused day  '}).name,'Focused day')
  assert.equal(validatePlanName('<script>plain text</script>'),'<script>plain text</script>')
  for(const value of [null,42,'x'.repeat(81),'two\nlines'])assert.throws(()=>validatePlanName(value),/single line/)
})

test('save-as-new copies names, locks and unplaced work independently while retaining original identity and revision',async()=>{
  const plan=generated();plan.name='Original day';plan.blocks[0].locked=true
  const original=await savePlan('alice',unplacePlanBlock(plan,plan.blocks[1].key))
  const before=structuredClone(original),draft=copyPlan({...original,restored:true},'  Alternate day  ')
  assert.notEqual(draft.id,original.id);assert.equal(draft.revision,null)
  assert.equal(draft.name,'Alternate day');assert.equal(Object.hasOwn(draft,'restored'),false)
  assert.equal(Object.hasOwn(draft,'user_id'),false)
  assert.equal(draft.blocks[0].locked,true);assert.deepEqual(draft.unplaced,original.unplaced)
  draft.blocks[0].title='Independent draft';assert.deepEqual(original,before)
  const copy=await savePlan('alice',draft,null)
  assert.equal((await readPlanning('alice')).plans.length,2)
  assert.deepEqual((await readPlanning('alice')).plans.find(row=>row.id===original.id),before)
  await checkpointPlanning('alice');await restorePlanningBackup('alice',(await readPlanning('alice')).backups[0].id)
  const restored=(await readPlanning('alice')).plans.filter(row=>row.restored)
  assert.deepEqual(new Set(restored.map(row=>row.name)),new Set(['Original day','Alternate day']))
  assert.equal(restored.every(row=>row.blocks[0].locked),true)
  assert.equal((await readPlanning('bob')).plans.length,0)
  assert.throws(()=>copyPlan(copy,'  '),/Give the new plan a name/)
})

test('opening a saved plan reconstructs its work window, selected and unplaced items, and individual estimates without mutation',()=>{
  const data=source(),selected=plannerCandidates(data,date).map(row=>row.key)
  const plan={...generatePlan(data,{...plannerDefaults,date,start:'10:00',end:'10:40',breakMinutes:0},selected,{'task:local-task':30}),id:crypto.randomUUID()}
  const before=structuredClone(plan),form=planFormState(plan)
  assert.equal(form.options.start,'10:00');assert.equal(form.options.end,'10:40');assert.equal(form.options.date,date)
  assert.deepEqual(new Set(form.selected),new Set(selected))
  assert.equal(form.estimates['task:local-task'],30)
  assert.ok(plan.unplaced.length>0)
  assert.deepEqual(plan,before)
  form.options.start='11:00';assert.equal(plan.options.start,'10:00')
})

test('refreshing plan constraints rejects newly conflicting events and preserves saved plan and source snapshots',()=>{
  const plan=generated(),before=structuredClone(plan),data=source(),block=plan.blocks[0]
  data.events.push({id:'new',title:'New booking',startDate:date,endDate:date,allDay:false,startTime:clock(block.start),endTime:clock(block.end)})
  const sourceBefore=structuredClone(data)
  assert.throws(()=>refreshPlanCalendar(plan,data),/overlaps a calendar event/)
  assert.deepEqual(plan,before);assert.deepEqual(data,sourceBefore)
  data.events=[]
  const refreshed=refreshPlanCalendar(plan,data)
  assert.deepEqual(refreshed.fixed,[]);assert.deepEqual(refreshed.blocks,plan.blocks)
  assert.equal(planWarnings(refreshed,data).length,0)
  assert.deepEqual(plan,before)
})

test('draft validation reports invalid durations, window overruns and block conflicts before saving',()=>{
  const data=source(),plan=generated(),before=structuredClone(plan)
  assert.equal(planValidationMessage(plan,data),'')
  for(const duration of ['',0,4,241,12.5]){
    const draft=structuredClone(plan);draft.blocks[0].minutes=duration;draft.blocks[0].end=draft.blocks[0].start+Number(duration)
    assert.match(planValidationMessage(draft,data),/duration/)
  }
  const conflict=structuredClone(plan)
  conflict.blocks[0].minutes=240;conflict.blocks[0].end=conflict.blocks[0].start+240
  assert.match(planValidationMessage(conflict,data),/overlap|break/)
  const outside=structuredClone(plan)
  outside.blocks[0].start=1020;outside.blocks[0].end=1045
  assert.match(planValidationMessage(outside,data),/window/)
  assert.deepEqual(plan,before)
})
test('planner respects all-day and overlapping events, reports unplaced work, and excludes completed/future-start tasks',()=>{
  const data=source();data.tasks.push({id:'done',completed:true,title:'Done'},{id:'future',completed:false,title:'Future',details:{startDate:'2099-01-01'}})
  assert.equal(plannerCandidates(data,date).some(row=>row.key==='task:done'||row.key==='task:future'),false)
  data.events.push({id:'all',title:'Away',allDay:true,startDate:date,endDate:date})
  const plan=generatePlan(data,{...plannerDefaults,date,respectAllDay:true},plannerCandidates(data,date).map(row=>row.key))
  assert.equal(plan.blocks.length,0);assert.equal(plan.unplaced.length,3)
  data.events=data.events.filter(row=>!row.allDay)
  data.events.push({id:'overlap',title:'Call',allDay:false,startDate:date,endDate:date,startTime:'09:15',endTime:'10:00'})
  const merged=generatePlan(data,{...plannerDefaults,date},plannerCandidates(data,date).map(row=>row.key))
  assert.equal(merged.fixed.length,1);assert.equal(clock(merged.blocks[0].start),'10:00')
})
test('manual plans reject event/task overlaps and out-of-window times; alias updates preserve task references',()=>{
  const plan=generated(),bad=structuredClone(plan)
  bad.blocks[0].start=540;bad.blocks[0].end=540+bad.blocks[0].minutes
  assert.throws(()=>validatePlan(bad),/calendar/)
  const data=source();data.aliases=[['local-task','remote-task']];data.tasks[0]={...data.tasks[0],id:'remote-task'}
  assert.equal(planWarnings(plan,data).length,0)
  data.tasks.push({...data.tasks[0],id:'local-task'})
  assert.equal(plannerCandidates(data,date).filter(row=>row.kind==='task').length,2)
  data.tasks[0].completed=true;data.tasks=data.tasks.filter(row=>row.id!=='local-task')
  assert.equal(planWarnings(plan,data).some(value=>value.includes('completed')),true)
})
test('saved plans check ownership and revisions; checkpoint recovery creates new copies without source mutations',async()=>{
  const plan=await savePlan('alice',generated())
  await assert.rejects(savePlan('bob',plan,plan.revision),/unavailable/)
  await assert.rejects(savePlan('alice',plan,'stale'),/changed/)
  await checkpointPlanning('alice');const id=(await readPlanning('alice')).backups[0].id,backup=await exportPlanningBackup('alice',id)
  await restorePlanningBackup('alice',id)
  assert.equal((await readPlanning('alice')).plans.length,2)
  assert.deepEqual(await exportPlanningBackup('alice',id),backup)
  await assert.rejects(restorePlanningBackup('alice',id),/already restored/)
  await assert.rejects(exportPlanningBackup('bob',id),/unavailable/)
})
async function seedLegacyHistory(owner='alice') {
  const row={id:crypto.randomUUID(),user_id:owner,format:1,state:'completed',payload:{prompt:'Previously saved history',context:{},approved:true},answer:'Preserved legacy answer',created_at:new Date().toISOString(),archived:false,customLegacyField:{keep:true}}
  await (await planningDB).put('requests',row)
  return row
}
test('legacy history remains exportable and recoverable without modifying its original or creating retry operations',async()=>{
  const original=await seedLegacyHistory()
  await checkpointPlanning('alice');const id=(await readPlanning('alice')).backups[0].id
  const before=await exportPlanningBackup('alice',id)
  await assert.rejects(restorePlanningBackup('bob',id),/unavailable/)
  await restorePlanningBackup('alice',id)
  const rows=(await readPlanning('alice')).requests
  assert.deepEqual(rows.find(row=>row.id===original.id),original)
  const copy=rows.find(row=>row.id!==original.id)
  assert.equal(copy.state,'recovered');assert.equal(copy.answer,original.answer);assert.deepEqual(copy.payload,original.payload);assert.deepEqual(copy.customLegacyField,original.customLegacyField)
  assert.deepEqual(await exportPlanningBackup('alice',id),before)
  await assert.rejects(restorePlanningBackup('alice',id),/already restored/)
})

test('checkpoint failures roll back plan writes and preserve legacy history',async()=>{
  const before=await readPlanning('alice'),add=IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add=function(...args){if(this.name==='backups')throw new DOMException('Storage full','QuotaExceededError');return add.apply(this,args)}
  try{await assert.rejects(savePlan('alice',generated()),/Storage full/)}finally{IDBObjectStore.prototype.add=add}
  assert.deepEqual(await readPlanning('alice'),before)
})
test('planning and legacy recovery leave every existing task/calendar/personal/progress/workspace/notification store unchanged',async()=>{
  await commitTaskChange('phase7-isolation','keep',{id:'keep',user_id:'phase7-isolation',title:'Keep',priority:'Medium',completed:false,deadline:null})
  const dbs=[await dbPromise,await calendarDB,await personalDB,await progressDB,await workspaceDB,await notificationDB],snapshot=async db=>({version:db.version,stores:Object.fromEntries(await Promise.all([...db.objectStoreNames].map(async name=>[name,await db.getAll(name)])))})
  const before=await Promise.all(dbs.map(snapshot))
  await savePlan('alice',generated());await seedLegacyHistory()
  await checkpointPlanning('alice');await restorePlanningBackup('alice',(await readPlanning('alice')).backups[0].id)
  assert.deepEqual(await Promise.all(dbs.map(snapshot)),before)
})
