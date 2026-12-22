// Real service-worker updates on an isolated loopback origin and Electron session.
const {app,BrowserWindow,session}=require('electron')
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict')
app.commandLine.appendSwitch('disable-gpu')
// Keep the isolated session alive between closing old tabs and reopening offline.
app.on('window-all-closed',()=>{})
let server,release=1,activatedRelease=0
const windows=[]
app.whenReady().then(async()=>{
  const root=path.resolve(__dirname,'../dist')
  server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost'),name=decodeURIComponent(url.pathname)
      if(name==='/__activation'){activatedRelease=Math.max(activatedRelease,Number(url.searchParams.get('release')));res.writeHead(200);res.end();return}
      const file=path.resolve(root,'.'+(name==='/'?'/index.html':name))
      if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
      let bytes=await fs.readFile(file)
      if(name==='/sw.js')bytes=Buffer.concat([bytes,Buffer.from(`\nself.addEventListener('activate',event=>event.waitUntil(fetch('/__activation?release=${release}')));\n`)])
      const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'}[path.extname(file)]||'application/octet-stream'
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(bytes)
    }catch{res.writeHead(404);res.end()}
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin=`http://127.0.0.1:${server.address().port}`,partition=`pwa-update-${Date.now()}`,isolated=session.fromPartition(partition)
  // No auth/provider traffic: this test never contacts Supabase or OpenAI.
  isolated.webRequest.onBeforeRequest((details,callback)=>callback({cancel:details.url.startsWith('http')&&!details.url.startsWith(origin+'/')}))
  const errors=[]
  function create(){const win=new BrowserWindow({show:false,width:1000,height:800,webPreferences:{partition,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});windows.push(win);win.webContents.on('console-message',e=>{if(e.level==='error'&&!e.message.includes('net::ERR'))errors.push(e.message)});return win}
  const read=(win,code)=>win.webContents.executeJavaScript(code)
  async function wait(win,code){for(let i=0;i<300;i++){if(await read(win,code))return;await new Promise(resolve=>setTimeout(resolve,50))}throw Error('Timed out: '+code)}
  async function reload(win){const loaded=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));win.reload();await loaded}
  const first=create();await first.loadURL(origin+'/')
  await wait(first,"!!document.querySelector('input[type=email]')")
  await read(first,'navigator.serviceWorker.ready.then(()=>true)')
  await reload(first)
  await wait(first,"!!navigator.serviceWorker.controller&&!!document.querySelector('input[type=email]')")
  const second=create();await second.loadURL(origin+'/');await wait(second,"!!navigator.serviceWorker.controller&&!!document.querySelector('input[type=email]')")
  const firstOrigin=await read(first,'performance.timeOrigin'),secondOrigin=await read(second,'performance.timeOrigin')
  for(const win of [first,second])await read(win,"window.unsavedPwaDraft='Keep my unsaved work';true")
  // Actual task-store sentinel, isolated from every user browser/profile.
  await wait(first,"indexedDB.databases().then(rows=>rows.some(row=>row.name==='daily-task-manager'))")
  await read(first,"new Promise((resolve,reject)=>{const request=indexedDB.open('daily-task-manager');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('tasks','readwrite');tx.objectStore('tasks').put({id:'pwa-preservation-test',user_id:'isolated-test-owner',title:'Preserve local task across updates',completed:false});tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error)}})")
  release=2
  await read(first,'navigator.serviceWorker.getRegistration().then(reg=>reg.update()).then(()=>true)')
  await wait(first,"navigator.serviceWorker.getRegistration().then(reg=>!!reg.waiting)")
  await wait(first,"document.querySelector('[aria-label=\"App update notice\"]')?.textContent.includes('An update is ready')")
  assert.equal(await read(first,'performance.timeOrigin'),firstOrigin)
  assert.equal(await read(second,'performance.timeOrigin'),secondOrigin)
  for(const win of [first,second])assert.equal(await read(win,'window.unsavedPwaDraft'),'Keep my unsaved work')
  await read(first,"Array.from(document.querySelectorAll('.ms-update-notice button')).find(el=>el.textContent==='Not now').click()")
  assert.equal(await read(first,'!!document.querySelector(".ms-update-notice")'),false)
  assert.equal(await read(first,'navigator.serviceWorker.getRegistration().then(reg=>!!reg.waiting)'),true)
  console.log('PASS a real second service worker waits, notifies and can be dismissed without reloading either open tab')
  // Simulate an external activation (e.g. an older tab). The explicit reload callback must still keep both pages intact.
  await read(second,"navigator.serviceWorker.getRegistration().then(reg=>{reg.waiting.postMessage({type:'SKIP_WAITING'});return true})")
  await wait(first,"navigator.serviceWorker.getRegistration().then(reg=>!reg.waiting&&reg.active?.state==='activated')")
  await wait(first,"!!document.querySelector('.ms-update-notice')")
  assert.equal(await read(first,'performance.timeOrigin'),firstOrigin)
  assert.equal(await read(second,'performance.timeOrigin'),secondOrigin)
  for(const win of [first,second])assert.equal(await read(win,'window.unsavedPwaDraft'),'Keep my unsaved work')
  console.log('PASS external activation does not force a reload or discard either tab’s unsaved state')
  // A later version activates normally after all old clients close.
  release=3
  await read(first,'navigator.serviceWorker.getRegistration().then(reg=>reg.update()).then(()=>true)')
  await wait(first,"navigator.serviceWorker.getRegistration().then(reg=>!!reg.waiting)")
  first.destroy();second.destroy()
  for(let i=0;i<300&&activatedRelease<3;i++)await new Promise(resolve=>setTimeout(resolve,50))
  assert.equal(activatedRelease,3)
  const reopened=create();await reopened.loadURL(origin+'/')
  await wait(reopened,"!!navigator.serviceWorker.controller&&!!document.querySelector('input[type=email]')")
  await wait(reopened,"navigator.serviceWorker.getRegistration().then(reg=>!reg.waiting&&reg.active?.state==='activated')")
  const taskRead="new Promise((resolve,reject)=>{const request=indexedDB.open('daily-task-manager');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('tasks','readonly'),record=tx.objectStore('tasks').get('pwa-preservation-test');record.onsuccess=()=>resolve(record.result);tx.oncomplete=()=>db.close()}})"
  assert.equal((await read(reopened,taskRead)).title,'Preserve local task across updates')
  await isolated.enableNetworkEmulation({offline:true})
  await reload(reopened);await wait(reopened,"!!document.querySelector('input[type=email]')")
  assert.equal((await read(reopened,taskRead)).title,'Preserve local task across updates')
  assert.deepEqual(errors,[])
  console.log('PASS closing all clients permits activation; reopening offline loads cached assets and preserves IndexedDB task data')
  reopened.destroy();await new Promise(resolve=>server.close(resolve));app.exit(0)
}).catch(async error=>{console.error(error);for(const win of windows)if(!win.isDestroyed())win.destroy();if(server)server.close();app.exit(1)})
