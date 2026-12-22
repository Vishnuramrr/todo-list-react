import { test } from 'node:test'
import assert from 'node:assert/strict'
import { browserPermission,closeBrowserReminders,displayBrowserReminder,requestBrowserReminders } from '../src/lib/browserReminders.js'

test('permission is explicit and failed service-worker access falls back to a generic standard notification',async()=>{
  const created=[];let requests=0
  class LocalNotification{static permission='default';static async requestPermission(){requests++;this.permission='granted';return 'granted'}constructor(title,options){this.title=title;this.options=options;this.closed=false;created.push(this)}close(){this.closed=true;this.onclose?.()}}
  globalThis.window={Notification:LocalNotification,focus(){}}
  globalThis.Notification=LocalNotification
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:{getRegistration:async()=>{throw new Error('file:// unsupported')}}}})
  assert.equal(browserPermission(),'default');assert.equal(requests,0)
  await assert.rejects(displayBrowserReminder('alice',{id:'one',title:'Private title',message:'Private notes'},false,()=>true),/permission/)
  assert.equal(requests,0);await requestBrowserReminders();assert.equal(requests,1)
  await displayBrowserReminder('alice',{id:'one',title:'Private title',message:'Private notes'},false,()=>true)
  assert.equal(created.length,1);assert.equal(created[0].options.body,'You have a local reminder. Open MySpace to review it.')
  await closeBrowserReminders('bob');assert.equal(created[0].closed,false)
  await closeBrowserReminders('alice');assert.equal(created[0].closed,true)
})
test('service-worker delivery checks current ownership and cleanup closes only the matching account tags',async()=>{
  let shown=0,closedA=false,closedB=false
  Notification.permission='granted'
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:{getRegistration:async()=>({active:true,showNotification:async()=>{shown++},getNotifications:async()=>[{tag:'myspace:alice:one',close(){closedA=true}},{tag:'myspace:bob:two',close(){closedB=true}}]})}}})
  await assert.rejects(displayBrowserReminder('alice',{id:'one',title:'Title',message:'Notes'},false,()=>false),/Account/)
  assert.equal(shown,0)
  await displayBrowserReminder('alice',{id:'one',title:'Title',message:'Notes'},true,()=>true)
  assert.equal(shown,1)
  await closeBrowserReminders('alice');assert.equal(closedA,true);assert.equal(closedB,false)
})
