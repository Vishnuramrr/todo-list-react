const { app, BrowserWindow } = require('electron')
const path = require('node:path')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
app.commandLine.appendSwitch('disable-gpu')

app.whenReady().then(async () => {
  const root = path.resolve(__dirname, '..')
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'dist/manifest.webmanifest'), 'utf8'))
  assert.equal(manifest.name, 'MySpace')
  assert.equal(manifest.display, 'standalone')
  assert.ok(manifest.icons.length >= 3)
  for (const icon of manifest.icons) await fs.access(path.join(root, 'dist', icon.src))
  await fs.access(path.join(root, 'dist/sw.js'))
  const window = new BrowserWindow({ show: false, webPreferences: {
    partition: `packaged-smoke-${Date.now()}`, contextIsolation: true, nodeIntegration: false,
  } })
  const errors = []
  window.webContents.on('console-message', (event) => { if (event.level === 'error') errors.push(event.message) })
  await window.loadFile(path.join(root, 'dist/index.html'))
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await window.webContents.executeJavaScript("!!document.querySelector('input[type=email]')")) break
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  assert.equal(await window.webContents.executeJavaScript("document.body.innerText.includes('Welcome to your space')"), true)
  assert.equal(await window.webContents.executeJavaScript("document.title.includes('MySpace')"), true)
  assert.deepEqual(errors, [])
  console.log('PASS production assets load over file:// with Electron isolation enabled')
  console.log('PASS PWA manifest, icons and service worker are present')
  window.destroy()
  app.exit(0)
}).catch((error) => { console.error(error); app.exit(1) })
