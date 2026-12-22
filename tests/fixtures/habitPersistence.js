export * from '../../src/lib/habitPersistence.js?direct'
import { getHabitSnapshot as actualSnapshot } from '../../src/lib/habitPersistence.js?direct'

// Delay a completed read, not an IndexedDB request/transaction. This reproduces
// a late account response without weakening production persistence behavior.
export async function getHabitSnapshot(owner) {
  const snapshot = await actualSnapshot(owner)
  if (window.habitReadGate?.owner === owner) {
    const gate = window.habitReadGate
    gate.entered = true
    await gate.promise
  }
  return snapshot
}
