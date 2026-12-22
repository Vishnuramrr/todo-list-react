const {app,BrowserWindow}=require('electron')
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises')
app.commandLine.appendSwitch('disable-gpu')
// Keep the runner alive until assertions and server cleanup set the final exit code.
app.on('window-all-closed',()=>{})
let server,window
app.whenReady().then(async()=>{
  const {createServer}=await import('vite'),{default:react}=await import('@vitejs/plugin-react')
  server=await createServer({configFile:false,envDir:false,root:path.resolve(__dirname,'..'),plugins:[react()],cacheDir:path.resolve(__dirname,'../node_modules/.vite-dashboard-current'),optimizeDeps:{entries:['tests/fixtures/index.html']},resolve:{alias:[{find:/^.*\/lib\/supabase(?:\.js)?$/,replacement:path.join(__dirname,'fixtures/supabase.js')}]},server:{host:'127.0.0.1',port:0}})
  await server.listen();const origin=`http://127.0.0.1:${server.httpServer.address().port}`
  window=new BrowserWindow({show:false,width:1440,height:1100,webPreferences:{partition:`dashboard-current-${Date.now()}`,contextIsolation:true,nodeIntegration:false,offscreen:true,backgroundThrottling:false}})
  const errors=[],external=[]
  window.webContents.on('console-message',e=>{if(e.level==='error')errors.push(e.message)})
  window.webContents.session.webRequest.onBeforeRequest((d,callback)=>{const blocked=/^https?:/.test(d.url)&&!d.url.startsWith(origin+'/');if(blocked)external.push(new URL(d.url).origin);callback({cancel:blocked})})
  const evaluate=code=>window.webContents.executeJavaScript(code).catch(error=>{console.error('Evaluation failed:',code.slice(0,800));throw error})
  async function wait(code){for(let i=0;i<200;i++){if(await evaluate(code))return;await new Promise(r=>setTimeout(r,25))}throw Error('Timed out: '+code+'; page: '+await evaluate('document.body.innerText.slice(0,1800)'))}
  async function click(text,selector='button'){await wait(`Array.from(document.querySelectorAll(${JSON.stringify(selector)})).some(el=>el.textContent.trim()===${JSON.stringify(text)}&&!el.disabled)`);await evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find(el=>el.textContent.trim()===${JSON.stringify(text)}&&!el.disabled).click()`)}
  async function fill(label,value){await evaluate(`(()=>{const el=Array.from(document.querySelectorAll('label.ms-field')).find(el=>el.firstChild.textContent.trim()===${JSON.stringify(label)}).querySelector('input,select,textarea');Object.getOwnPropertyDescriptor(el.tagName==='SELECT'?HTMLSelectElement.prototype:el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`)}
  async function snap(name){await evaluate("Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})))");await fs.mkdir(path.join(__dirname,'../test-results'),{recursive:true});await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');const pic=await window.webContents.capturePage();await fs.writeFile(path.join(__dirname,'../test-results/'+name),pic.toPNG())}
  await window.loadURL(origin+'/tests/fixtures/');await wait("!!document.querySelector('input[type=email]')")
  await evaluate("fixture.login()")
  await evaluate("(async()=>{window.taskApi=await import('/src/lib/db.js')})()")
  await wait("(async()=>(await taskApi.getLocalTasks('test-user')).length===3)()")
  await wait("document.querySelector('.dashboard-stat-card strong')?.textContent==='1'")
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.dashboard-stat-card > strong')].map(el=>el.textContent)"),['1','2','1'])
  assert.equal(await evaluate("document.querySelectorAll('.ms-widget-customize,.ms-layout-editor,.ms-widget-edit-controls,.ms-upcoming-widget,.ms-activity-widget').length"),0)
  assert.equal(await evaluate("document.querySelectorAll('.ms-today-widget,.ms-progress-widget').length"),2)
  await evaluate("document.querySelector('.dashboard-today-list input').click()")
  await wait("document.querySelector('.dashboard-stat-card strong').textContent==='2'")
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.dashboard-stat-card > strong')].map(el=>el.textContent)"),['2','1','1'])
  assert.equal(await evaluate("document.querySelector('.ms-progress-ring').getAttribute('aria-valuenow')"),'100')
  assert.equal(await evaluate("document.querySelectorAll('.ms-companion-celebration').length"),0)
  await window.webContents.reload();await wait("document.querySelector('.dashboard-stat-card strong')?.textContent==='2'")
  for(const width of [320,375,760,1440]){
    window.setContentSize(width,1100);window.webContents.enableDeviceEmulation({screenPosition:'desktop',screenSize:{width,height:1100},deviceScaleFactor:1,viewPosition:{x:0,y:0},viewSize:{width,height:1100},scale:1})
    await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    assert.equal(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),true,'dashboard overflow '+width)
  }
  await evaluate("fixture.loginAs({id:'dashboard-empty',email:'empty@example.test',name:'Empty Dashboard'})")
  await wait("document.querySelector('.sidebar-profile strong')?.textContent==='Empty Dashboard'")
  await wait("[...document.querySelectorAll('.dashboard-stat-card > strong')].every(el=>el.textContent==='0')")
  assert.equal(await evaluate("document.querySelector('.ms-today-widget').innerText.includes('Your day starts here')"),true)
  assert.deepEqual(errors,[]);assert.deepEqual(external,[])
  console.log('PASS simplified dashboard real task statistics, completion updates, refresh persistence, removed controls, empty/account states and 320–1440px layouts')
  window.destroy();await server.close();app.exit(0)
}).catch(async error=>{console.error(error);if(window&&!window.isDestroyed())window.destroy();if(server)await server.close();app.exit(1)})
