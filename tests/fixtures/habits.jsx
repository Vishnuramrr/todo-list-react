import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useHabits } from '../../src/hooks/useHabits'

// Test fixture only. No real accounts, authentication tokens or remote backend.
const OriginalDate = Date
let clock = new OriginalDate(2026,10,13,23,59,59,950).getTime()
window.Date = class extends OriginalDate {
  constructor(...args) { super(...(args.length ? args : [clock])) }
  static now() { return clock }
}
window.setHabitClock = (date) => { clock = new OriginalDate(date).getTime() }
window.habitFetchCount = 0
const originalFetch = window.fetch
window.fetch = (...args) => { window.habitFetchCount++; return originalFetch(...args) }
function Harness() {
  const [owner,setOwner] = useState('test-user')
  const habits = useHabits(owner)
  useEffect(() => { window.habitHarness = { ...habits, owner, setOwner } })
  return <main data-owner={owner}><h1>Habit hook fixture</h1><p>{habits.loading ? 'Loading' : 'Ready'}</p><p>{habits.today}</p><ul>{habits.habits.map((habit) => <li key={habit.id}>{habit.name}</li>)}</ul></main>
}
createRoot(document.getElementById('root')).render(<React.StrictMode><Harness /></React.StrictMode>)
