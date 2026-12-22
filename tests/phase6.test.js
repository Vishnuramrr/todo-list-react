import 'fake-indexeddb/auto'
import { beforeEach,test } from 'node:test'
import assert from 'node:assert/strict'
import { workspaceDB,saveProject,readWorkspace,archiveProject,addProjectFile,projectFile,removeProjectFile,checkpointWorkspace,inspectWorkspaceBackup,exportWorkspaceBackup,restoreWorkspaceBackup } from '../src/lib/workspaceStore.js'
import { projectTasks,projectValues,projectRecentActivity } from '../src/lib/workspace.js'
import { notificationDefaults,notificationValues,reminderCandidates } from '../src/lib/notifications.js'
import { notificationDB,readNotifications,saveNotificationPreferences,sweepNotifications,claimBrowserDelivery,finishBrowserDelivery,changeNotification,checkpointNotifications,exportNotificationBackup,restoreNotificationBackup } from '../src/lib/notificationStore.js'
import { dbPromise,commitTaskChange } from '../src/lib/db.js'
import { calendarDB } from '../src/lib/calendarStore.js'
import { personalDB } from '../src/lib/personalStore.js'
import { progressDB } from '../src/lib/progressStore.js'
import { localDate } from '../src/lib/tasks.js'

const today=localDate(),now=new Date(`${today}T12:00:00`).getTime(),project=(extra={})=>({id:'project-a',name:'Learning',description:'A real project',notes:'Private notes',area:'Personal',status:'active',legacyLabel:'',taskRefs:[],...extra})
const task=(extra={})=>({id:'task-a',user_id:'alice',title:'Due task',completed:false,priority:'Medium',deadline:today,...extra})
const file=()=>{const blob=new Blob(['saved attachment'],{type:'text/plain'});Object.defineProperty(blob,'name',{value:'notes.txt'});return blob}
beforeEach(async()=>{for(const db of [await workspaceDB,await notificationDB,await dbPromise,await calendarDB,await personalDB,await progressDB])for(const name of db.objectStoreNames)await db.clear(name)})

test('project task links resolve sync aliases and optional legacy labels without changing tasks',()=>{
  const tasks=[task({id:'remote-a',completed:true}),task({id:'other',details:{project:'Existing label'}})]
  const result=projectTasks(project({taskRefs:['local-a'],legacyLabel:'Existing label'}),tasks,[['local-a','remote-a']])
  assert.equal(result.total,2);assert.equal(result.completed,1);assert.equal(result.percent,50);assert.equal(result.missing,0)
})
test('optional project dates validate without changing legacy records or allowing reversed ranges',()=>{
  const legacy=project(),before=structuredClone(legacy)
  assert.equal('startDate' in projectValues(legacy),false);assert.equal('deadline' in projectValues(legacy),false)
  assert.deepEqual(legacy,before)
  for(const value of ['2026-02-30','bad',null,1])assert.throws(()=>projectValues(project({startDate:value})),/valid project dates/)
  assert.throws(()=>projectValues(project({startDate:'2026-11-18',deadline:'2026-11-17'})),/precede/)
  assert.equal(projectValues(project({startDate:'2028-02-29',deadline:'2028-02-29'})).deadline,'2028-02-29')
  assert.equal(projectValues(project({deadline:'2026-11-17'})).deadline,'2026-11-17')
  assert.equal(projectValues(project({startDate:'',deadline:''})).deadline,'')
})

