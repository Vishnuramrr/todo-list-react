import {habitReminderTimes,editableHabitReminder} from '../src/lib/habitReminders.js'
import 'fake-indexeddb/auto'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validateHabit,habitReminder} from '../src/lib/habits.js'
import {habitReminderCandidates,notificationDefaults,reminderCandidates} from '../src/lib/notifications.js'
import {saveLocalHabit,recordHabitProgress} from '../src/lib/habitPersistence.js'
import {sweepNotifications,claimBrowserDelivery,finishBrowserDelivery,readNotifications,changeNotification} from '../src/lib/notificationStore.js'
import {localDate} from '../src/lib/tasks.js'

const date=localDate(),at=time=>new Date(`${date}T${time}:00`).getTime()
const habit=(extra={})=>({id:'water',user_id:'alice',name:'Drink water',startDate:date,frequency:'daily',trackingType:'quantity',targetQuantity:5,unit:'glasses',reminder:{time:'10:00',browser:true,enabledAt:new Date(at('09:00')).toISOString()},...extra})
const source=(row=habit(),completions=[])=>({tasks:[],events:[],sessions:[],aliases:[],habits:[row],completions:{[row.id]:completions}})

test('habit reminder validates optional settings without changing legacy schedules or targets',()=>{
 assert.equal(habitReminder(undefined),null)
 for(const reminder of [{time:'25:00',browser:true,enabledAt:new Date().toISOString()},{time:'10:00',browser:'yes',enabledAt:new Date().toISOString()},{time:'10:00',browser:true,enabledAt:'invalid'}])assert.throws(()=>validateHabit(habit({reminder})),/reminder time/)
 assert.equal(validateHabit(habit()).targetQuantity,5)
 assert.equal(validateHabit(habit({reminder:null})).reminder,null)
})
test('per-habit time works without enabling global notifications and never fires early or retroactively',()=>{
 const pref={values:notificationDefaults}
 assert.equal(reminderCandidates(source(),pref,at('09:59')).length,0)
 assert.equal(reminderCandidates(source(),pref,at('10:00')).length,1)
 assert.equal(habitReminderCandidates(source(habit({reminder:{...habit().reminder,enabledAt:new Date(at('10:01')).toISOString()}})),at('10:02')).length,0)
 assert.equal(habitReminderCandidates(source(habit({reminder:null})),at('10:00')).length,0)
 assert.equal(reminderCandidates(source(habit({reminder:null})),{values:{...notificationDefaults,enabled:true}},at('10:00')).length,0)
})
test('scheduled days, completed quantity targets, archived records and invalid reminders suppress alerts',()=>{
 assert.equal(habitReminderCandidates(source(habit({frequency:'weekly',weekdays:[(new Date().getDay()+1)%7]})),at('10:00')).length,0)
 assert.equal(habitReminderCandidates(source(habit(),[{date,quantity:5,target:5,trackingType:'quantity',completed:true}]),at('10:00')).length,0)
 assert.equal(habitReminderCandidates(source(habit(),[{date,quantity:2,target:5,trackingType:'quantity',completed:false}]),at('10:00')).length,1)
 assert.equal(habitReminderCandidates(source(habit({localMeta:{archived:true}})),at('10:00')).length,0)
 assert.equal(habitReminderCandidates(source(habit({reminder:{time:'bad'}})),at('10:00')).length,0)
})
test('habit reminder queue preserves ownership, claims once, retains dismissals and rechecks disabled reminders',async()=>{
 const owner='reminder-owner',now=Date.now(),when=new Date(now-120000),time=`${String(when.getHours()).padStart(2,'0')}:${String(when.getMinutes()).padStart(2,'0')}`
 // Use a prior minute; skip only the midnight boundary where it belongs to yesterday.
 if(localDate(when)!==date)return
 const row=await saveLocalHabit(habit({id:'queue-water',user_id:owner,reminder:{time,browser:true,enabledAt:new Date(now-600000).toISOString()}}))
 let data=await sweepNotifications(owner,now)
 assert.equal(data.preferences.values.enabled,false)
 assert.equal(data.eligible.length,1)
 const alert=data.eligible[0]
 assert.equal(await claimBrowserDelivery('another-owner',alert.id),null)
 const token=await claimBrowserDelivery(owner,alert.id)
 assert.ok(token)
 assert.equal(await claimBrowserDelivery(owner,alert.id),null)
 await finishBrowserDelivery(owner,token,'accepted')
 data=await sweepNotifications(owner,now)
 assert.equal(data.inbox.length,1)
 assert.equal(await claimBrowserDelivery(owner,alert.id),null)
 await changeNotification(owner,alert.id,'dismissed',alert.revision)
 assert.equal((await sweepNotifications(owner,now)).eligible.length,0)
 const saved=await saveLocalHabit({...row,reminder:null},{expectedRevision:row.revision})
 assert.equal(saved.reminder,null)
 assert.equal(await claimBrowserDelivery(owner,alert.id,true),null)
 assert.equal((await readNotifications(owner)).inbox.length,1)
 assert.equal((await sweepNotifications('another-owner',now)).inbox.length,0)
})

