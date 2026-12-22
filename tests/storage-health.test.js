import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readStorageHealth, storageBytes } from '../src/lib/storageHealth.js'

test('storage inspection reports browser estimates and persistence without permission or mutation calls',async()=>{
  const calls=[]
  const storage={estimate(){calls.push('estimate');return {usage:85,quota:100}},persisted(){calls.push('persisted');return true},persist(){throw Error('Must not request permission')}}
  assert.deepEqual(await readStorageHealth({storage}),{status:'available',usage:85,quota:100,percent:85,persistent:true})
  assert.deepEqual(calls,['estimate','persisted'])
})
test('unsupported, rejected and malformed estimates do not invent zero usage',async()=>{
  assert.deepEqual(await readStorageHealth({storage:{}}),{status:'unsupported',usage:null,quota:null,percent:null,persistent:null})
  assert.equal((await readStorageHealth({storage:{estimate(){throw Error('Denied')}}})).usage,null)
  for(const estimate of [null,{usage:-1,quota:100},{usage:NaN,quota:Infinity},{usage:'0',quota:'100'}]){
    const result=await readStorageHealth({storage:{estimate:()=>estimate}})
    assert.equal(result.status,'unavailable');assert.equal(result.percent,null);assert.equal(result.usage,null)
  }
})
test('real zero usage is valid; unknown quota and failed persistence remain explicit',async()=>{
  const result=await readStorageHealth({storage:{estimate:()=>({usage:0,quota:100}),persisted(){throw Error('Unavailable')}}})
  assert.deepEqual(result,{status:'available',usage:0,quota:100,percent:0,persistent:null})
  assert.deepEqual(await readStorageHealth({storage:{estimate:()=>({usage:10,quota:0}),persisted:()=>false}}),{status:'unavailable',usage:10,quota:null,percent:null,persistent:false})
})
test('a stalled metadata API times out and later resolves without changing the returned snapshot',async()=>{
  let finish
  const result=await readStorageHealth({storage:{estimate:()=>new Promise(resolve=>{finish=resolve})},timeoutMs:5})
  assert.equal(result.status,'unavailable');assert.equal(result.usage,null)
  finish({usage:50,quota:100});await new Promise(resolve=>setImmediate(resolve))
  assert.equal(result.usage,null)
})
test('byte formatting keeps unavailable values distinct and supports locale-specific numbers',()=>{
  assert.equal(storageBytes(null),null);assert.equal(storageBytes(NaN),null);assert.equal(storageBytes(-1),null)
  assert.equal(storageBytes(0),'0 B');assert.equal(storageBytes(1024),'1 KB');assert.equal(storageBytes(85*1024**2),'85 MB')
  assert.equal(storageBytes(1.5*1024**3,'hi-IN'),'1.5 GB')
})
