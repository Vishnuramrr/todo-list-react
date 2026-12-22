import { test } from 'node:test'
import assert from 'node:assert/strict'
import { completionDate, habitDayStatus, habitRuleOn, habitStreaks, habitWeekStats,
  isHabitScheduled, shiftHabitDate, validateHabit } from '../src/lib/habits.js'

const base = (extra = {}) => validateHabit({ id: 'habit', user_id: 'alice', name: 'Read',
  startDate: '2026-11-01', frequency: 'daily', trackingType: 'completion', ...extra })
const completed = (...dates) => dates.map((date) => ({ date, completed: true }))

test('daily and selected-weekday rules enforce start dates and reject invalid inputs', () => {
  const weekly = base({ frequency: 'weekly', weekdays: [5,1,3,1] })
  assert.deepEqual(weekly.weekdays, [1,3,5])
  assert.equal(isHabitScheduled(weekly,'2026-11-13'),true)
  assert.equal(isHabitScheduled(weekly,'2026-11-12'),false)
  assert.equal(isHabitScheduled(weekly,'2026-10-30'),false)
  for (const changes of [{name:''},{frequency:'monthly'},{frequency:'weekly',weekdays:[]},
    {weekdays:[7]},{weekdays:['1']},{trackingType:'invalid'},{targetQuantity:-1},
    {targetQuantity:Infinity},{targetQuantity:0},{startDate:'2026-02-30'}]) assert.throws(() => base(changes))
})

test('daily streak stays alive while today is open, but breaks after an earlier missed day', () => {
  const habit = base()
  assert.deepEqual(habitStreaks(habit,completed('2026-11-11','2026-11-12'),'2026-11-13'),{currentStreak:2,bestStreak:2})
  assert.deepEqual(habitStreaks(habit,completed('2026-11-11'),'2026-11-13'),{currentStreak:0,bestStreak:1})
  assert.deepEqual(habitStreaks(habit,completed('2026-11-11','2026-11-12','2026-11-13'),'2026-11-13'),{currentStreak:3,bestStreak:3})
})

test('weekly streaks count scheduled occurrences and skip unscheduled days', () => {
  const habit = base({frequency:'weekly',weekdays:[1,3,5]})
  const rows = completed('2026-11-09','2026-11-11')
  assert.equal(habitStreaks(habit,rows,'2026-11-12').currentStreak,2)
  assert.equal(habitStreaks(habit,rows,'2026-11-13').currentStreak,2)
  assert.equal(habitStreaks(habit,rows,'2026-11-14').currentStreak,0)
  assert.equal(habitStreaks(habit,[...rows,...completed('2026-11-13')],'2026-11-15').currentStreak,3)
})

test('best streak uses all history, deduplicates no records silently and excludes future completions', () => {
  const start = '2025-01-01', habit = base({startDate:start})
  const rows = Array.from({length:500},(_,index)=>({date:shiftHabitDate(start,index),completed:true}))
  assert.deepEqual(habitStreaks(habit,rows,shiftHabitDate(start,499)),{currentStreak:500,bestStreak:500})
  assert.equal(habitStreaks(habit,[...rows,...completed(shiftHabitDate(start,500))],shiftHabitDate(start,499)).bestStreak,500)
  assert.equal(habitDayStatus(habit,[rows[0],{...rows[0]}],start).needsReview,true)
})

test('quantity targets remain occurrence snapshots and progress cannot contradict completion', () => {
  const habit = base({ trackingType:'quantity',targetQuantity:10,
    scheduleHistory:[{effectiveFrom:'2026-11-01',frequency:'daily',trackingType:'quantity',targetQuantity:2},
      {effectiveFrom:'2026-11-14',frequency:'daily',trackingType:'quantity',targetQuantity:10}] })
  const row = {date:'2026-11-13',quantity:2,target:2,trackingType:'quantity',completed:true}
  assert.equal(habitDayStatus(habit,[row],'2026-11-13').progress,100)
  assert.equal(habitDayStatus(habit,[row],'2026-11-13').target,2)
  assert.equal(habitRuleOn(habit,'2026-11-14').targetQuantity,10)
  assert.equal(habitDayStatus(habit,[{...row,quantity:-1}],'2026-11-13').needsReview,true)
  assert.equal(habitDayStatus(habit,[{...row,quantity:1.999,completed:true}],'2026-11-13').completed,false)
  assert.ok(habitDayStatus(habit,[{...row,quantity:1.999,completed:true}],'2026-11-13').progress < 100)
})

test('weekly statistics use Monday-to-today and exclude dates before the habit existed', () => {
  const habit=base({startDate:'2026-11-13'})
  assert.deepEqual(habitWeekStats([habit],{habit:completed('2026-11-13')},'2026-11-13'),
    {from:'2026-11-09',to:'2026-11-15',through:'2026-11-13',scheduled:1,completed:1,remaining:0,completionRate:100})
  const weekly=base({frequency:'weekly',weekdays:[1,3,5]})
  assert.equal(habitWeekStats([weekly],{habit:completed('2026-11-09','2026-11-11')},'2026-11-13').completionRate,67)
})

test('schedule edits preserve previous dates and archived history is ignored in streaks', () => {
  const habit=base({frequency:'weekly',weekdays:[1],scheduleHistory:[
    {effectiveFrom:'2026-11-01',frequency:'daily'},
    {effectiveFrom:'2026-11-14',frequency:'weekly',weekdays:[1]},
  ]})
  assert.equal(isHabitScheduled(habit,'2026-11-13'),true)
  assert.equal(isHabitScheduled(habit,'2026-11-14'),false)
  assert.equal(habitStreaks(habit,[{date:'2026-11-12',completed:true,localMeta:{archived:true}}],'2026-11-13').currentStreak,0)
})

test('date helpers preserve calendar dates across boundaries and flag invalid explicit history dates', () => {
  assert.equal(shiftHabitDate('2026-03-08',1),'2026-03-09')
  assert.equal(shiftHabitDate('2026-12-31',1),'2027-01-01')
  assert.equal(completionDate({date:'bad',completed_at:new Date().toISOString()}),null)
  assert.equal(completionDate({completed_at:new Date(2026,10,12,12).toISOString()}),'2026-11-12')
})
