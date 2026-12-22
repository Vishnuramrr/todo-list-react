import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planSourceStatus,planSourceSummary } from '../src/lib/planSourceStatus.js'

const date='2026-11-13'
const task={key:'task:local-task',kind:'task',title:'Focus',deadline:date,sourceIds:['local-task']}
const habit={key:'habit:h',kind:'habit',title:'Read',sourceIds:['h']}
const source=()=>({tasks:[{id:'55',user_id:'alice',title:'Focus',deadline:date,completed:false}],aliases:[['local-task','55']],habits:[{id:'h',user_id:'alice',name:'Read',startDate:'2026-11-01',frequency:'daily',trackingType:'quantity',targetQuantity:2}],completions:{h:[{date,trackingType:'quantity',target:2,quantity:1,completed:false}]}})

test('task source status follows aliases and distinguishes pending, changed, completed and unavailable records',()=>{
  const data=source()
  assert.equal(planSourceStatus(task,date,data).state,'pending')
  data.tasks[0].title='New title'
  assert.equal(planSourceStatus(task,date,data).state,'review')
  data.tasks[0].completed=true
  assert.equal(planSourceStatus(task,date,data).state,'completed')
  data.tasks=[]
  assert.equal(planSourceStatus(task,date,data).state,'unavailable')
  assert.equal(planSourceStatus(task,date,null).state,'loading')
})

test('habit status uses the plan date and quantity history, without claiming completion for duplicate or unscheduled occurrences',()=>{
  const data=source()
  assert.equal(planSourceStatus(habit,date,data).state,'pending')
  data.completions.h[0].quantity=2
  assert.equal(planSourceStatus(habit,date,data).state,'completed')
  assert.equal(planSourceStatus(habit,'2026-11-14',data).state,'pending')
  data.completions.h.push({...data.completions.h[0]})
  assert.equal(planSourceStatus(habit,date,data).label,'Review habit history')
  data.habits[0].frequency='weekly';data.habits[0].weekdays=[0]
  assert.equal(planSourceStatus(habit,date,data).label,'Review habit schedule')
  data.habits[0].archived=true
  assert.equal(planSourceStatus(habit,date,data).state,'unavailable')
})

test('source summary is read-only, counts scheduled blocks only and separates unavailable/review records',()=>{
  const data=source();data.tasks[0].completed=true;data.completions.h[0].quantity=2
  data.tasks.push({id:'changed',title:'Changed title',deadline:date,completed:false})
  const plan={date,blocks:[task,habit,{...task,key:'missing',sourceIds:['missing']},{...task,key:'changed',sourceIds:['changed']}],unplaced:[task]}
  const before=structuredClone({data,plan})
  assert.deepEqual(planSourceSummary(plan,data),{total:4,completed:2,pending:0,review:1,unavailable:1,loaded:true})
  assert.deepEqual({data,plan},before)
  assert.equal(planSourceSummary(plan,null).loaded,false)
  assert.equal(planSourceSummary(plan,null).completed,0)
})
