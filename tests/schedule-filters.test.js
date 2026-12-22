import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filterScheduleItems,selectVisibleWork } from '../src/lib/scheduleFilters.js'

const rows=[{key:'a',kind:'task',title:'Café planning',completed:true,notes:'Secret note'},
  {key:'b',kind:'habit',title:'Read daily',completed:false},
  {key:'c',kind:'event',title:'Planning review'}]

test('title search normalizes Unicode and case, combines source/completion filters and excludes notes',()=>{
  const before=structuredClone(rows)
  assert.deepEqual(filterScheduleItems(rows,{query:' CAFE\u0301 '}).map(row=>row.key),['a'])
  assert.deepEqual(filterScheduleItems(rows,{query:'planning'}).map(row=>row.key),['a','c'])
  assert.deepEqual(filterScheduleItems(rows,{query:'planning',hideCompleted:true}).map(row=>row.key),['c'])
  assert.deepEqual(filterScheduleItems(rows,{kind:'habit'}).map(row=>row.key),['b'])
  assert.deepEqual(filterScheduleItems(rows,{query:'Secret note'}),[])
  assert.equal(filterScheduleItems(rows,{query:'   '}).length,3)
  assert.deepEqual(rows,before)
})

test('visible work selection preserves hidden items and estimates are not touched by filters',()=>{
  const selected=['a'],visible=filterScheduleItems(rows,{kind:'habit'})
  assert.deepEqual(selectVisibleWork(selected,visible,true),['a','b'])
  assert.deepEqual(selectVisibleWork(['a','b'],visible,false),['a'])
  assert.deepEqual(selectVisibleWork(['a','b'],visible,true),['a','b'])
  assert.deepEqual(selected,['a'])
  assert.deepEqual(selectVisibleWork(selected,[],false),['a'])
})
