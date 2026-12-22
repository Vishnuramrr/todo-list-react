import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filterSavedPlans } from '../src/lib/planLibrary.js'

const plans=[{id:'a',date:'2026-11-13',name:'Café day',updated_at:'2026-11-14T09:00:00Z'},
  {id:'b',date:'2026-12-01',name:'Recovered ideas',restored:true,updated_at:'2026-11-13T09:00:00Z'},
  {id:'c',date:'2026-11-12',updated_at:'2026-11-15T09:00:00Z'},
  {id:'archived',date:'2026-11-13',name:'Café day',archived:true,updated_at:'2026-11-16T09:00:00Z'}]

test('saved-plan filters combine Unicode name/date search and recovered copy type without mutating plans',()=>{
  const before=structuredClone(plans)
  assert.deepEqual(filterSavedPlans(plans,{query:' CAFE\u0301 '}).map(row=>row.id),['a'])
  assert.deepEqual(filterSavedPlans(plans,{query:'2026-11'}).map(row=>row.id),['c','a'])
  assert.deepEqual(filterSavedPlans(plans,{type:'recovered',date:'2026-12-01'}).map(row=>row.id),['b'])
  assert.deepEqual(filterSavedPlans(plans,{type:'standard'}).map(row=>row.id),['c','a'])
  assert.deepEqual(filterSavedPlans(plans,{query:'Daily plan'}).map(row=>row.id),['c'])
  assert.deepEqual(plans,before)
})

test('saved-plan sorting is explicit and filters can hide all matches without removing records',()=>{
  assert.deepEqual(filterSavedPlans(plans,{sort:'date-asc'}).map(row=>row.id),['c','a','b'])
  assert.deepEqual(filterSavedPlans(plans,{sort:'date-desc'}).map(row=>row.id),['b','a','c'])
  assert.deepEqual(filterSavedPlans(plans,{query:'no such plan'}),[])
  assert.equal(filterSavedPlans(plans).length,3)
})