test('disabling or completing a due habit blocks a queued device alert before it is claimed',async()=>{
 const owner='changed-reminder-owner',now=Date.now(),when=new Date(now-120000)
 if(localDate(when)!==date)return
 const time=`${String(when.getHours()).padStart(2,'0')}:${String(when.getMinutes()).padStart(2,'0')}`
 let h=await saveLocalHabit(habit({id:'changed-water',user_id:owner,reminder:{time,browser:true,enabledAt:new Date(now-600000).toISOString()}}))
 const first=(await sweepNotifications(owner,now)).eligible[0]
 h=await saveLocalHabit({...h,reminder:{...h.reminder,browser:false}},{expectedRevision:h.revision})
 assert.equal(await claimBrowserDelivery(owner,first.id),null)
 h=await saveLocalHabit({...h,reminder:{...h.reminder,browser:true}},{expectedRevision:h.revision})
 await recordHabitProgress(owner,h.id,{quantity:5})
 assert.equal(await claimBrowserDelivery(owner,first.id),null)
 assert.equal((await sweepNotifications(owner,now)).eligible.length,0)
})

const automatic={mode:'automatic',startTime:'09:00',endTime:'18:00',browser:true,enabledAt:new Date(at('08:00')).toISOString()}
test('automatic schedule divides the range by daily target and excludes the end time',()=>{
 assert.deepEqual(habitReminderTimes(automatic,3),['09:00','12:00','15:00'])
 assert.deepEqual(habitReminderTimes(automatic,1),['09:00'])
 assert.deepEqual(habitReminderTimes({...automatic,startTime:'09:00',endTime:'09:10'},3),['09:00','09:03','09:06'])
 assert.deepEqual(habitReminderTimes({...automatic,startTime:'23:57',endTime:'23:59'},2),['23:57','23:58'])
})
test('invalid ranges, fractional targets and sub-minute schedules are rejected without allocating huge arrays',()=>{
 for(const [startTime,endTime,count] of [['18:00','09:00',3],['09:00','09:00',3],['bad','18:00',3],['09:00','18:00',1.5],['09:00','09:02',3],['09:00','18:00',1000000000],['09:00','18:00',0]])assert.throws(()=>habitReminderTimes({...automatic,startTime,endTime},count))
})
test('manual times sort without mutating input and reject duplicate or empty times',()=>{
 const reminder={...automatic,mode:'manual',times:['15:00','09:00','12:00']}
 assert.deepEqual(habitReminderTimes(reminder,3),['09:00','12:00','15:00'])
 assert.deepEqual(reminder.times,['15:00','09:00','12:00'])
 for(const times of [[],['09:00','09:00'],['24:00']])assert.throws(()=>habitReminderTimes({...reminder,times},3))
 assert.deepEqual(editableHabitReminder(habit().reminder).times,['10:00'])
})
test('each automatic/manual slot has a distinct identity, latest-only catch-up and completed targets stop later alerts',()=>{
 const row=habit({targetQuantity:3,reminder:automatic})
 assert.equal(habitReminderCandidates(source(row),at('08:59')).length,0)
 const first=habitReminderCandidates(source(row),at('09:00'))[0]
 const second=habitReminderCandidates(source(row),at('12:00'))[0]
 const third=habitReminderCandidates(source(row),at('15:00'))[0]
 assert.notEqual(first.occurrence,second.occurrence);assert.notEqual(second.occurrence,third.occurrence)
 assert.deepEqual(habitReminderCandidates(source(row),at('17:00')).map(item=>item.occurrence),[third.occurrence])
 assert.equal(habitReminderCandidates(source(row,[{date,quantity:3,target:3,trackingType:'quantity',completed:true}]),at('15:00')).length,0)
 const manual={...row,reminder:{...automatic,mode:'manual',times:['10:00','14:00']}}
 assert.equal(habitReminderCandidates(source(manual),at('12:00'))[0].occurrence,`${date}:10:00`)
})
test('current-day target snapshots drive automatic timing when an edited target starts tomorrow',()=>{
 const row=validateHabit(habit({targetQuantity:5,reminder:automatic,scheduleHistory:[{effectiveFrom:date,frequency:'daily',trackingType:'quantity',targetQuantity:3,unit:'glasses'}]}))
 assert.equal(habitReminderCandidates(source(row),at('12:00'))[0].at,at('12:00'))
})
test('multi-slot queue creates distinct records and never repeats the same slot on sweeps',async()=>{
 const owner='multiple-slot-owner',row=await saveLocalHabit(habit({id:'multi-water',user_id:owner,targetQuantity:3,reminder:automatic}))
 const morning=await sweepNotifications(owner,at('09:00'))
 assert.equal(morning.eligible.length,1)
 await sweepNotifications(owner,at('09:01'))
 assert.equal((await readNotifications(owner)).inbox.length,1)
 const midday=await sweepNotifications(owner,at('12:00'))
 assert.equal(midday.inbox.length,2);assert.equal(midday.eligible.length,1)
 assert.equal(midday.eligible[0].at,at('12:00'))
 await recordHabitProgress(owner,row.id,{quantity:3})
 assert.equal((await sweepNotifications(owner,at('15:00'))).eligible.length,0)
 assert.equal((await readNotifications(owner)).inbox.length,2)
})

