import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exportEventCalendar,exportPlanCalendar } from '../src/lib/calendarExport.js'
import { generatePlan,plannerDefaults } from '../src/lib/planner.js'

const date='2026-11-13',now='2026-11-13T09:10:11.123Z'
const event=extra=>({id:'meeting',title:'Review',startDate:date,endDate:date,allDay:false,startTime:'09:00',endTime:'10:00',notes:'PRIVATE EVENT NOTES',reminder:15,...extra})
const unfold=value=>value.replace(/\r\n /g,'')

test('event export handles inclusive all-day dates, full multi-day events, range selection and privacy without mutating records',()=>{
  const events=[event(),event({id:'away',allDay:true,startDate:'2026-11-12',endDate:'2026-11-14'}),event({id:'hidden',archived:true}),event({id:'outside',startDate:'2026-12-01',endDate:'2026-12-01'})],before=structuredClone(events)
  const contents=unfold(exportEventCalendar(events,date,date,now))
  assert.equal((contents.match(/BEGIN:VEVENT/g)||[]).length,2)
  assert.match(contents,/DTSTART:20261113T090000\r\nDTEND:20261113T100000/)
  assert.match(contents,/DTSTART;VALUE=DATE:20261112\r\nDTEND;VALUE=DATE:20261115/)
  assert.match(contents,/DTSTAMP:20261113T091011Z/)
  for(const field of ['PRIVATE EVENT NOTES','DESCRIPTION:','ATTENDEE:','ORGANIZER:','BEGIN:VALARM','METHOD:'])assert.equal(contents.includes(field),false)
  assert.deepEqual(events,before)
  assert.throws(()=>exportEventCalendar([],date,date),/no calendar items/)
  assert.throws(()=>exportEventCalendar(events,date,'2026-11-12'),/range/)
})

test('event export ignores invalid reminder metadata without changing the saved event',()=>{
  const saved=event({reminder:'invalid'}),before=structuredClone(saved)
  const contents=exportEventCalendar([saved],date,date,now)
  assert.match(contents,/DTSTART:20261113T090000/)
  assert.equal(contents.includes('BEGIN:VALARM'),false)
  assert.deepEqual(saved,before)
})

test('calendar text escapes delimiters/newlines and folds Unicode lines by UTF-8 bytes without corrupting content',()=>{
  const title='தமிழ் 🌱,'.repeat(12)+';\\\nBEGIN:VALARM',contents=exportEventCalendar([event({title})],date,date,now)
  assert.equal(contents.endsWith('END:VCALENDAR\r\n'),true)
  for(const line of contents.split('\r\n'))assert.ok(Buffer.byteLength(line,'utf8')<=75)
  assert.equal(contents.includes('\uFFFD'),false)
  const unfolded=unfold(contents)
  assert.equal(unfolded.includes('\\,')&&unfolded.includes('\\;')&&unfolded.includes('\\nBEGIN:VALARM'),true)
  assert.equal(unfolded.split('\r\n').includes('BEGIN:VALARM'),false)
  assert.equal((unfolded.match(/BEGIN:VEVENT/g)||[]).length,1)
})

test('plan export contains only placed advisory blocks with stable IDs and does not save or alter the plan',()=>{
  const source={tasks:[{id:'task',title:'Focus',completed:false,details:{notes:'PRIVATE TASK NOTES'}}],habits:[],completions:{},aliases:[],events:[]}
  const plan={...generatePlan(source,{...plannerDefaults,date},['task:task'],{},date),id:'plan-a'},before=structuredClone(plan)
  plan.unplaced=[{title:'PRIVATE UNPLACED TITLE',key:'task:other',minutes:25}]
  const contents=unfold(exportPlanCalendar(plan,now))
  assert.match(contents,/DTSTART:20261113T090000\r\nDTEND:20261113T092500/)
  assert.match(contents,/TRANSP:TRANSPARENT/)
  assert.equal(contents.includes('PRIVATE TASK NOTES')||contents.includes('PRIVATE UNPLACED TITLE'),false)
  assert.equal(contents.match(/UID:[^\r]+/)[0],unfold(exportPlanCalendar(plan,'2026-11-14')).match(/UID:[^\r]+/)[0])
  plan.unplaced=[];assert.deepEqual(plan,before)
  assert.throws(()=>exportPlanCalendar({...plan,blocks:[]}),/no calendar items/)
})