test('dated projects retain task references and attachment bytes through edits, quota failures and restore as new copies',async()=>{
  const saved=await saveProject('alice',project({startDate:'2026-11-01',deadline:'2026-12-01',taskRefs:['local-task']}))
  const attached=await addProjectFile('alice',saved.id,file())
  await checkpointWorkspace('alice')
  const checkpoint=(await readWorkspace('alice')).backups[0].id,db=await workspaceDB,version=db.version
  const newer=await saveProject('alice',{...saved,deadline:'2026-12-15'},saved.revision)
  await assert.rejects(saveProject('alice',{...saved,deadline:'2026-12-20'},saved.revision),/changed/)
  const baseline=await readWorkspace('alice'),add=IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add=function(...args){if(this.name==='backups')throw new DOMException('Storage full','QuotaExceededError');return add.apply(this,args)}
  try{await assert.rejects(saveProject('alice',{...newer,deadline:''},newer.revision),/Storage full/)}finally{IDBObjectStore.prototype.add=add}
  assert.deepEqual(await readWorkspace('alice'),baseline)
  const [id]=await restoreWorkspaceBackup('alice',checkpoint),data=await readWorkspace('alice'),copy=data.projects.find(row=>row.id===id)
  assert.equal(copy.startDate,'2026-11-01');assert.equal(copy.deadline,'2026-12-01');assert.deepEqual(copy.taskRefs,['local-task'])
  assert.deepEqual(data.projects.find(row=>row.id===saved.id),newer)
  const copiedFile=data.files.find(row=>row.projectId===copy.id)
  assert.equal(await(await projectFile('alice',copiedFile.id)).blob.text(),'saved attachment')
  assert.equal(await(await projectFile('alice',attached.id)).blob.text(),'saved attachment')
  assert.equal(db.version,version)
  await assert.rejects(inspectWorkspaceBackup('bob',checkpoint),/unavailable/)
})

test('recent project activity uses actual project, attachment and linked completion timestamps without mutating sources',()=>{
  const record=project({created_at:'2026-11-01T10:00:00Z',updated_at:'2026-11-02T10:00:00Z'})
  const files=[{id:'file',projectId:record.id,name:'Notes',created_at:'2026-11-03T10:00:00Z'},{id:'other',projectId:'other',created_at:'2026-12-01T10:00:00Z'},{id:'archived',projectId:record.id,archived:true,created_at:'2026-12-01T10:00:00Z'}]
  const tasks=[task({completed:true,details:{completedAt:'2026-11-04T10:00:00Z'}}),task({id:'pending',details:{completedAt:'2026-11-05T10:00:00Z'}})]
  const before=structuredClone({record,files,tasks}),rows=projectRecentActivity(record,files,tasks)
  assert.deepEqual(rows.map(row=>row.label),['Linked task completed','Attachment added','Project updated','Project created'])
  assert.deepEqual({record,files,tasks},before)
  assert.equal(projectRecentActivity(project(),[],[]).length,0)
  assert.equal(projectRecentActivity({...record,updated_at:record.created_at},[],[]).length,1)
})

