import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPwaUpdateStore } from '../src/lib/pwaUpdates.js'

test('update notifications never activate a waiting worker, even after dismissal or external activation',()=>{
  const store=createPwaUpdateStore();let callbacks,registrations=0,activations=0,notifications=0
  const stop=store.subscribe(()=>notifications++)
  const register=options=>{registrations++;callbacks=options;return()=>activations++}
  store.start(register);store.start(register)
  assert.equal(registrations,1);assert.equal(store.getSnapshot(),'idle')
  callbacks.onNeedRefresh();assert.equal(store.getSnapshot(),'ready')
  store.dismiss();assert.equal(store.getSnapshot(),'idle')
  callbacks.onNeedReload();assert.equal(store.getSnapshot(),'ready')
  assert.equal(activations,0);assert.equal(notifications,3)
  stop();store.dismiss();assert.equal(notifications,3)
})

test('registration failures are nonfatal and can be dismissed without exposing errors',()=>{
  const store=createPwaUpdateStore()
  store.start(()=>{throw new Error('internal registration details')})
  assert.equal(store.getSnapshot(),'error');store.dismiss();assert.equal(store.getSnapshot(),'idle')
  const asynchronous=createPwaUpdateStore();let callbacks
  asynchronous.start(options=>{callbacks=options})
  callbacks.onRegisterError(new Error('internal registration details'))
  assert.equal(asynchronous.getSnapshot(),'error')
})
