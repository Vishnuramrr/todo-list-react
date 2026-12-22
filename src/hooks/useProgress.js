import { useCallback, useEffect, useRef, useState } from 'react'
import { refreshProgress, checkpointProgress, exportProgressBackup, progressBackups, restoreProgressBackup } from '../lib/progressStore'

export function useProgress(owner,taskSignal,focusSignal){
  const [state,setState]=useState({owner:null,data:null,error:'',loading:true}),[busy,setBusy]=useState(null)
  const active=useRef(owner);active.current=owner
  const generation=useRef(0),mounted=useRef(true)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++}},[])
  const reload=useCallback(async()=>{
    if(!owner)return
    const request=++generation.current,current=()=>mounted.current && active.current===owner && generation.current===request
    try{const data=await refreshProgress(owner);if(current())setState({owner,data,error:'',loading:false});return data}
    catch(error){if(current())setState(old=>({owner,data:old.owner===owner?old.data:null,error:error.message,loading:false}));throw error}
  },[owner])
  useEffect(()=>{void reload().catch(()=>{})},[reload,taskSignal,focusSignal])
  useEffect(()=>{
    const load=()=>{void reload().catch(()=>{})},channels=[]
    for(const name of ['myspace-habits','myspace-personal','myspace-progress','myspace-workspace'])if(typeof BroadcastChannel!=='undefined'){const channel=new BroadcastChannel(name);channel.addEventListener('message',event=>{if(event.data?.owner===owner)load()});channels.push(channel)}
    const timer=setInterval(load,30000);window.addEventListener('focus',load);document.addEventListener('visibilitychange',load)
    return()=>{generation.current++;clearInterval(timer);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',load);channels.forEach(channel=>channel.close())}
  },[owner,reload])
  async function mutate(action){if(!owner || active.current!==owner || !mounted.current)throw new Error('Reopen progress for the current account.');setBusy(owner);try{await action();const data=await reload();if(typeof BroadcastChannel!=='undefined'){const channel=new BroadcastChannel('myspace-progress');channel.postMessage({owner});channel.close()}return data}finally{if(mounted.current)setBusy(current=>current===owner?null:current)}}
  const visible=state.owner===owner
  return {data:visible?state.data:null,error:visible?state.error:'',loading:!visible || state.loading,saving:busy===owner,reload,backups:()=>progressBackups(owner),inspect:id=>exportProgressBackup(owner,id),checkpoint:()=>mutate(()=>checkpointProgress(owner)),restore:id=>mutate(()=>restoreProgressBackup(owner,id))}
}