test('project CRUD checks account ownership, duplicate names and stale editors; removing a project preserves raw records',async()=>{
  const saved=await saveProject('alice',project())
  assert.equal((await readWorkspace('bob')).projects.length,0)
  await assert.rejects(saveProject('bob',project(),saved.revision),/unavailable/)
  await assert.rejects(saveProject('alice',project({id:'duplicate'})),/already uses/)
  const newer=await saveProject('alice',project({notes:'Newer notes'}),saved.revision)
  await assert.rejects(saveProject('alice',project(),saved.revision),/changed/)
  await assert.rejects(archiveProject('alice',saved.id,saved.revision),/changed/)
  await archiveProject('alice',newer.id,newer.revision)
  assert.equal((await readWorkspace('alice')).projects.length,0)
  assert.equal((await(await workspaceDB).get('projects',saved.id)).notes,'Newer notes')
})
test('local attachments retain immutable bytes through removal, portable export and recovery as new project copies',async()=>{
  await saveProject('alice',project())
  const attached=await addProjectFile('alice','project-a',file())
  assert.equal(await(await projectFile('alice',attached.id)).blob.text(),'saved attachment')
  await assert.rejects(projectFile('bob',attached.id),/unavailable/)
  await checkpointWorkspace('alice')
  const id=(await readWorkspace('alice')).backups[0].id,backup=await inspectWorkspaceBackup('alice',id),portable=await exportWorkspaceBackup('alice',id)
  assert.equal(atob(portable.assets[0].base64),'saved attachment')
  await removeProjectFile('alice',attached.id)
  await assert.rejects(projectFile('alice',attached.id),/unavailable/)
  const ids=await restoreWorkspaceBackup('alice',id)
  assert.notEqual(ids[0],'project-a')
  const copied=(await readWorkspace('alice')).files.find(row=>row.projectId===ids[0])
  assert.equal(await(await projectFile('alice',copied.id)).blob.text(),'saved attachment')
  assert.deepEqual(await inspectWorkspaceBackup('alice',id),backup)
  await assert.rejects(restoreWorkspaceBackup('alice',id),/already restored/)
  await assert.rejects(exportWorkspaceBackup('bob',id),/unavailable/)
})
test('workspace checkpoint failure and partial restore errors roll back projects and attachment metadata',async()=>{
  await saveProject('alice',project());const db=await workspaceDB,before=await readWorkspace('alice'),add=IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add=function(...args){if(this.name==='backups')throw new DOMException('Storage full','QuotaExceededError');return add.apply(this,args)}
  try{await assert.rejects(saveProject('alice',project({notes:'Blocked'}),before.projects[0].revision),/Storage full/)}finally{IDBObjectStore.prototype.add=add}
  assert.deepEqual(await readWorkspace('alice'),before)
  const id=await db.add('backups',{user_id:'alice',format:1,payload:{projects:[before.projects[0],{...before.projects[0],id:'wrong',user_id:'bob'}],files:[]}})
  const raw=await db.getAll('projects')
  await assert.rejects(restoreWorkspaceBackup('alice',id),/ownership/)
  assert.deepEqual(await db.getAll('projects'),raw)
  assert.equal((await db.getAll('restores')).length,0)
})
test('reminder rules respect opt-in, scheduling, completion, event lead time and focus enable date',()=>{
  const values={...notificationDefaults,enabled:true,time:'09:00'},pref={values,enabledSince:new Date(now-3600000).toISOString()},source={tasks:[task(),task({id:'done',completed:true})],habits:[{id:'habit',user_id:'alice',name:'Read',startDate:today,frequency:'daily'}],completions:{},events:[{id:'event',title:'Meeting',startDate:today,endDate:today,startTime:'12:15',allDay:false}],sessions:[{id:'old',mode:'focus',outcome:'completed',ended_at:new Date(now-7200000).toISOString()},{id:'new',mode:'focus',outcome:'completed',ended_at:new Date(now-1000).toISOString()},{id:'recovered',recovered:true,outcome:'completed',ended_at:new Date(now).toISOString()}],aliases:[]}
  assert.deepEqual(reminderCandidates(source,{...pref,values:notificationDefaults},now),[])
  assert.deepEqual(reminderCandidates(source,pref,now).map(row=>row.kind).sort(),['event','focus','habit','task'])
  source.completions={habit:[{date:today,completed:true}]}
  assert.equal(reminderCandidates(source,pref,now).some(row=>row.kind==='habit'),false)
  assert.throws(()=>notificationValues({...values,time:'25:00'}),/valid/)
})

