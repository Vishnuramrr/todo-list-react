export * from '../../src/lib/preferenceStore.js?direct'
import { readPreferences as actualRead } from '../../src/lib/preferenceStore.js?direct'

// Hold a completed read outside its transaction so newer real IndexedDB reads
// and writes can finish first. Only the isolated test server uses this alias.
export async function readPreferences(owner, legacy) {
  const snapshot = await actualRead(owner, legacy)
  const gate = window.preferenceReadGate
  if (gate?.owner === owner && !gate.entered) {
    gate.entered = true
    try {
      await gate.promise
      if (gate.fail) throw Error('Synthetic old preference read failure')
    } finally { gate.finished = true }
  }
  return snapshot
}
