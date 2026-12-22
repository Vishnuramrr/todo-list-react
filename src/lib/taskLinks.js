import { dbPromise } from './db.js'
import { validateOwner } from './habits.js'

export async function taskAliasesFor(owner){
  validateOwner(owner)
  const tx=(await dbPromise).transaction('taskAliases','readonly'),keys=await tx.store.getAllKeys(),values=await tx.store.getAll();await tx.done
  return keys.flatMap((key,index)=>typeof key==='string' && key.startsWith(`${owner}:`)?[[key.slice(owner.length+1),String(values[index])]]:[])
}
