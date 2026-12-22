import { useCallback,useEffect,useRef,useState } from 'react'
import { addProjectFile,archiveProject,checkpointWorkspace,exportWorkspaceBackup,inspectWorkspaceBackup,projectFile,readWorkspace,removeProjectFile,restoreWorkspaceBackup,saveProject } from '../lib/workspaceStore'
import { taskAliasesFor } from '../lib/taskLinks'

export function useWorkspace(owner,taskSignal){
  const [state,setState]=useState({owner:null,projects:[],files:[],backups:[],aliases:[],error:'',loading:true}),[busy,setBusy]=useState(null)
  const active=useRef(owner);active.current=owner
  const mounted=useRef(true),requests=useRef(0),channel=useRef(null)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;requests.current++}},[])
  const reload=useCallback(async()=>{if(!owner)return;const generation=++requests.current,current=()=>mounted.current && active.current===owner && requests.current===generation;try{const data=await readWorkspace(owner),aliases=await taskAliasesFor(owner);if(current())setState({owner,...data,aliases,error:'',loading:false})}catch(error){if(current())setState(old=>({... (old.owner===owner?old:{projects:[],files:[],backups:[],aliases:[]}),owner,error:error.message,loading:false}));throw error}},[owner])
  useEffect(()=>{void reload().catch(()=>{})},[reload,taskSignal])
  useEffect(()=>{const load=()=>{void reload().catch(()=>{})},connection=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('myspace-workspace'):null;channel.current=connection;connection?.addEventListener('message',event=>{if(event.data?.owner===owner)load()});window.addEventListener('focus',load);return()=>{requests.current++;connection?.close();channel.current=null;window.removeEventListener('focus',load)}},[owner,reload])
  async function mutate(action){if(!owner || active.current!==owner || !mounted.current)throw new Error('Reopen Workspace for the current account.');setBusy(owner);try{const result=await action();if(active.current===owner && mounted.current){channel.current?.postMessage({owner});await reload().catch(()=>{})}return result}catch(error){if(active.current===owner && mounted.current)await reload().catch(()=>{});throw error}finally{if(mounted.current)setBusy(value=>value===owner?null:value)}}
  const visible=state.owner===owner
  return {projects:visible?state.projects:[],files:visible?state.files:[],backups:visible?state.backups:[],aliases:visible?state.aliases:[],loading:!visible||state.loading,error:visible?state.error:'',saving:busy===owner,reload,
    save:(input,revision)=>mutate(()=>saveProject(owner,input,revision)),remove:project=>mutate(()=>archiveProject(owner,project.id,project.revision)),attach:(id,file)=>mutate(()=>addProjectFile(owner,id,file)),removeFile:id=>mutate(()=>removeProjectFile(owner,id)),download:id=>projectFile(owner,id),checkpoint:()=>mutate(()=>checkpointWorkspace(owner)),inspect:id=>inspectWorkspaceBackup(owner,id),exportBackup:id=>exportWorkspaceBackup(owner,id),restore:id=>mutate(()=>restoreWorkspaceBackup(owner,id))}
}
