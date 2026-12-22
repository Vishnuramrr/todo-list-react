import { resolveFocusContext } from './focusContext.js'
import { openDB } from 'idb'
import { validateId, validateOwner } from './habits.js'
import { focusDefaults, focusSettings, journalValues, remainingFocus } from './personal.js'
import { localDate } from './tasks.js'

export const personalDB=openDB('myspace-personal',1,{upgrade(db){
  for(const name of ['entries','sessions'])db.createObjectStore(name,{keyPath:'id'}).createIndex('user_id','user_id')
  db.createObjectStore('focus',{keyPath:'user_id'})
  db.createObjectStore('backups',{keyPath:'id',autoIncrement:true}).createIndex('user_id','user_id')
  db.createObjectStore('restores',{keyPath:'key'}).createIndex('user_id','user_id')
}})
const format=row=>{if(row && row.format!==1)throw new Error('Unsupported personal-data format. Saved records are preserved.')}
const initial=owner=>({user_id:owner,format:1,revision:null,status:'idle',mode:'focus',settings:{...focusDefaults},durationMs:1500000,remainingMs:1500000,deadline:null,cycles:0,runId:null})
async function capture(tx,owner){return {entries:await tx.objectStore('entries').index('user_id').getAll(owner),sessions:await tx.objectStore('sessions').index('user_id').getAll(owner),focus:await tx.objectStore('focus').get(owner) || null}}
async function write(owner,reason,callback){
  validateOwner(owner)
  const db=await personalDB,tx=db.transaction(['entries','sessions','focus','backups','restores'],'readwrite',{durability:'strict'})
  try{
    await tx.objectStore('backups').add({user_id:owner,format:1,reason,created_at:new Date().toISOString(),payload:await capture(tx,owner)})
    const result=await callback(tx)
    await tx.done;return result
  }catch(error){try{tx.abort()}catch{/* Already aborted. */}await tx.done.catch(()=>{});throw error}
}
export async function readPersonal(owner){
  validateOwner(owner)
  const db=await personalDB,tx=db.transaction(['entries','sessions','focus','backups','restores'],'readonly')
  const records=await capture(tx,owner),backups=await tx.objectStore('backups').index('user_id').getAll(owner),restores=await tx.objectStore('restores').index('user_id').getAll(owner)
  await tx.done
  for(const row of [...records.entries,...records.sessions,records.focus])format(row)
  return {entries:records.entries.filter(row=>!row.archived).sort((a,b)=>b.date.localeCompare(a.date)||b.updated_at.localeCompare(a.updated_at)),sessions:records.sessions.sort((a,b)=>b.ended_at.localeCompare(a.ended_at)),focus:records.focus || initial(owner),backups:backups.reverse().map(row=>({id:row.id,reason:row.reason,created_at:row.created_at,entries:row.payload.entries.filter(entry=>!entry.archived).length,sessions:row.payload.sessions.length,restored:restores.some(item=>item.backupId===row.id)}))}
}
export function saveJournal(owner,input,revision=null){
  validateId(input?.id,'Entry');const values=journalValues(input)
  return write(owner,'before-journal-save',async tx=>{
    const store=tx.objectStore('entries'),previous=await store.get(input.id);format(previous)
    if(previous && (previous.user_id!==owner || previous.archived))throw new Error('This entry is unavailable for this account.')
    if((previous?.revision ?? null)!==revision)throw new Error('This entry changed in another window. Close and reopen it to review the latest version.')
    const now=new Date().toISOString(),next={...values,id:input.id,user_id:owner,format:1,revision:crypto.randomUUID(),created_at:previous?.created_at || now,updated_at:now,archived:false}
    await store.put(next);return next
  })
}
export function deleteJournal(owner,id,revision){
  validateId(id,'Entry')
  return write(owner,'before-journal-delete',async tx=>{
    const store=tx.objectStore('entries'),previous=await store.get(id);format(previous)
    if(!previous || previous.user_id!==owner || previous.archived)throw new Error('Entry unavailable for this account.')
    if(!revision || previous.revision!==revision)throw new Error('Entry changed. Reopen it before deleting.')
    await store.put({...previous,archived:true,revision:crypto.randomUUID(),updated_at:new Date().toISOString()});return true
  })
}
async function recordSession(tx,state,now,outcome){
  const remaining=remainingFocus(state,now),elapsedMs=state.durationMs-remaining
  const ended=outcome==='completed'?state.deadline:now
  if(state.runId && !await tx.objectStore('sessions').get(state.runId))await tx.objectStore('sessions').add({id:state.runId,user_id:state.user_id,format:1,mode:state.mode,outcome,elapsedMs,plannedMs:state.durationMs,...(state.context?{context:state.context}:{}),started_at:state.started_at,ended_at:new Date(ended).toISOString(),date:localDate(new Date(ended))})
  return {...state,status:outcome==='completed'?'finished':'idle',remainingMs:outcome==='completed'?0:state.durationMs,deadline:null,runId:null,cycles:state.cycles+(outcome==='completed' && state.mode==='focus'?1:0)}
}
export async function changeFocus(owner,action,{revision,mode,settings,context,now=Date.now()}={}){
  if(!Number.isFinite(now))throw new Error('Invalid timer clock.')
  const resolved=action==='start'?await resolveFocusContext(owner,context):null
  return write(owner,`before-focus-${action}`,async tx=>{
    const store=tx.objectStore('focus');let state=await store.get(owner) || initial(owner);format(state)
    if(action==='settle'){
      if(state.status!=='running' || state.deadline>now)return state
    }else if(state.revision!==revision)throw new Error('Focus timer changed in another window. Reload it before continuing.')
    // An expired run always completes first, even if Pause/Stop arrived late.
    if(state.status==='running' && state.deadline<=now)state=await recordSession(tx,state,now,'completed')
    if(action==='settings'){
      if(['running','paused'].includes(state.status))throw new Error('Pause and end the current session before changing durations.')
      state={...state,settings:focusSettings(settings)}
      state.durationMs=state.settings[state.mode==='focus'?'focusMinutes':state.mode==='short'?'shortMinutes':'longMinutes']*60000;state.remainingMs=state.durationMs;state.status='idle'
    }else if(action==='start'){
      if(['running','paused'].includes(state.status))throw new Error('A focus or break session is already active.')
      if(!['focus','short','long'].includes(mode))throw new Error('Choose a focus, short break or long break session.')
      const durationMs=state.settings[mode==='focus'?'focusMinutes':mode==='short'?'shortMinutes':'longMinutes']*60000
      state={...state,mode,durationMs,remainingMs:durationMs,deadline:now+durationMs,status:'running',runId:crypto.randomUUID(),started_at:new Date(now).toISOString(),context:resolved}
    }else if(action==='reset'){
      if(['running','paused'].includes(state.status))state=await recordSession(tx,state,now,'stopped')
      state={...state,status:'idle',remainingMs:state.durationMs,deadline:null,runId:null,context:null}
    }else if(action==='pause' && state.status==='running')state={...state,remainingMs:remainingFocus(state,now),deadline:null,status:'paused'}
    else if(action==='resume'){
      if(state.status!=='paused')throw new Error('Only a paused timer can resume.')
      state={...state,status:'running',deadline:now+state.remainingMs}
    }else if(action==='stop' && ['running','paused'].includes(state.status))state=await recordSession(tx,state,now,'stopped')
    else if(!['settle','pause','stop','settings','start'].includes(action))throw new Error('Unsupported focus action.')
    state={...state,revision:crypto.randomUUID()};await store.put(state);return state
  })
}
export function checkpointPersonal(owner){return write(owner,'manual-personal-checkpoint',async()=>true)}
export async function exportPersonalBackup(owner,id){validateOwner(owner);const row=await(await personalDB).get('backups',id);if(!row || row.user_id!==owner)throw new Error('Checkpoint unavailable for this account.');format(row);return {product:'MySpace Focus and Journal',...row}}
export function restorePersonalBackup(owner,id){
  return write(owner,'before-personal-recovery',async tx=>{
    const backup=await tx.objectStore('backups').get(id),key=`${owner}:${id}`
    if(!backup || backup.user_id!==owner)throw new Error('Checkpoint unavailable for this account.');format(backup)
    if(await tx.objectStore('restores').get(key))throw new Error('Checkpoint already restored as new copies.')
    const ids=[],now=new Date().toISOString()
    for(const entry of backup.payload.entries.filter(row=>!row.archived)){
      format(entry);if(entry.user_id!==owner)throw new Error('Saved entry ownership mismatch.')
      const values=journalValues(entry),newId=crypto.randomUUID()
      await tx.objectStore('entries').add({...values,title:`${values.title} (recovered)`.slice(0,200),id:newId,user_id:owner,format:1,revision:crypto.randomUUID(),created_at:now,updated_at:now,archived:false,restoredFrom:entry.id});ids.push(newId)
    }
    for(const session of backup.payload.sessions){
      format(session);if(session.user_id!==owner || !Number.isFinite(session.elapsedMs) || session.elapsedMs<0)throw new Error('Saved focus history needs review.')
      const newId=crypto.randomUUID();await tx.objectStore('sessions').add({...session,id:newId,recovered:true,restoredFrom:session.id});ids.push(newId)
    }
    if(!ids.length)throw new Error('No entries or sessions to restore. Export retains saved timer settings; active timers are never restarted by recovery.')
    await tx.objectStore('restores').add({key,user_id:owner,backupId:id,ids});return ids
  })
}
