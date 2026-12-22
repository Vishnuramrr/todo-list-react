// Real Chromium, synthetic auth fixture, no environment files or external requests.
const {app,BrowserWindow}=require('electron')
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises')
app.commandLine.appendSwitch('disable-gpu')
let server,window
app.whenReady().then(async()=>{
  const {createServer}=await import('vite'),{default:react}=await import('@vitejs/plugin-react')
  server=await createServer({configFile:false,envDir:false,root:path.resolve(__dirname,'..'),plugins:[react()],cacheDir:path.resolve(__dirname,'../node_modules/.vite-auth-tests'),optimizeDeps:{entries:['tests/fixtures/index.html']},resolve:{alias:[{find:/^.*\/lib\/supabase(?:\.js)?$/,replacement:path.join(__dirname,'fixtures/supabase.js')}]},server:{host:'127.0.0.1',port:0}})
  await server.listen()
  const origin=`http://127.0.0.1:${server.httpServer.address().port}`
  window=new BrowserWindow({show:false,width:1400,height:1000,webPreferences:{partition:`auth-ui-${Date.now()}`,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}})
  const errors=[],external=[]
  window.webContents.on('console-message',event=>{if(event.level==='error')errors.push(event.message)})
  window.webContents.session.webRequest.onBeforeRequest((details,callback)=>{const block=/^https?:/.test(details.url)&&!details.url.startsWith(origin+'/');if(block)external.push(new URL(details.url).origin);callback({cancel:block})})
  const evaluate=code=>window.webContents.executeJavaScript(code)
  async function wait(code){for(let i=0;i<200;i++){if(await evaluate(code))return;await new Promise(r=>setTimeout(r,25))}throw Error('Timed out: '+code)}
  async function click(text){await evaluate(`(()=>{const el=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')===${JSON.stringify(text)}||e.textContent.trim()===${JSON.stringify(text)})&&!e.disabled);if(!el)throw Error('Missing button');el.click()})()`)}
  async function fill(label,value){await evaluate(`(()=>{const el=document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`)}
  async function submit(){await evaluate("document.querySelector('.auth-form').requestSubmit()")}
  async function capture(name){await fs.mkdir(path.join(__dirname,'../test-results'),{recursive:true});await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');const pic=await window.webContents.capturePage();await fs.writeFile(path.join(__dirname,'../test-results/'+name),pic.toPNG())}
  await window.loadURL(origin+'/tests/fixtures/')
  await wait("!!document.querySelector('.ms-auth-shell')")
  await capture('auth-desktop-light.png')
  assert.equal(await evaluate("document.querySelector('input[type=email]').labels.length"),1)
  await fill('Email address','learner@example.test');await fill('Password','wrong-password')
  await click('Show password');assert.equal(await evaluate("document.querySelector('input[aria-label=Password]').type"),'text')
  await click('Hide password');await submit();await wait("document.querySelector('[role=alert]')?.textContent.includes('Invalid login credentials')")
  await evaluate("(async()=>{window.testAuth=(await import('/tests/fixtures/supabase.js')).supabase.auth;window.originalLogin=testAuth.signInWithPassword;testAuth.signInWithPassword=async()=>({error:{name:'AuthRetryableFetchError',message:'Failed to fetch'}})})()")
  await submit();await wait("document.querySelector('[role=alert]')?.textContent.includes('Cannot reach the sign-in service')")
  await evaluate('testAuth.signInWithPassword=originalLogin;true')
  await click('Sign Up');await wait("document.querySelector('.auth-card h1').textContent==='Create your account'")
  assert.equal(await evaluate("document.querySelector('input[aria-label=Password]').type"),'password')
  await submit();await wait("document.querySelector('[role=status]')?.textContent.includes('Account created!')")
  await click('Login');await click('Forgot Password?');await wait("document.querySelector('.auth-card h1').textContent==='Forgot Password'")
  assert.equal(await evaluate("document.querySelectorAll('input[type=password]').length"),0)
  await submit();await wait("document.querySelector('[role=status]')?.textContent.includes('Password reset link sent')")
  await click('Back to Login')
  await evaluate('fixture.recovery()');await wait("document.querySelector('.auth-card h1').textContent==='Set New Password'")
  await fill('Password','synthetic-new-password');await submit();await wait("document.querySelector('[role=status]')?.textContent.includes('Password updated successfully')")
  await click('Dark Mode');await capture('auth-desktop-dark.png')
  await fill('Language','hi');await wait("document.documentElement.lang==='hi'")
  for(const width of [320,375,760,1400]){
    window.setContentSize(width,1000);window.webContents.enableDeviceEmulation({screenPosition:'desktop',screenSize:{width,height:1000},deviceScaleFactor:1,viewPosition:{x:0,y:0},viewSize:{width,height:1000},scale:1})
    await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    assert.equal(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),true,'Auth overflow at '+width)
    if(width===375)await capture('auth-mobile-hindi.png')
  }
  window.webContents.disableDeviceEmulation()
  await fill('भाषा','en');await click('Light Mode')
  await window.webContents.debugger.attach('1.3')
  await window.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.ms-auth-float')).animationName"),'none')
  await fill('Email address','learner@example.test');await fill('Password','synthetic-password');await submit()
  await wait("!!document.querySelector('.workspace-dashboard')")
  assert.equal(await evaluate("fixture.authCalls.includes('login')&&fixture.authCalls.includes('signup')"),true)
  assert.deepEqual(errors,[]);assert.deepEqual(external,[])
  console.log('PASS login, invalid credentials, network guidance, signup, recovery/reset, show/hide password, themes, Hindi, 320–1400px layouts and reduced motion; synthetic login reaches dashboard; no external requests')
  window.destroy();await server.close();app.exit(0)
}).catch(async error=>{console.error(error);if(window&&!window.isDestroyed())window.destroy();if(server)await server.close();app.exit(1)})
