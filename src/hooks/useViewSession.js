import { useMemo,useRef } from 'react'
import { createViewSessionMemory } from '../lib/viewSession'

export function useViewSession(owner){
  const memory=useRef(null)
  if(!memory.current)memory.current=createViewSessionMemory()
  const session=useMemo(()=>memory.current.open(owner),[owner])
  return {snapshot:session.snapshot,remember:session.remember,read:()=>session.snapshot}
}