test('event reminder overrides preserve legacy/global behavior, opt-out and midnight semantics without bypassing opt-in',()=>{
  const pref={values:{...notificationDefaults,enabled:true,time:'09:00'},enabledSince:new Date(now-3600000).toISOString()}
  const base={id:'event',title:'Meeting',startDate:today,endDate:today,allDay:false,startTime:'12:45',endTime:'13:00'}
  const source={tasks:[],habits:[],completions:{},events:[base],sessions:[],aliases:[]}
  assert.equal(reminderCandidates(source,pref,now).length,0)
  source.events=[{...base,reminder:60}]
  assert.equal(reminderCandidates(source,pref,now)[0].at,new Date(`${today}T11:45:00`).getTime())
  for(const reminder of ['off',0,'bad',null]){source.events=[{...base,reminder}];assert.equal(reminderCandidates(source,pref,now).length,0)}
  source.events=[{...base,startTime:'12:15',reminder:'inherit'}]
  assert.equal(reminderCandidates(source,pref,now).length,1)
  source.events=[{...base,allDay:true,reminder:0}]
  assert.equal(reminderCandidates(source,pref,now)[0].at,new Date(`${today}T00:00:00`).getTime())
  source.events=[{...base,reminder:60}]
  assert.equal(reminderCandidates(source,{...pref,values:{...pref.values,events:false}},now).length,0)
  assert.equal(reminderCandidates(source,{...pref,values:{...pref.values,enabled:false}},now).length,0)
})

