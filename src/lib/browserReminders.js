const open=new Map()
export function browserPermission(){return typeof window!=='undefined' && 'Notification' in window?Notification.permission:'unavailable'}
export async function requestBrowserReminders(){if(browserPermission()==='unavailable')throw new Error('Browser notifications are unavailable here. In-app reminders still work.');return Notification.requestPermission()}
export async function displayBrowserReminder(owner,row,previews,current){
  if(browserPermission()!=='granted')throw new Error('Browser notification permission is not granted.')
  const tag=`myspace:${encodeURIComponent(owner)}:${row.id}`,body=previews?`${row.title} — ${row.message}`:'You have a local reminder. Open MySpace to review it.'
  let registration
  try{registration=await navigator.serviceWorker?.getRegistration?.()}catch{/* file:// Electron profiles may reject service-worker access; use the constructor fallback. */}
  if(!current())throw new Error('Account or notification settings changed before delivery.')
  if(registration?.active)await registration.showNotification('MySpace reminder',{body,tag,icon:'./myspace-192.png'})
  else{const notification=new Notification('MySpace reminder',{body,tag});open.set(tag,notification);notification.onclick=()=>{if(current())window.focus();notification.close();open.delete(tag)};notification.onclose=()=>open.delete(tag)}
}
export async function closeBrowserReminders(owner){const prefix=`myspace:${encodeURIComponent(owner)}:`;for(const [tag,notification]of open)if(tag.startsWith(prefix)){notification.close();open.delete(tag)}try{const registration=await navigator.serviceWorker?.getRegistration?.();for(const notification of await registration?.getNotifications?.()||[])if(notification.tag.startsWith(prefix))notification.close()}catch{/* Browser may not provide access to existing notifications. */}}
