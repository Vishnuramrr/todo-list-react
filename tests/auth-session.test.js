import { test } from 'node:test'
import assert from 'node:assert/strict'
import { observeAuthSession, sessionCheckMessage } from '../src/lib/authSession.js'

const flush = () => new Promise(resolve => setImmediate(resolve))
function harness(options) {
  const reads=[],events=[],sessions=[],errors=[],loading=[]
  let listener,unsubscribed=false
  const auth={getSession:()=>new Promise((resolve,reject)=>reads.push({resolve,reject})),onAuthStateChange:fn=>{listener=fn;return {data:{subscription:{unsubscribe(){unsubscribed=true}}}}}}
  const observer=observeAuthSession(auth,{onSession:value=>sessions.push(value),onEvent:(...args)=>events.push(args),onError:value=>errors.push(value),onLoading:value=>loading.push(value)},options)
  return {reads,events,sessions,errors,loading,observer,emit:(...args)=>listener(...args),get unsubscribed(){return unsubscribed}}
}

test('rejected session checks finish loading, use a safe message and allow explicit retry',async()=>{
  const h=harness()
  try {
    h.reads[0].reject(new Error('Private internal details'))
    await flush()
    assert.equal(h.loading.at(-1),false);assert.equal(h.errors.at(-1),sessionCheckMessage);assert.deepEqual(h.sessions,[])
    const retry=h.observer.retry(),session={user:{id:'alice'}}
    h.reads[1].resolve({data:{session},error:null});await retry
    assert.equal(h.errors.at(-1),'');assert.deepEqual(h.sessions,[session]);assert.equal(h.loading.at(-1),false)
  } finally { h.observer.unsubscribe() }
})

test('recovery and sign-out events invalidate late session responses instead of restoring stale identities',async()=>{
  const h=harness()
  try {
    const recovery={user:{id:'recovery-user'}}
    h.emit('PASSWORD_RECOVERY',recovery)
    h.reads[0].resolve({data:{session:null},error:null});await flush()
    assert.deepEqual(h.sessions,[recovery]);assert.equal(h.events[0][0],'PASSWORD_RECOVERY')
    const retry=h.observer.retry()
    h.emit('SIGNED_OUT',null)
    h.reads[1].resolve({data:{session:{user:{id:'old-user'}}},error:null});await retry
    assert.deepEqual(h.sessions,[recovery,null]);assert.equal(h.errors.at(-1),'')
  } finally { h.observer.unsubscribe() }
})

test('only the latest retry may update session or error state',async()=>{
  const h=harness()
  try {
    const retry=h.observer.retry(),session={user:{id:'current'}}
    h.reads[1].resolve({data:{session},error:null});await retry
    h.reads[0].reject(new Error('Old failure'));await flush()
    assert.deepEqual(h.sessions,[session]);assert.equal(h.errors.at(-1),'')
  } finally { h.observer.unsubscribe() }
})

test('a hanging check times out, ignores late results and can recover through retry',async()=>{
  const h=harness({timeoutMs:10})
  try {
    await new Promise(resolve=>setTimeout(resolve,25))
    assert.equal(h.errors.at(-1),sessionCheckMessage);assert.equal(h.loading.at(-1),false)
    h.reads[0].resolve({data:{session:{user:{id:'late'}}},error:null});await flush()
    assert.deepEqual(h.sessions,[])
    const retry=h.observer.retry();h.reads[1].resolve({data:{session:null},error:null});await retry
    assert.deepEqual(h.sessions,[null]);assert.equal(h.errors.at(-1),'')
  } finally { h.observer.unsubscribe() }
})

test('API error results are handled and disposed observers ignore reads and callbacks',async()=>{
  const h=harness()
  h.reads[0].resolve({data:{session:null},error:{message:'Unavailable'}});await flush()
  assert.equal(h.errors.at(-1),sessionCheckMessage)
  const retry=h.observer.retry()
  h.observer.unsubscribe();assert.equal(h.unsubscribed,true)
  const before=structuredClone({sessions:h.sessions,events:h.events,errors:h.errors,loading:h.loading})
  h.emit('SIGNED_IN',{user:{id:'late'}});h.reads[1].resolve({data:{session:{user:{id:'late'}}},error:null});await retry
  assert.deepEqual({sessions:h.sessions,events:h.events,errors:h.errors,loading:h.loading},before)
})