test('changing an event reminder does not duplicate dismissed history; opting out stops eligibility and retains history',async()=>{
  const db=await calendarDB,event={id:'reminder-event',user_id:'alice',format:1,title:'Review',allDay:false,startDate:today,endDate:today,startTime:'11:00',endTime:'12:00',reminder:0}
  await db.put('events',event)
  await saveNotificationPreferences('alice',{...notificationDefaults,enabled:true},null)
  let data=await sweepNotifications('alice',now),row=data.inbox[0]
  assert.equal(data.eligible.length,1)
  await changeNotification('alice',row.id,'dismissed',row.revision)
  await db.put('events',{...event,reminder:60})
  data=await sweepNotifications('alice',now)
  assert.equal(data.inbox.length,1);assert.equal(data.inbox[0].id,row.id);assert.equal(data.inbox[0].status,'dismissed')
  await db.put('events',{...event,reminder:'off'})
  data=await sweepNotifications('alice',now)
  assert.equal(data.eligible.length,0);assert.equal(data.inbox.length,1)
})
test('concurrent reminder sweeps deduplicate task aliases and dismissed history is not recreated',async()=>{
  await commitTaskChange('alice','local-a',task({id:'local-a'}))
  await saveNotificationPreferences('alice',{...notificationDefaults,enabled:true,time:'00:00'},null)
  await Promise.all([sweepNotifications('alice'),sweepNotifications('alice')])
  let data=await readNotifications('alice');assert.equal(data.inbox.length,1)
  const db=await dbPromise;await db.put('tasks',task({id:'remote-a'}));await db.put('taskAliases','remote-a','alice:local-a');await db.delete('tasks','local-a')
  await sweepNotifications('alice');data=await readNotifications('alice');assert.equal(data.inbox.length,1)
  await changeNotification('alice',data.inbox[0].id,'dismissed',data.inbox[0].revision)
  await sweepNotifications('alice');assert.equal((await readNotifications('alice')).inbox.length,1)
  assert.equal((await readNotifications('alice')).inbox[0].status,'dismissed')
})
test('browser delivery has one durable claim per reminder and acknowledges only the exact attempt',async()=>{
  await commitTaskChange('alice','task-a',task())
  await saveNotificationPreferences('alice',{...notificationDefaults,enabled:true,browser:true,time:'00:00'},null)
  const row=(await sweepNotifications('alice')).inbox[0]
  const claims=await Promise.all([claimBrowserDelivery('alice',row.id),claimBrowserDelivery('alice',row.id)])
  assert.equal(claims.filter(Boolean).length,1)
  const token=claims.find(Boolean)
  assert.equal(await finishBrowserDelivery('bob',token,'delivered'),false)
  assert.equal(await finishBrowserDelivery('alice',{...token,attemptId:'wrong'},'delivered'),false)
  await finishBrowserDelivery('alice',token,'failed','Test browser failure')
  const retry=await claimBrowserDelivery('alice',row.id,true)
  assert.notEqual(retry.attemptId,token.attemptId)
  assert.equal(await finishBrowserDelivery('alice',token,'delivered'),false)
  await finishBrowserDelivery('alice',retry,'delivered')
  assert.equal(await claimBrowserDelivery('alice',row.id,true),null)
})
test('notification recovery restores missing inbox as read history without enabling preferences or browser delivery',async()=>{
  await commitTaskChange('alice','task-a',task())
  const pref=await saveNotificationPreferences('alice',{...notificationDefaults,enabled:true,time:'00:00'},null)
  await sweepNotifications('alice');await checkpointNotifications('alice')
  const id=(await readNotifications('alice')).backups[0].id,backup=await exportNotificationBackup('alice',id),db=await notificationDB
  await saveNotificationPreferences('alice',{...notificationDefaults},pref.revision)
  await db.clear('inbox')
  assert.equal(await restoreNotificationBackup('alice',id),1)
  const data=await readNotifications('alice')
  assert.equal(data.inbox[0].historical,true);assert.equal(data.inbox[0].status,'read');assert.equal(data.preferences.values.enabled,false)
  assert.equal(await restoreNotificationBackup('alice',id),0)
  assert.deepEqual(await exportNotificationBackup('alice',id),backup)
  await assert.rejects(exportNotificationBackup('bob',id),/unavailable/)
  assert.equal((await readNotifications('bob')).inbox.length,0)
})
test('Phase 6 operations preserve every source task/habit/calendar/personal/progress record and database version',async()=>{
  await commitTaskChange('alice','task-a',task())
  const databases=[await dbPromise,await calendarDB,await personalDB,await progressDB],snapshot=async db=>({version:db.version,stores:Object.fromEntries(await Promise.all([...db.objectStoreNames].map(async name=>[name,await db.getAll(name)])))})
  const before=await Promise.all(databases.map(snapshot))
  await saveProject('alice',project({taskRefs:['task-a']}));await addProjectFile('alice','project-a',file());await checkpointWorkspace('alice');await restoreWorkspaceBackup('alice',(await readWorkspace('alice')).backups[0].id)
  await saveNotificationPreferences('alice',{...notificationDefaults,enabled:true,time:'00:00'},null);await sweepNotifications('alice');await checkpointNotifications('alice')
  assert.deepEqual(await Promise.all(databases.map(snapshot)),before)
})
test('notification quota failures preserve preferences and inbox; stale settings cannot overwrite newer preferences',async()=>{
  await commitTaskChange('alice','task-a',task())
  const first=await saveNotificationPreferences('alice',{...notificationDefaults,enabled:true,time:'00:00'},null)
  await assert.rejects(saveNotificationPreferences('alice',{...notificationDefaults},null),/changed/)
  const before=await readNotifications('alice'),add=IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add=function(...args){if(this.name==='backups')throw new DOMException('Storage full','QuotaExceededError');return add.apply(this,args)}
  try{await assert.rejects(sweepNotifications('alice'),/Storage full/);await assert.rejects(saveNotificationPreferences('alice',{...notificationDefaults},first.revision),/Storage full/)}finally{IDBObjectStore.prototype.add=add}
  assert.deepEqual(await readNotifications('alice'),before)
  assert.equal((await sweepNotifications('alice')).inbox.length,1)
})
test('attachments enforce size, project ownership and active per-project limits',async()=>{
  await saveProject('alice',project())
  const oversized=new Blob([new Uint8Array(2097153)]);Object.defineProperty(oversized,'name',{value:'too-large.bin'})
  assert.throws(()=>addProjectFile('alice','project-a',oversized),/2 MB/)
  await assert.rejects(addProjectFile('bob','project-a',file()),/unavailable/)
  for(let index=0;index<10;index++)await addProjectFile('alice','project-a',file())
  await assert.rejects(addProjectFile('alice','project-a',file()),/10 attachments/)
  assert.equal((await readWorkspace('alice')).files.length,10)
})
