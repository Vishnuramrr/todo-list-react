import { openDB } from 'idb'
import { validateCalendarEvent } from './calendar.js'
import { validateId, validateOwner } from './habits.js'

// Calendar events have no cloud worker and do not change task/habit DB versions.
export const calendarDB = openDB('myspace-calendar', 1, { upgrade(db) {
  db.createObjectStore('events', { keyPath: 'id' }).createIndex('user_id','user_id')
  db.createObjectStore('backups', { keyPath: 'id', autoIncrement: true }).createIndex('user_id','user_id')
  db.createObjectStore('restores', { keyPath: 'key' }).createIndex('user_id','user_id')
} })
function requireFormat(row) { if (row && row.format !== 1) throw new Error('This calendar uses an unsupported format. Saved records are preserved.') }
async function write(owner, reason, callback) {
  validateOwner(owner)
  const db = await calendarDB, tx = db.transaction(['events','backups','restores'],'readwrite',{ durability:'strict' })
  try {
    // Full owner-scoped pre-change checkpoint; retained even for archived events.
    await tx.objectStore('backups').add({ user_id:owner, format:1, created_at:new Date().toISOString(), reason,
      events:await tx.objectStore('events').index('user_id').getAll(owner) })
    const result = await callback(tx)
    await tx.done; return result
  } catch (error) { try { tx.abort() } catch { /* already aborted */ } await tx.done.catch(()=>{}); throw error }
}
export async function readCalendar(owner) {
  validateOwner(owner)
  const db = await calendarDB, tx = db.transaction(['events','backups','restores'],'readonly')
  const events = await tx.objectStore('events').index('user_id').getAll(owner)
  const backups = await tx.objectStore('backups').index('user_id').getAll(owner)
  const restores = await tx.objectStore('restores').index('user_id').getAll(owner)
  await tx.done
  for (const event of events) requireFormat(event)
  return { events:events.filter(event=>!event.archived), backups:backups.reverse().map(backup=>({ id:backup.id, created_at:backup.created_at, reason:backup.reason,
    count:backup.events.filter(event=>!event.archived).length, restored:restores.some(row=>row.backupId===backup.id) })) }
}
export function saveCalendarEvent(owner, input, expectedRevision = null) {
  validateId(input?.id,'Event')
  const values = validateCalendarEvent(input)
  return write(owner,'before-event-save',async tx=> {
    const store=tx.objectStore('events'), previous=await store.get(input.id)
    requireFormat(previous)
    if (previous && (previous.user_id!==owner || previous.archived)) throw new Error('This event is unavailable for this account. Recover deleted events as new copies.')
    if ((previous?.revision ?? null)!==expectedRevision) throw new Error('This event changed in another window. Close and reopen it before saving.')
    const now=new Date().toISOString(), next={ ...values, id:input.id, user_id:owner, format:1, revision:crypto.randomUUID(), created_at:previous?.created_at || now, updated_at:now, archived:false }
    await store.put(next); return next
  })
}
export function deleteCalendarEvent(owner,id,expectedRevision) {
  validateId(id,'Event')
  return write(owner,'before-event-delete',async tx=> {
    const store=tx.objectStore('events'), previous=await store.get(id)
    requireFormat(previous)
    if (!previous || previous.user_id!==owner || previous.archived) throw new Error('This event is unavailable for this account.')
    if (!expectedRevision || previous.revision!==expectedRevision) throw new Error('This event changed. Reopen it before deleting.')
    await store.put({ ...previous, archived:true, revision:crypto.randomUUID(), updated_at:new Date().toISOString() })
    return true
  })
}
export async function exportCalendarBackup(owner,id) {
  validateOwner(owner)
  const row=await (await calendarDB).get('backups',id)
  if (!row || row.user_id!==owner) throw new Error('Calendar checkpoint unavailable for this account.')
  requireFormat(row)
  return { product:'MySpace calendar', ...row }
}
export function checkpointCalendar(owner) { return write(owner,'manual-calendar-checkpoint',async()=>true) }
export function restoreCalendarBackup(owner,id) {
  return write(owner,'before-calendar-recovery',async tx=> {
    const backup=await tx.objectStore('backups').get(id), key=`${owner}:${id}`
    if (!backup || backup.user_id!==owner) throw new Error('Calendar checkpoint unavailable for this account.')
    requireFormat(backup)
    if (await tx.objectStore('restores').get(key)) throw new Error('This checkpoint has already been restored as new copies.')
    const sources=backup.events.filter(event=>!event.archived), ids=[]
    for (const source of sources) {
      if (source.user_id!==owner) throw new Error('Saved calendar ownership does not match.')
      requireFormat(source)
      const values=validateCalendarEvent(source), now=new Date().toISOString(), eventId=crypto.randomUUID()
      await tx.objectStore('events').add({ ...values, title:`${values.title} (recovered)`.slice(0,200), id:eventId, user_id:owner, format:1,
        revision:crypto.randomUUID(), created_at:now, updated_at:now, archived:false, restoredFrom:source.id })
      ids.push(eventId)
    }
    if (!ids.length) throw new Error('This checkpoint has no active events to restore. Archived records remain available in its export.')
    await tx.objectStore('restores').add({ key, user_id:owner, backupId:id, eventIds:ids })
    return ids
  })
}
