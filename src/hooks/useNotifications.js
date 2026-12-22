import { useCallback,useEffect,useRef,useState } from 'react'
import { browserPermission,closeBrowserReminders,displayBrowserReminder } from '../lib/browserReminders'
import { eventReminderForDelivery,browserReminderAllowed,changeNotification,checkpointNotifications,claimBrowserDelivery,exportNotificationBackup,finishBrowserDelivery,markNotificationsRead,readNotifications,restoreNotificationBackup,saveNotificationPreferences,sweepNotifications } from '../lib/notificationStore'

export function useNotifications(owner,taskSignal,focusSignal){
  const [state,setState]=useState({owner:null,data:null,error:'',loading:true}),[busy,setBusy]=useState(null)
  const active=useRef(owner);active.current=owner
  const rerun=useRef(null)
  const mounted=useRef(true),generation=useRef(0),running=useRef(null),channel=useRef(null),enabled=useRef(false)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++}},[])
  const reload=useCallback(async()=>{if(!owner)return;const request=++generation.current,current=()=>mounted.current && active.current===owner && request===generation.current;try{const data=await readNotifications(owner);if(current()){enabled.current=data.preferences.values.enabled&&data.preferences.values.browser;setState({owner,data,error:'',loading:false})}return data}catch(error){if(current())setState(old=>({owner,data:old.owner===owner?old.data:null,error:error.message,loading:false}));throw error}},[owner])
  const sweep=useCallback(async()=>{
    if(!owner)return
    if(running.current===owner){rerun.current=owner;return}
    running.current=owner
    const current=()=>mounted.current&&active.current===owner
    try{
      const data=await sweepNotifications(owner)
      if(!current())return
      enabled.current=data.preferences.values.enabled&&data.preferences.values.browser || data.eligible.some(row=>(row.habitReminder||row.eventReminder)&&row.browser)
      setState({owner,data,error:'',loading:false})
      if(browserPermission()==='granted')for(const row of data.eligible){
        if(!current())break
        const token=await claimBrowserDelivery(owner,row.id)
        if(!token)continue
        try{
          if(!current() || !await browserReminderAllowed(owner,row))throw new Error('Reminder changed before delivery.')
          if(!row.habitReminder && !row.eventReminder && (await readNotifications(owner)).preferences.revision!==data.preferences.revision)throw new Error('Notification preferences changed before delivery.')
          const deliveryRow=row.eventReminder?await eventReminderForDelivery(owner,row):row
          if(!deliveryRow||row.eventReminder&&!deliveryRow.browser)throw new Error('Reminder changed before delivery.')
          await displayBrowserReminder(owner,deliveryRow,row.habitReminder?true:row.eventReminder?deliveryRow.previews:data.preferences.values.previews,current)
          await finishBrowserDelivery(owner,token,'accepted')
        }catch(error){await finishBrowserDelivery(owner,token,current()?'failed':'cancelled',error.message)}
      }
      const fresh=await readNotifications(owner)
      if(current())setState({owner,data:{...fresh,eligible:data.eligible.filter(row=>fresh.inbox.some(saved=>saved.id===row.id&&saved.status==='unread'))},error:'',loading:false})
    }catch(error){if(current()){await reload().catch(()=>{});setState(old=>({...old,error:error.message}))}}
    finally{if(running.current===owner)running.current=null;if(rerun.current===owner&&current()){rerun.current=null;queueMicrotask(()=>{void sweep()})}}
  },[owner,reload])
  useEffect(()=>{void sweep()},[sweep,taskSignal,focusSignal])
  useEffect(()=>{const trigger=()=>{void sweep()},channels=[];for(const name of ['myspace-notifications','myspace-habits','myspace-calendar','myspace-personal'])if(typeof BroadcastChannel!=='undefined'){const connection=new BroadcastChannel(name);connection.addEventListener('message',event=>{if(event.data?.owner===owner)trigger()});channels.push(connection);if(name==='myspace-notifications')channel.current=connection}const timer=setInterval(trigger,30000);window.addEventListener('focus',trigger);document.addEventListener('visibilitychange',trigger);return()=>{generation.current++;clearInterval(timer);channels.forEach(connection=>connection.close());channel.current=null;window.removeEventListener('focus',trigger);document.removeEventListener('visibilitychange',trigger);if(owner)void closeBrowserReminders(owner)}},[owner,sweep])
  async function mutate(action){if(!owner||active.current!==owner||!mounted.current)throw new Error('Reopen notifications for the current account.');setBusy(owner);try{const result=await action();const data=await reload();if(data && (!data.preferences.values.enabled || !data.preferences.values.browser))await closeBrowserReminders(owner);if(active.current===owner){channel.current?.postMessage({owner});void sweep()}return result}catch(error){await reload().catch(()=>{});throw error}finally{if(mounted.current)setBusy(value=>value===owner?null:value)}}
  const data=state.owner===owner?state.data:null
  return {data,loading:state.owner!==owner||state.loading,error:state.owner===owner?state.error:'',saving:busy===owner,unread:data?.inbox.filter(row=>row.status==='unread').length||0,reload:sweep,
    save:(values,revision)=>mutate(()=>saveNotificationPreferences(owner,values,revision)),mark:(row,status)=>mutate(()=>changeNotification(owner,row.id,status,row.revision)),readAll:()=>mutate(()=>markNotificationsRead(owner)),checkpoint:()=>mutate(()=>checkpointNotifications(owner)),inspect:id=>exportNotificationBackup(owner,id),restore:id=>mutate(()=>restoreNotificationBackup(owner,id)),
    retry:row=>mutate(async()=>{const token=await claimBrowserDelivery(owner,row.id,true);if(!token)return;try{await displayBrowserReminder(owner,row,data.preferences.values.previews,()=>mounted.current&&active.current===owner&&enabled.current);await finishBrowserDelivery(owner,token,'accepted')}catch(error){await finishBrowserDelivery(owner,token,'failed',error.message);throw error}})}
}
