import { taskReview,taskReviewHistory,validTaskReview } from './insights.js'
import { openDB } from 'idb'
import { dbPromise } from './db.js'
import { personalDB } from './personalStore.js'
import { splitLocalTask } from './taskPersistence.js'
import { validateOwner } from './habits.js'
import { localDate } from './tasks.js'
import { dayChallenges, observations, progressTotals } from './progress.js'

export const progressDB=openDB('myspace-progress',1,{upgrade(db){for(const name of ['awards','bindings'])db.createObjectStore(name,{keyPath:'key'}).createIndex('user_id','user_id');db.createObjectStore('backups',{keyPath:'id',autoIncrement:true}).createIndex('user_id','user_id')}})
const key=(owner,kind,id)=>JSON.stringify([owner,kind,String(id)])
export async function progressSources(owner){
  validateOwner(owner)
  const db=await dbPromise,tx=db.transaction(['tasks','taskMeta','taskAliases','preservationConflicts','habits','habitCompletions','activity'],'readonly')
  const scope=name=>tx.objectStore(name).index('user_id').getAll(owner)
  const raw=await scope('tasks'),metadata=await scope('taskMeta'),aliases=await tx.objectStore('taskAliases').getAll(),aliasKeys=await tx.objectStore('taskAliases').getAllKeys(),conflicts=await scope('preservationConflicts'),habits=await scope('habits'),completions=await scope('habitCompletions'),activity=await scope('activity')
  await tx.done
  const tasks=raw.map(row=>{const split=splitLocalTask(row,metadata.find(meta=>String(meta.task_id)===String(row.id))||{});return {...split.task,localMeta:split.meta}})
  const sessions=await(await personalDB).getAllFromIndex('sessions','user_id',owner)
  return {tasks,habits,completions,sessions,activity,aliases:aliasKeys.flatMap((item,index)=>typeof item==='string' && item.startsWith(`${owner}:`)?[[item.slice(owner.length+1),String(aliases[index])]]:[]),recoveredTasks:conflicts.filter(row=>row.restored_id!=null && !row.kind?.startsWith('backup-habit')).map(row=>String(row.restored_id))}
}
export async function readProgress(owner){validateOwner(owner);const db=await progressDB;const rows=await db.getAllFromIndex('awards','user_id',owner);if(rows.some(row=>row.format!==1))throw new Error('Unsupported progress format. Existing records were preserved.');return rows}
async function reconcileProgress(owner,snapshot,today,recovered=[],restoredHistory=[]){
  const observed=taskReview(owner,snapshot,today)
  const derived=observations(snapshot,today),db=await progressDB,tx=db.transaction(['awards','bindings','backups'],'readwrite',{durability:'strict'})
  try{
    const store=tx.objectStore('awards'),bindingStore=tx.objectStore('bindings'),before=await store.index('user_id').getAll(owner),bindings=await bindingStore.index('user_id').getAll(owner)
    if(before.some(row=>row.format!==1) || bindings.some(row=>row.format!==1))throw new Error('Unsupported progress format. Saved records are preserved.')
    const backups=await tx.objectStore('backups').index('user_id').getAll(owner)
    if(backups.some(row=>row.observations!==undefined&&(!Array.isArray(row.observations)||row.observations.some(item=>!validTaskReview(item,owner)))))derived.issues.push('Some overdue observations need review. Original checkpoints are preserved.')
    let history=taskReviewHistory(owner,backups),historyChanged=false
    if(!Array.isArray(restoredHistory))throw new Error('Saved overdue observations need review.')
    for(const row of restoredHistory){
      if(!validTaskReview(row,owner)||row.date>today)throw new Error('Saved overdue observations need review.')
      if(!history.some(existing=>existing.date===row.date)){history.push(row);historyChanged=true}
    }
    const previous=history.find(row=>row.date===today)
    if(!previous||(Date.parse(observed.at)>=Date.parse(previous.at)&&['total','pending','overdue'].some(key=>previous[key]!==observed[key]))){history=history.filter(row=>row.date!==today);history.push(observed);historyChanged=true}
    history.sort((a,b)=>a.date.localeCompare(b.date))
    let checkpoint=false
    const preserve=async()=>{if(!checkpoint){await tx.objectStore('backups').add({user_id:owner,format:1,created_at:new Date().toISOString(),awards:before,bindings,observations:history});checkpoint=true}}
    if(historyChanged)await preserve()
    for(const candidate of [...recovered,...derived.rows]){
      const linked=[]
      const linkAward=async awardKey=>{let award=await store.get(awardKey);const seen=new Set();while(award?.supersededBy){if(seen.has(award.key))throw new Error('Saved progress identity links need review.');seen.add(award.key);award=await store.get(award.supersededBy)}if(award){if(award.user_id!==owner || award.kind!==candidate.kind || award.format!==1)throw new Error('Saved progress ownership or format mismatch.');if(!linked.some(row=>row.key===award.key))linked.push(award)}}
      for(const id of candidate.identities){const binding=await bindingStore.get(key(owner,candidate.kind,id));if(binding)await linkAward(binding.awardKey);await linkAward(key(owner,candidate.kind,id))}
      let award=linked.sort((a,b)=>a.observed_at.localeCompare(b.observed_at)||a.key.localeCompare(b.key))[0]
      if(!award){await preserve();award={key:key(owner,candidate.kind,candidate.identities[0]),user_id:owner,format:1,...candidate,observed_at:new Date().toISOString(),suppressed:false};await store.add(award)}
      for(const duplicate of linked.slice(1)){await preserve();await store.put({...duplicate,suppressed:true,supersededBy:award.key})}
      for(const id of candidate.identities){const bindingKey=key(owner,candidate.kind,id),previous=await bindingStore.get(bindingKey);if(previous?.awardKey!==award.key){await preserve();await bindingStore.put({key:bindingKey,user_id:owner,format:1,awardKey:award.key})}}
    }
    const rows=await store.index('user_id').getAll(owner),dates=[...new Set([...rows.filter(row=>!row.suppressed && row.date).map(row=>row.date),today])]
    for(const date of dates)for(const challenge of dayChallenges(rows,date)){
      const awardKey=key(owner,'challenge',`${date}:${challenge.id}`),previous=await store.get(awardKey),eligible=challenge.value>=challenge.target
      if(eligible && !previous){await preserve();await store.add({key:awardKey,user_id:owner,format:1,kind:'challenge',identities:[`${date}:${challenge.id}`],date,xp:challenge.xp,label:challenge.title,observed_at:new Date().toISOString(),suppressed:false})}
      else if(previous && previous.suppressed===eligible){await preserve();await store.put({...previous,suppressed:!eligible})}
    }
    const awards=await store.index('user_id').getAll(owner)
    await tx.done
    return {snapshot,awards,overdueHistory:history,issues:derived.issues,totals:progressTotals(awards),updatedAt:new Date().toISOString()}
  }catch(error){try{tx.abort()}catch{/* Already aborted. */}await tx.done.catch(()=>{});throw error}
}
export async function refreshProgress(owner,today=localDate()){return reconcileProgress(owner,await progressSources(owner),today)}
export async function progressBackups(owner){validateOwner(owner);return (await(await progressDB).getAllFromIndex('backups','user_id',owner)).reverse().map(row=>({id:row.id,created_at:row.created_at,count:row.awards.length}))}
export async function exportProgressBackup(owner,id){validateOwner(owner);const row=await(await progressDB).get('backups',id);if(!row || row.user_id!==owner)throw new Error('Progress checkpoint unavailable for this account.');return {product:'MySpace progress checkpoint',...row}}
export async function checkpointProgress(owner){
  validateOwner(owner);const db=await progressDB,tx=db.transaction(['awards','bindings','backups'],'readwrite',{durability:'strict'})
  try{const awards=await tx.objectStore('awards').index('user_id').getAll(owner),bindings=await tx.objectStore('bindings').index('user_id').getAll(owner),observations=taskReviewHistory(owner,await tx.objectStore('backups').index('user_id').getAll(owner));await tx.objectStore('backups').add({user_id:owner,format:1,created_at:new Date().toISOString(),awards,bindings,observations});await tx.done;return true}catch(error){try{tx.abort()}catch{/* Already aborted. */}await tx.done.catch(()=>{});throw error}
}
export async function restoreProgressBackup(owner,id){
  const backup=await exportProgressBackup(owner,id)
  if(backup.format!==1)throw new Error('Unsupported progress checkpoint format.')
  const candidates=backup.awards.filter(row=>!row.suppressed && row.kind!=='challenge').map(row=>{
    if(row.user_id!==owner || row.format!==1 || !['task','habit','focus','streak'].includes(row.kind) || !Number.isFinite(row.xp) || row.xp<0 || row.xp>300 || !Array.isArray(row.identities))throw new Error('Saved progress needs review.')
    const identities=[...row.identities]
    for(const binding of backup.bindings.filter(item=>item.awardKey===row.key)){
      const decoded=JSON.parse(binding.key)
      if(binding.user_id!==owner || decoded[0]!==owner || decoded[1]!==row.kind)throw new Error('Saved progress ownership mismatch.')
      identities.push(decoded[2])
    }
    return {kind:row.kind,identities:[...new Set(identities.map(String))],xp:row.xp,date:row.date,minutes:row.minutes,label:row.label}
  })
  return reconcileProgress(owner,await progressSources(owner),localDate(),candidates,backup.observations||[])
}
