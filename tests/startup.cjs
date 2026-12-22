// Real client module, deliberately invalid in-memory Vite definitions. No env files are changed/read.
const { app, BrowserWindow } = require('electron')
const assert = require('node:assert/strict')
const path = require('node:path')
app.commandLine.appendSwitch('disable-gpu')
// Keep the runner alive while moving between isolated browser partitions.
app.on('window-all-closed', () => {})
let server, window
app.whenReady().then(async () => {
  const { createServer } = await import('vite')
  const { default: react } = await import('@vitejs/plugin-react')
  for (const [label,url,key] of [['missing','undefined','undefined'],['malformed',JSON.stringify('not-a-url'),JSON.stringify('public-test')]]) {
    server = await createServer({
      configFile: false, envDir: false, root: path.resolve(__dirname, '..'), plugins: [react()],
      cacheDir: path.resolve(__dirname, '..', 'node_modules', `.vite-startup-${label}`),
      optimizeDeps: { entries: ['tests/fixtures/startup.html'] },
      define: { 'import.meta.env.VITE_SUPABASE_URL': url, 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': key },
      server: { host: '127.0.0.1', port: 0 },
    })
    await server.listen()
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`
    window = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: {
      partition: `startup-${label}-${Date.now()}`, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false,
    } })
    const errors = [], external = []
    window.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message) })
    window.webContents.session.webRequest.onBeforeRequest((details, callback) => {
      const blocked = /^https?:/.test(details.url) && !details.url.startsWith(`${origin}/`)
      if (blocked) external.push(new URL(details.url).origin)
      callback({ cancel: blocked })
    })
    const evaluate = code => window.webContents.executeJavaScript(code)
    async function waitFor(code) {
      for (let n = 0; n < 150; n++) {
        if (await evaluate(code)) return
        await new Promise(resolve => setTimeout(resolve, 50))
      }
      throw Error(`Startup condition timed out: ${code}`)
    }
    const address = `${origin}/tests/fixtures/startup.html`
    await window.loadURL(address)
    await waitFor("!!document.querySelector('.ms-connection-setup')")
    assert.equal(await evaluate("!!document.querySelector('input[type=email],.workspace-layout')"), false)
    assert.equal(await evaluate("document.body.innerText.includes('MySpace connection setup needs attention')"), true)
    assert.equal(await evaluate("/not-a-url|public-test/.test(document.body.innerText)"), false)
    const snapshot = "(async()=>{const db=await (await import('/src/lib/db.js')).dbPromise;return Object.fromEntries(await Promise.all([...db.objectStoreNames].map(async name=>[name,{keys:await db.getAllKeys(name),records:await db.getAll(name)}])))})()"
    await evaluate("(async()=>{const db=await (await import('/src/lib/db.js')).dbPromise;await db.put('tasks',{id:'startup-preserved',user_id:'startup-owner',title:'Keep existing work',details:{notes:'Preserve'}});await db.put('syncQueue',{user_id:'startup-owner',type:'insert',taskId:'startup-preserved'});await db.put('backups',{user_id:'startup-owner',reason:'startup sentinel',tasks:[{title:'Keep checkpoint'}]});localStorage.setItem('myspace-startup-marker','keep');localStorage.setItem('react-todo-theme','dark')})()")
    const before = await evaluate(snapshot)
    await evaluate("document.querySelector('[data-language-picker]').value='hi';document.querySelector('[data-language-picker]').dispatchEvent(new Event('change',{bubbles:true}))")
    await waitFor("document.documentElement.lang==='hi' && sessionStorage.getItem('myspace-auth-language')==='hi'")
    assert.match(await evaluate("document.querySelector('.ms-connection-setup').innerText"), /[\u0900-\u097f]/)
    window.setContentSize(320,900)
    window.webContents.enableDeviceEmulation({screenPosition:'desktop',screenSize:{width:320,height:900},deviceScaleFactor:1,viewPosition:{x:0,y:0},viewSize:{width:320,height:900},scale:1})
    await waitFor('innerWidth===320')
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'), true)
    await evaluate("document.activeElement?.blur();document.querySelector('[data-language-picker]').focus()")
    window.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'})
    window.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'})
    await waitFor("document.activeElement===document.querySelector('.ms-connection-setup button')")
    const reloaded = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Reload did not finish')), 10000)
      window.webContents.once('did-finish-load', () => { clearTimeout(timeout); resolve() })
    })
    await evaluate("document.querySelector('.ms-connection-setup button').click()")
    await reloaded
    await waitFor("document.documentElement.lang==='hi' && !!document.querySelector('.ms-connection-setup') && !!document.querySelector('.app.dark')")
    assert.deepEqual(await evaluate(snapshot), before)
    assert.equal(await evaluate("localStorage.getItem('myspace-startup-marker')"), 'keep')
    await window.loadURL(`${address}?storage-blocked=1`)
    await waitFor("!!document.querySelector('.ms-connection-setup')")
    await evaluate("document.querySelector('[data-language-picker]').value='hi';document.querySelector('[data-language-picker]').dispatchEvent(new Event('change',{bubbles:true}))")
    await waitFor("document.documentElement.lang==='hi'")
    assert.deepEqual(await evaluate(snapshot), before)
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
    console.log(`PASS ${label} connection settings show bilingual responsive startup recovery, tolerate blocked storage and preserve tasks/queue/checkpoints across reload without network requests`)
    window.destroy(); window = null
    await server.close(); server = null
  }
  app.exit(0)
}).catch(async error => {
  console.error(error)
  window?.destroy()
  if (server) await server.close()
  app.exit(1)
})
