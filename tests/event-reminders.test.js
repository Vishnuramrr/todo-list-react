import 'fake-indexeddb/auto'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {eventReminderCandidates,notificationDefaults} from '../src/lib/notifications.js'
import {saveCalendarEvent,readCalendar} from '../src/lib/calendarStore.js'
import {sweepNotifications,claimBrowserDelivery,finishBrowserDelivery,readNotifications} from '../src/lib/notificationStore.js'
import {displayBrowserReminder} from '../src/lib/browserReminders.js'
import {localDate} from '../src/lib/tasks.js'
const day=localDate(),at=time=>new Date(`${day}T${time}:00`).getTime(),pref={values:notificationDefaults}
const event=(extra={})=>({id:'event',title:'Calendar reminder',startDate:day,endDate:day,startTime:'09:00',endTime:'10:00',allDay:false,reminder:15,reminderDelivery:{browser:false,previews:false},...extra})
test('explicit event settings schedule in-app alerts with default global notifications off',()=>{
 assert.equal(eventReminderCandidates([event()],pref,at('08:44')).length,0)
 assert.equal(eventReminderCandidates([event()],pref,at('08:45')).length,1)
 assert.equal(eventReminderCandidates([event({reminder:0})],pref,at('09:00')).length,1)
 assert.equal(eventReminderCandidates([event({allDay:true,reminder:0})],pref,at('00:00')).length,1)
 assert.equal(eventReminderCandidates([event({reminder:60})],pref,at('08:00')).length,1)
})
test('disabled, archived and legacy globally disabled reminders stay silent',()=>{
 for(const row of [event({reminder:'off'}),event({reminder:'inherit'}),event({archived:true}),event({reminderDelivery:undefined})])assert.equal(eventReminderCandidates([row],pref,at('09:00')).length,0)
})
test('device delivery needs its own opt-in and defaults to private titles',()=>{
 assert.equal(eventReminderCandidates([event()],pref,at('09:00'))[0].browser,false)
 const row=eventReminderCandidates([event({reminderDelivery:{browser:true,previews:false}})],pref,at('09:00'))[0]
 assert.equal(row.browser,true);assert.equal(row.previews,false)
})
test('OS delivery failure preserves event, in-app alert and receipt; repeats do not retry automatically',async()=>{
 const owner='event-os-failure',now=new Date(),end=new Date(now.getTime()+3600000),clock=d=>`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`
 const saved=await saveCalendarEvent(owner,event({id:'os-event',startTime:clock(now),endDate:localDate(end),endTime:clock(end),reminder:0,reminderDelivery:{browser:true,previews:false}}))
 const data=await sweepNotifications(owner),alert=data.eligible[0]
 assert.ok(alert)
 assert.equal(await claimBrowserDelivery('other-owner',alert.id),null)
 const token=await claimBrowserDelivery(owner,alert.id);assert.ok(token)
 const oldWindow=globalThis.window,oldNotification=globalThis.Notification
 globalThis.window={Notification:true}
 globalThis.Notification=class{static permission='granted';constructor(){throw new Error('OS notifications blocked')}}
 try{await assert.rejects(displayBrowserReminder(owner,alert,false,()=>true),/OS notifications blocked/);await finishBrowserDelivery(owner,token,'failed','OS notifications blocked')}finally{globalThis.window=oldWindow;globalThis.Notification=oldNotification}
 assert.deepEqual((await readCalendar(owner)).events[0],saved)
 assert.equal((await readNotifications(owner)).deliveries[0].status,'failed')
 assert.equal((await sweepNotifications(owner)).eligible.length,1)
 assert.equal(await claimBrowserDelivery(owner,alert.id),null)
 await saveCalendarEvent(owner,{...saved,reminder:'off'},saved.revision)
 assert.equal((await sweepNotifications(owner)).eligible.length,0)
 assert.equal(await claimBrowserDelivery(owner,alert.id,true),null)
})
