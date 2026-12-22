import { taskIdentities } from './progress.js'
import { requireDate } from './habits.js'

export const projectStatusLabel = status => ({active:'Active',on_hold:'On hold',done:'Done'}[status]||'Unknown')

export function projectValues(input){
  if(typeof input.name!=='string' || !input.name.trim() || input.name.trim().length>120)throw new Error('Project name must contain 1–120 characters.')
  for(const [key,max] of [['description',1000],['notes',20000],['area',60],['legacyLabel',80]])if(typeof (input[key]??'')!=='string' || (input[key]||'').length>max)throw new Error(`${key} is too long.`)
  if(!['active','done','on_hold'].includes(input.status))throw new Error('Choose a project status.')
  for(const key of ['startDate','deadline'])if(input[key]!==undefined&&input[key]!==''){
    try{requireDate(input[key])}catch{throw new Error('Choose valid project dates.')}
  }
  if(input.startDate&&input.deadline&&input.deadline<input.startDate)throw new Error('Project deadline must not precede its start date.')
  if(!Array.isArray(input.taskRefs) || input.taskRefs.length>500 || input.taskRefs.some(id=>typeof id!=='string' || !id || id.length>300))throw new Error('Use up to 500 valid task links.')
  return {name:input.name.trim(),description:input.description||'',notes:input.notes||'',area:(input.area||'').trim(),legacyLabel:(input.legacyLabel||'').trim(),status:input.status,taskRefs:[...new Set(input.taskRefs)],...(input.startDate!==undefined?{startDate:input.startDate}:{}),...(input.deadline!==undefined?{deadline:input.deadline}:{})}
}
// A view of actual current record timestamps, not a fabricated audit history.
export function projectRecentActivity(project,files,linkedTasks){
  const rows=[{key:'created',label:'Project created',at:project.created_at}]
  if(project.updated_at!==project.created_at)rows.push({key:'updated',label:'Project updated',at:project.updated_at})
  for(const file of files.filter(row=>row.projectId===project.id&&!row.archived))rows.push({key:`file:${file.id}`,label:'Attachment added',title:file.name,at:file.created_at})
  for(const task of linkedTasks)if(task.completed&&task.details?.completedAt)rows.push({key:`task:${task.id}`,label:'Linked task completed',title:task.title,at:task.details.completedAt})
  return rows.filter(row=>typeof row.at==='string'&&Number.isFinite(Date.parse(row.at))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||a.key.localeCompare(b.key)).slice(0,6)
}
export function projectTasks(project,tasks,aliases=[]){
  const identities=taskIdentities({tasks,aliases}),refs=new Set(project.taskRefs),linked=tasks.filter(task=>identities(task.id).some(id=>refs.has(id)) || Boolean(project.legacyLabel && task.details?.project===project.legacyLabel))
  const completed=linked.filter(task=>task.completed).length
  const missing=project.taskRefs.filter(id=>!tasks.some(task=>identities(task.id).includes(id))).length
  return {tasks:linked,completed,total:linked.length,percent:linked.length?Math.round(completed/linked.length*100):0,missing}
}
