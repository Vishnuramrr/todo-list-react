import { getLocalTasks } from './db.js'
import { taskAliasesFor } from './taskLinks.js'
import { taskIdentities } from './progress.js'
import { readWorkspace } from './workspaceStore.js'

// Resolve ownership before opening the personal write transaction; cross-database
// reads must not cause its checkpoint transaction to auto-commit prematurely.
export async function resolveFocusContext(owner,input){
  if(input==null)return null
  if(typeof input!=='object'||Array.isArray(input))throw new Error('Choose an available task and project.')
  for(const key of ['taskId','projectId'])if(input[key]!=null&&(typeof input[key]!=='string'||input[key].length>300))throw new Error('Choose an available task and project.')
  const context={}
  if(input.taskId){
    const tasks=await getLocalTasks(owner),aliases=await taskAliasesFor(owner),ids=taskIdentities({tasks,aliases})
    const task=tasks.find(row=>ids(row.id).includes(input.taskId))
    if(!task)throw new Error('The selected focus task is unavailable. Choose another task.')
    context.task={id:String(task.id),title:task.title}
  }
  if(input.projectId){
    const project=(await readWorkspace(owner)).projects.find(row=>row.id===input.projectId)
    if(!project)throw new Error('The selected focus project is unavailable. Choose another project.')
    context.project={id:project.id,name:project.name}
  }
  return Object.keys(context).length?context:null
}
