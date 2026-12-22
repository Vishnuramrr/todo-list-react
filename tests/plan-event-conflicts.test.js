import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planEventConflicts } from '../src/lib/planEventConflicts.js'
import { plannerDefaults } from '../src/lib/planner.js'

const date='2026-11-16'
const event=(id,startTime,endTime,extra={})=>({id,title:id,startDate:date,endDate:date,allDay:false,startTime,endTime,...extra})
const plan=(blocks,options={})=>({date,options:{...plannerDefaults,...options},blocks,fixed:[{start:540,end:1020,titles:['Stale saved range']}]})

test('conflict summaries show exact event names and clipped overlap times without merging unrelated event titles',()=>{
  const draft=plan([{key:'a',title:'Early work',start:585,end:615,locked:true},{key:'b',title:'Later work',start:630,end:650}])
  const source={events:[event('A','09:00','10:00'),event('B','09:30','11:00'),event('Adjacent','10:50','11:30'),event('Archived','09:00','17:00',{archived:true})]}
  const before=structuredClone({draft,source}),summary=planEventConflicts(draft,source)
  assert.equal(summary.conflicts.length,2)
  assert.equal(summary.conflicts[0].locked,true)
  assert.deepEqual(summary.conflicts[0].overlaps.map(row=>[row.title,row.start,row.end]),[['A',585,600],['B',585,615]])
  assert.deepEqual(summary.conflicts[1].overlaps.map(row=>[row.title,row.start,row.end]),[['B',630,650]])
  assert.equal(summary.invalidEvents,0);assert.equal(summary.invalidBlocks,0)
  assert.deepEqual({draft,source},before)
  assert.equal(planEventConflicts(draft,{events:[]}).conflicts.length,0)
})

test('invalid reminder metadata cannot hide an event from saved-plan conflicts',()=>{
  const draft=plan([{key:'work',title:'Work',start:540,end:570}])
  const source={events:[event('Busy','09:00','10:00',{reminder:'invalid'})]},before=structuredClone(source)
  const summary=planEventConflicts(draft,source)
  assert.equal(summary.conflicts[0].overlaps[0].title,'Busy')
  assert.equal(summary.invalidEvents,0);assert.deepEqual(source,before)
})

test('conflict summaries clip overnight events and respect the plan all-day setting',()=>{
  const draft=plan([{key:'a',title:'Morning work',start:540,end:570}])
  const source={events:[event('Overnight','23:00','09:15',{startDate:'2026-11-15'}),event('Midnight end','22:00','00:00',{startDate:'2026-11-15'}),event('Day off','','',{allDay:true})]}
  assert.deepEqual(planEventConflicts(draft,source).conflicts[0].overlaps.map(row=>[row.title,row.start,row.end]),[['Overnight',540,555]])
  assert.deepEqual(planEventConflicts({...draft,options:{...draft.options,respectAllDay:true}},source).conflicts[0].overlaps.map(row=>[row.title,row.start,row.end]),[['Day off',540,570],['Overnight',540,555]])
})

test('unavailable or malformed data cannot produce an unqualified clear result, and invalid records remain unchanged',()=>{
  const draft=plan([{key:'bad',title:'Invalid draft',start:540,end:540},{key:'good',title:'Valid work',start:600,end:630}])
  const source={events:[event('Broken','invalid','12:00'),event('Valid','10:00','11:00')]},before=structuredClone({draft,source})
  assert.equal(planEventConflicts(draft,null).loaded,false)
  const summary=planEventConflicts(draft,source)
  assert.equal(summary.loaded,true);assert.equal(summary.invalidEvents,1);assert.equal(summary.invalidBlocks,1)
  assert.equal(summary.conflicts[0].title,'Valid work')
  assert.deepEqual({draft,source},before)
  assert.throws(()=>planEventConflicts({...draft,options:{...draft.options,start:'invalid'}},source),/valid local times/)
})
