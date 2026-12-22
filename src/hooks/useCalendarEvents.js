import { useCallback, useEffect, useRef, useState } from 'react'
import { checkpointCalendar, deleteCalendarEvent, exportCalendarBackup, readCalendar, restoreCalendarBackup, saveCalendarEvent } from '../lib/calendarStore'

export function useCalendarEvents(owner) {
  const [state,setState]=useState({ owner:null,events:[],backups:[],loading:true,error:'' })
  const [busy,setBusy]=useState(null)
  const active=useRef(owner); active.current=owner
  const mounted=useRef(true), generation=useRef(0), channel=useRef(null)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++}},[])
  const reload=useCallback(async()=> {
    if (!owner) return
    const request=++generation.current, current=()=>mounted.current && active.current===owner && request===generation.current
    try {
      const snapshot=await readCalendar(owner)
      if(current())setState({owner,...snapshot,loading:false,error:''})
    } catch(error) {
      if(current())setState(old=>({...(old.owner===owner?old:{events:[],backups:[]}),owner,loading:false,error:error.message}))
      throw error
    }
  },[owner])
  useEffect(()=> {
    const load=()=>{void reload().catch(()=>{})}
    load()
    const connection=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('myspace-calendar'):null
    channel.current=connection
    const listener=event=>{if(event.data?.owner===owner)load()}
    connection?.addEventListener('message',listener);window.addEventListener('focus',load)
    return()=>{generation.current++;connection?.close();channel.current=null;window.removeEventListener('focus',load)}
  },[owner,reload])
  async function mutate(action) {
    if(!owner || active.current!==owner || !mounted.current)throw new Error('Reopen the calendar for the current account.')
    setBusy(owner)
    try {
      const result=await action()
      if(mounted.current && active.current===owner){channel.current?.postMessage({owner});await reload().catch(()=>{})}
      return result
    } finally {if(mounted.current && active.current===owner)setBusy(null)}
  }
  const visible=state.owner===owner
  return {events:visible?state.events:[],backups:visible?state.backups:[],loading:!visible || state.loading,error:visible?state.error:'',saving:busy===owner,reload,
    save:(input,revision)=>mutate(()=>saveCalendarEvent(owner,input,revision)),
    remove:event=>mutate(()=>deleteCalendarEvent(owner,event.id,event.revision)),
    checkpoint:()=>mutate(()=>checkpointCalendar(owner)),
    restore:id=>mutate(()=>restoreCalendarBackup(owner,id)),
    inspect:id=>exportCalendarBackup(owner,id),
  }
}
