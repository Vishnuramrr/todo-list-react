import { useCallback, useEffect, useRef, useState } from 'react'
import { changeFocus, checkpointPersonal, deleteJournal, exportPersonalBackup, readPersonal, restorePersonalBackup, saveJournal } from '../lib/personalStore'
import { remainingFocus } from '../lib/personal'

export function usePersonal(owner){
  const [state,setState]=useState({owner:null,entries:[],sessions:[],focus:null,backups:[],error:'',loading:true})
  const [busy,setBusy]=useState(null),[now,setNow]=useState(Date.now)
  const active=useRef(owner);active.current=owner
  const mounted=useRef(true),generation=useRef(0),channel=useRef(null),settling=useRef(false),failedRun=useRef(null)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++}},[])
  const reload=useCallback(async()=>{
    if(!owner)return
    const request=++generation.current,current=()=>mounted.current && active.current===owner && request===generation.current
    try{const snapshot=await readPersonal(owner);if(current()){setState({owner,...snapshot,error:'',loading:false});setNow(Date.now());failedRun.current=null}}
    catch(error){if(current())setState(old=>({... (old.owner===owner?old:{entries:[],sessions:[],focus:null,backups:[]}),owner,error:error.message,loading:false}));throw error}
  },[owner])
  useEffect(()=>{
    const load=()=>{void reload().catch(()=>{})};load()
    const connection=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('myspace-personal'):null
    channel.current=connection
    connection?.addEventListener('message',event=>{if(event.data?.owner===owner)load()})
    window.addEventListener('focus',load)
    return()=>{generation.current++;connection?.close();channel.current=null;window.removeEventListener('focus',load)}
  },[owner,reload])
  const visible=state.owner===owner,focus=visible?state.focus:null
  useEffect(()=>{if(!owner)return;const timer=setInterval(()=>setNow(Date.now()),focus?.status==='running'?500:60000);return()=>clearInterval(timer)},[focus?.status,owner])
  useEffect(()=>{
    if(focus?.status!=='running' || focus.deadline>now || settling.current || failedRun.current===focus.runId)return
    settling.current=true
    void changeFocus(owner,'settle').then(async()=>{if(mounted.current && active.current===owner){channel.current?.postMessage({owner});await reload()}}).catch(error=>{if(mounted.current && active.current===owner){failedRun.current=focus.runId;setState(old=>({...old,error:error.message}))}}).finally(()=>{settling.current=false})
  },[focus,now,owner,reload])
  async function mutate(action){
    if(!owner || active.current!==owner || !mounted.current)throw new Error('Reopen this page for the current account.')
    setBusy(owner)
    try{const result=await action();if(mounted.current && active.current===owner){channel.current?.postMessage({owner});await reload().catch(()=>{})}return result}
    catch(error){if(mounted.current && active.current===owner)await reload().catch(()=>{});throw error}
    finally{if(mounted.current && active.current===owner)setBusy(null)}
  }
  return {entries:visible?state.entries:[],sessions:visible?state.sessions:[],focus,backups:visible?state.backups:[],now,remaining:remainingFocus(focus,now),loading:!visible || state.loading,error:visible?state.error:'',saving:busy===owner,reload,
    focusAction:(action,options={})=>mutate(()=>changeFocus(owner,action,{...options,revision:focus?.revision})),
    saveEntry:(input,revision)=>mutate(()=>saveJournal(owner,input,revision)),removeEntry:entry=>mutate(()=>deleteJournal(owner,entry.id,entry.revision)),
    checkpoint:()=>mutate(()=>checkpointPersonal(owner)),inspect:id=>exportPersonalBackup(owner,id),restore:id=>mutate(()=>restorePersonalBackup(owner,id))}
}
