// No activation or reload action is exposed: updates wait for all old clients to close.
export function createPwaUpdateStore(){
  let state='idle',started=false
  const listeners=new Set()
  const set=next=>{if(state!==next){state=next;for(const listener of listeners)listener()}}
  return {
    getSnapshot:()=>state,
    subscribe:listener=>{listeners.add(listener);return()=>listeners.delete(listener)},
    dismiss:()=>set('idle'),
    start(register){
      if(started)return
      started=true
      try{register({
        onNeedRefresh:()=>set('ready'),
        // Another tab may activate a worker. Never let the library reload this tab.
        onNeedReload:()=>set('ready'),
        onRegisterError:()=>set('error'),
      })}catch{set('error')}
    },
  }
}
export const pwaUpdates=createPwaUpdateStore()
