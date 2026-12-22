import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { changeFocus, readPersonal, personalDB } from '../src/lib/personalStore.js'
import { focusDefaults, remainingFocus } from '../src/lib/personal.js'

test('all presets and a custom duration retain accurate pause/resume/reset and exactly-once completion', async () => {
  const db = await personalDB
  for (const name of db.objectStoreNames) await db.clear(name)
  let state = (await readPersonal('duration-test')).focus
  const startTime = Date.parse('2026-11-28T10:00:00Z')
  for (const mode of ['focus','short','long']) {
    for (const minutes of [5,10,15,25,30,45,60,7]) {
      const now = startTime + (await readPersonal('duration-test')).sessions.length * 10000000
      const key = mode === 'focus' ? 'focusMinutes' : mode === 'short' ? 'shortMinutes' : 'longMinutes'
      state = await changeFocus('duration-test','settings',{revision:state.revision,settings:{...focusDefaults,[key]:minutes},now})
      state = await changeFocus('duration-test','start',{revision:state.revision,mode,now})
      assert.equal(state.durationMs,minutes*60000)
      assert.equal(remainingFocus(state,now+2000),minutes*60000-2000)
      state = await changeFocus('duration-test','pause',{revision:state.revision,now:now+2000})
      assert.equal(remainingFocus(state,now+90000),minutes*60000-2000)
      state = await changeFocus('duration-test','resume',{revision:state.revision,now:now+90000})
      assert.equal(state.deadline,now+90000+minutes*60000-2000)
      const runId=state.runId,deadline=state.deadline
      await Promise.all([changeFocus('duration-test','settle',{now:deadline}),changeFocus('duration-test','settle',{now:deadline+1})])
      let snapshot=await readPersonal('duration-test');state=snapshot.focus
      assert.equal(state.status,'finished');assert.equal(remainingFocus(state,deadline),0)
      assert.equal(snapshot.sessions.filter(row=>row.id===runId).length,1)
      assert.equal(snapshot.sessions.find(row=>row.id===runId).elapsedMs,minutes*60000)
      state=await changeFocus('duration-test','reset',{revision:state.revision,now:deadline+2})
      assert.equal(state.remainingMs,minutes*60000);assert.equal(state.status,'idle')
    }
  }
  assert.equal((await readPersonal('duration-test')).sessions.length,24)
})
