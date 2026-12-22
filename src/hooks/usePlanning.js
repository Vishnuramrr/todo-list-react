import { useCallback,useEffect,useRef,useState } from 'react'
import { getLocalTasks } from '../lib/db'
import { getHabitSnapshot } from '../lib/habitPersistence'
import { calendarDB } from '../lib/calendarStore'
import { taskAliasesFor } from '../lib/taskLinks'
import { refreshPlanCalendar,reflowPlan,reviewReflowPlan } from '../lib/planner'
import { archivePlan,checkpointPlanning,exportPlanningBackup,readPlanning,restorePlanningBackup,savePlan } from '../lib/planningStore'

export async function planningSources(owner){const [tasks,habits,events,aliases]=await Promise.all([getLocalTasks(owner),getHabitSnapshot(owner),(await calendarDB).getAllFromIndex('events','user_id',owner),taskAliasesFor(owner)]);return {tasks,habits:habits.habits,completions:habits.completions,events:events.filter(row=>!row.archived),aliases}}
export function usePlanning(owner,taskSignal){
  const [state,setState]=useState({owner:null,data:null,source:null,error:'',loading:true}),[busy,setBusy]=useState(null)
  const active=useRef(owner);active.current=owner
  const mounted=useRef(true),requests=useRef(0),channel=useRef(null)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;requests.current++}},[])
  const reload=useCallback(async()=>{if(!owner)return;const request=++requests.current,current=()=>mounted.current&&active.current===owner&&request===requests.current;try{const [data,source]=await Promise.all([readPlanning(owner),planningSources(owner)]);if(current())setState({owner,data,source,error:'',loading:false})}catch(error){if(current())setState(old=>({owner,data:old.owner===owner?old.data:null,source:old.owner===owner?old.source:null,error:error.message,loading:false}));throw error}},[owner])
  useEffect(()=>{void reload().catch(()=>{})},[reload,taskSignal])
  useEffect(()=>{const refresh=()=>{void reload().catch(()=>{})},connections=[];for(const name of ['myspace-planning','myspace-habits','myspace-calendar'])if(typeof BroadcastChannel!=='undefined'){const connection=new BroadcastChannel(name);connection.addEventListener('message',event=>{if(event.data?.owner===owner)refresh()});connections.push(connection);if(name==='myspace-planning')channel.current=connection}window.addEventListener('focus',refresh);return()=>{requests.current++;connections.forEach(connection=>connection.close());channel.current=null;window.removeEventListener('focus',refresh)}},[owner,reload])
  async function mutate(action){if(!owner||active.current!==owner||!mounted.current)throw new Error('Reopen planning for the current account.');setBusy(owner);try{const result=await action();if(active.current===owner&&mounted.current){channel.current?.postMessage({owner});await reload().catch(()=>{})}return result}catch(error){if(active.current===owner&&mounted.current)await reload().catch(()=>{});throw error}finally{if(mounted.current)setBusy(value=>value===owner?null:value)}}
  const visible=state.owner===owner
  async function reviewSources(action){
    if(!owner||active.current!==owner||!mounted.current)throw new Error('Reopen planning for the current account.')
    const source=await planningSources(owner)
    if(active.current!==owner||!mounted.current)throw new Error('Reopen planning for the current account.')
    return action(source)
  }
  return {data:visible?state.data:null,source:visible?state.source:null,error:visible?state.error:'',loading:!visible||state.loading,saving:busy===owner,reload,previewReflow:plan=>reviewSources(source=>reflowPlan(plan,source)),reviewReflow:proposal=>reviewSources(source=>reviewReflowPlan(proposal,source)),save:(input,revision)=>mutate(async()=>savePlan(owner,refreshPlanCalendar(input,await planningSources(owner)),revision)),remove:plan=>mutate(()=>archivePlan(owner,plan.id,plan.revision)),checkpoint:()=>mutate(()=>checkpointPlanning(owner)),inspect:id=>exportPlanningBackup(owner,id),restore:id=>mutate(()=>restorePlanningBackup(owner,id))}
}
