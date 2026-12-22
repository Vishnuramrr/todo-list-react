import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createViewSessionMemory } from '../src/lib/viewSession.js'

test('temporary view sessions preserve drafts across reads without sharing mutable snapshots',()=>{
  const memory=createViewSessionMemory(),session=memory.open('alice')
  const original={draft:{id:'plan',blocks:[{minutes:''}]},selected:['task-a']}
  assert.equal(session.remember(original),true)
  original.draft.id='changed outside'
  assert.equal(memory.open('alice').snapshot.draft.id,'plan')
  const read=session.snapshot;read.selected.length=0
  assert.deepEqual(session.snapshot.selected,['task-a'])
})

test('account switches and sign-out discard temporary state and reject late writes from earlier sessions',()=>{
  const memory=createViewSessionMemory(),alice=memory.open('alice')
  alice.remember({draft:'Private draft'})
  const bob=memory.open('bob');assert.equal(bob.snapshot,null)
  assert.equal(alice.remember({draft:'Late reply'}),false)
  assert.equal(alice.snapshot,null)
  bob.remember({selected:'2026-11-13'})
  const aliceAgain=memory.open('alice');assert.equal(aliceAgain.snapshot,null)
  assert.equal(alice.remember({draft:'Old account epoch'}),false)
  aliceAgain.remember({draft:'New session'})
  assert.equal(memory.open(null).snapshot,null)
  assert.equal(aliceAgain.remember({draft:'After sign-out'}),false)
  assert.equal(memory.open(null).remember({draft:'Anonymous'}),false)
})

test('a new app session has no retained state from an earlier memory instance',()=>{
  createViewSessionMemory().open('alice').remember({draft:'Not persisted'})
  assert.equal(createViewSessionMemory().open('alice').snapshot,null)
})
