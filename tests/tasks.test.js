import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateTask, filterTasks, nextOccurrence, taskDetails } from '../src/lib/tasks.js'

const task = { id: 'one', title: 'Plan a trip', priority: 'Medium', completed: false, deadline: '2026-01-31',
  details: { startDate: '2026-01-30', project: 'Travel', category: 'Personal', tags: ['holiday'], status: 'pending', recurrence: 'monthly' } }

test('task validation rejects impossible dates and inverted date ranges', () => {
  assert.throws(() => validateTask({ ...task, deadline: '2026-02-30' }), /valid date/)
  assert.throws(() => validateTask({ ...task, deadline: '2026-01-01' }), /on or after/)
  assert.throws(() => validateTask({ ...task, title: ' ' }), /task name/)
  assert.throws(() => validateTask({ ...task, priority: 'Critical' }), /priority/)
})
test('search includes tags, project labels and notes and filters combine', () => {
  assert.equal(filterTasks([task], { search: 'holiday', category: 'Personal', priority: 'Medium' }).length, 1)
  assert.equal(filterTasks([task], { project: 'Work' }).length, 0)
  assert.equal(filterTasks([task], { status: 'Completed' }).length, 0)
})
test('deadline and priority sorting keep undated tasks at the end', () => {
  const tasks = [task, { ...task, id: 'two', deadline: null, priority: 'Low' }, { ...task, id: 'three', priority: 'High', deadline: '2026-01-01' }]
  assert.deepEqual(filterTasks(tasks, { sort: 'deadline' }).map((item) => item.id), ['three', 'one', 'two'])
  assert.deepEqual(filterTasks(tasks, { sort: 'priority' }).map((item) => item.id), ['three', 'one', 'two'])
})
test('monthly recurrence clamps the month end and resets checklist completion', () => {
  const next = nextOccurrence({ ...task, details: { ...task.details, subtasks: [{ id: 'a', title: 'Book hotel', completed: true }] } })
  assert.equal(next.deadline, '2026-02-28')
  assert.equal(next.details.startDate, '2026-02-28')
  assert.equal(next.completed, false)
  assert.equal(next.details.subtasks[0].completed, false)
  assert.equal(nextOccurrence({ ...task, details: { ...task.details, nextOccurrenceCreated: true } }), null)
})
test('completed task state overrides an old board status', () => {
  assert.equal(taskDetails({ ...task, completed: true }).status, 'completed')
})

test('recurrence without a deadline schedules the next task after its start date', () => {
  const next = nextOccurrence({ ...task, deadline: null, details: { ...task.details, startDate: '2027-01-10', recurrence: 'daily' } }, '2026-11-11')
  assert.equal(next.deadline, '2027-01-11')
  assert.equal(next.details.startDate, '2027-01-11')
  assert.doesNotThrow(() => validateTask(next))
})
