import { openDB } from 'idb'
import { validateOwner } from './habits.js'
import { getLocalTasks } from './db.js'
import { getHabitSnapshot } from './habitPersistence.js'
import { calendarDB } from './calendarStore.js'
import { personalDB } from './personalStore.js'
import { taskAliasesFor } from './taskLinks.js'
import { notificationDefaults,notificationValues,reminderCandidates,sameReminder } from './notifications.js'

export const notificationDB=openDB('myspace-notifications',1,{upgrade(db){db.createObjectStore('preferences',{keyPath:'user_id'});for(const name of ['inbox','deliveries'])db.createObjectStore(name,{keyPath:'id'}).createIndex('user_id','user_id');db.createObjectStore('backups',{keyPath:'id',autoIncrement:true}).createIndex('user_id','user_id')}})
const defaultPref=owner=>({user_id:owner,format:1,revision:null,enabledSince:null,values:{...notificationDefaults}})
const format=row=>{if(row && row.format!==1)throw new Error('Unsupported notification format. Saved records remain preserved.')}
async function capture(tx,owner){return {preferences:await tx.objectStore('preferences').get(owner)||defaultPref(owner),inbox:await tx.objectStore('inbox').index('user_id').getAll(owner),deliveries:await tx.objectStore('deliveries').index('user_id').getAll(owner)}}
async function write(owner,reason,action){validateOwner(owner);const tx=(await notificationDB).transaction(['preferences','inbox','deliveries','backups'],'readwrite',{durability:'strict'});let saved=false;const preserve=async()=>{if(!saved){await tx.objectStore('backups').add({user_id:owner,format:1,reason,created_at:new Date().toISOString(),payload:await capture(tx,owner)});saved=true}};try{const result=await action(tx,preserve);await tx.done;return result}catch(error){try{tx.abort()}catch{/* Already aborted. */}await tx.done.catch(()=>{});throw error}}
export async function readNotifications(owner){validateOwner(owner);const tx=(await notificationDB).transaction(['preferences','inbox','deliveries','backups'],'readonly'),data=await capture(tx,owner),backups=await tx.objectStore('backups').index('user_id').getAll(owner);await tx.done;for(const row of [data.preferences,...data.inbox,...data.deliveries])format(row);return {...data,inbox:data.inbox.filter(row=>!row.supersededBy).sort((a,b)=>b.at-a.at),backups:backups.reverse().map(row=>({id:row.id,created_at:row.created_at,count:row.payload.inbox.length}))}}
export function saveNotificationPreferences(owner,values,revision){const validated=notificationValues(values);return write(owner,'before-notification-preferences',async(tx,preserve)=>{const previous=await tx.objectStore('preferences').get(owner)||defaultPref(owner);format(previous);if(previous.revision!==revision)throw new Error('Notification preferences changed in another window. Reload before saving.');await preserve();const next={user_id:owner,format:1,revision:crypto.randomUUID(),values:validated,enabledSince:validated.enabled?previous.values.enabled?previous.enabledSince:new Date().toISOString():previous.enabledSince};await tx.objectStore('preferences').put(next);return next})}
export async function notificationSources(owner){const tasks=await getLocalTasks(owner),habits=await getHabitSnapshot(owner),events=await(await calendarDB).getAllFromIndex('events','user_id',owner),sessions=await(await personalDB).getAllFromIndex('sessions','user_id',owner),aliases=await taskAliasesFor(owner);return {tasks,habits:habits.habits,completions:habits.completions,events:events.filter(row=>!row.archived),sessions,aliases}}
export async function sweepNotifications(owner,now=Date.now()){
  const initial=await readNotifications(owner)
  const candidates=reminderCandidates(await notificationSources(owner),initial.preferences,now)
  await write(owner,'before-reminder-reconciliation',async(tx,preserve)=>{const pref=await tx.objectStore('preferences').get(owner)||defaultPref(owner);if(pref.revision!==initial.preferences.revision)return;const store=tx.objectStore('inbox'),existing=await store.index('user_id').getAll(owner)
    for(const candidate of candidates){const matches=existing.filter(row=>!row.supersededBy && sameReminder(row,candidate)),primary=matches[0];if(!primary){await preserve();const record={...candidate,id:crypto.randomUUID(),user_id:owner,format:1,status:'unread',revision:crypto.randomUUID(),created_at:new Date().toISOString(),historical:false};await store.add(record);existing.push(record)}else{const ids=[...new Set([...primary.sourceIds,...candidate.sourceIds])];if(ids.length!==primary.sourceIds.length){await preserve();await store.put({...primary,sourceIds:ids})}for(const duplicate of matches.slice(1)){await preserve();await store.put({...duplicate,supersededBy:primary.id})}}}
  })
  const data=await readNotifications(owner)
  return {...data,eligible:data.inbox.filter(row=>row.status==='unread' && !row.historical && candidates.some(candidate=>sameReminder(candidate,row)))}
}
export function changeNotification(owner,id,status,revision){if(!['read','dismissed'].includes(status))throw new Error('Invalid notification action.');return write(owner,'before-notification-action',async(tx,preserve)=>{const row=await tx.objectStore('inbox').get(id);if(!row || row.user_id!==owner)throw new Error('Notification unavailable for this account.');if(row.revision!==revision)throw new Error('Notification changed. Reload before continuing.');await preserve();await tx.objectStore('inbox').put({...row,status,revision:crypto.randomUUID()});return true})}
export function markNotificationsRead(owner){return write(owner,'before-notification-read-all',async(tx,preserve)=>{for(const row of await tx.objectStore('inbox').index('user_id').getAll(owner))if(row.status==='unread'){await preserve();await tx.objectStore('inbox').put({...row,status:'read',revision:crypto.randomUUID()})}return true})}
// Recheck the live habit before dispatching; stored inbox flags alone never grant delivery.
export async function eventReminderForDelivery(owner,row) {
  const events=await(await calendarDB).getAllFromIndex('events','user_id',owner),data=await readNotifications(owner)
  return reminderCandidates({habits:[],tasks:[],completions:{},events,sessions:[],aliases:[]},data.preferences).find(candidate=>candidate.eventReminder&&sameReminder(candidate,row))
}
export async function browserReminderAllowed(owner,row) {
  if(row?.eventReminder)return Boolean((await eventReminderForDelivery(owner,row))?.browser)
  if(row?.habitReminder){
    const data=await getHabitSnapshot(owner)
    return reminderCandidates({habits:data.habits,completions:data.completions},defaultPref(owner)).some(candidate=>candidate.browser && sameReminder(candidate,row))
  }
  const data=await readNotifications(owner)
  return data.preferences.values.enabled && data.preferences.values.browser
}
export async function claimBrowserDelivery(owner,id,retry=false){const current=await(await notificationDB).get('inbox',id);if(!current || current.user_id!==owner || !await browserReminderAllowed(owner,current))return null;return write(owner,'before-browser-delivery',async(tx,preserve)=>{const pref=await tx.objectStore('preferences').get(owner),row=await tx.objectStore('inbox').get(id);if((!row?.habitReminder && !row?.eventReminder && (!pref?.values.enabled || !pref.values.browser)) || !row || row.user_id!==owner || row.status!=='unread' || row.historical || row.supersededBy)return null;const previous=await tx.objectStore('deliveries').get(id);if(previous && !(retry && ['failed','cancelled'].includes(previous.status)))return null;await preserve();const token={id,user_id:owner,format:1,attemptId:crypto.randomUUID(),status:'attempting',attempted_at:new Date().toISOString()};await tx.objectStore('deliveries').put(token);return token})}
export function finishBrowserDelivery(owner,token,status,message=''){return write(owner,'after-browser-delivery',async(tx,preserve)=>{const row=await tx.objectStore('deliveries').get(token.id);if(!row || row.user_id!==owner || row.attemptId!==token.attemptId)return false;await preserve();await tx.objectStore('deliveries').put({...row,status,message});return true})}
export function checkpointNotifications(owner){return write(owner,'manual-notification-checkpoint',async(_tx,preserve)=>{await preserve();return true})}
export async function exportNotificationBackup(owner,id){validateOwner(owner);const row=await(await notificationDB).get('backups',id);if(!row || row.user_id!==owner)throw new Error('Notification checkpoint unavailable for this account.');format(row);return {product:'MySpace notifications',...row}}
export async function restoreNotificationBackup(owner,id){const backup=await exportNotificationBackup(owner,id);return write(owner,'before-notification-history-recovery',async(tx,preserve)=>{let count=0;for(const source of backup.payload.inbox){format(source);if(source.user_id!==owner)throw new Error('Saved notification ownership mismatch.');if(!await tx.objectStore('inbox').get(source.id)){await preserve();await tx.objectStore('inbox').add({...source,status:'read',historical:true,revision:crypto.randomUUID()});count++}}return count})}