test('fixed intervals honor hours, daily target and the end-exclusive range',()=>{
 const interval={...automatic,mode:'interval',intervalMinutes:120}
 assert.deepEqual(habitReminderTimes(interval,3),['09:00','11:00','13:00'])
 assert.deepEqual(habitReminderTimes(interval,8),['09:00','11:00','13:00','15:00','17:00'])
 assert.deepEqual(habitReminderTimes({...interval,intervalMinutes:180},10),['09:00','12:00','15:00'])
 assert.deepEqual(habitReminderTimes({...interval,intervalMinutes:1440},3),['09:00'])
 assert.deepEqual(habitReminderTimes({...interval,startTime:'23:00',endTime:'23:59'},3),['23:00'])
})
test('fixed interval rejects invalid or fractional hours/targets and bounds huge targets by the available range',()=>{
 const interval={...automatic,mode:'interval',intervalMinutes:60}
 for(const intervalMinutes of [0,-60,30,90,1500,'120',NaN])assert.throws(()=>habitReminderTimes({...interval,intervalMinutes},3))
 for(const target of [0,-1,1.5,Infinity])assert.throws(()=>habitReminderTimes(interval,target))
 assert.equal(habitReminderTimes(interval,1000000000).length,9)
})
test('fixed interval reminders use distinct due slots and suppress later alerts after daily completion',()=>{
 const row=habit({targetQuantity:3,reminder:{...automatic,mode:'interval',intervalMinutes:120}})
 assert.equal(habitReminderCandidates(source(row),at('10:59'))[0].occurrence,`${date}:09:00`)
 assert.equal(habitReminderCandidates(source(row),at('11:00'))[0].occurrence,`${date}:11:00`)
 assert.equal(habitReminderCandidates(source(row),at('17:00'))[0].occurrence,`${date}:13:00`)
 assert.equal(habitReminderCandidates(source(row,[{date,quantity:3,target:3,trackingType:'quantity',completed:true}]),at('13:00')).length,0)
})

test('existing automatic schedules open as Custom without changing their reminder times or stored source',()=>{
 const input={...automatic},converted=editableHabitReminder(input,3)
 assert.equal(converted.mode,'manual')
 assert.deepEqual(converted.times,['09:00','12:00','15:00'])
 assert.equal(converted.enabledAt,input.enabledAt)
 assert.equal(input.mode,'automatic')
})
