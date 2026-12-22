// Current supported UI only; all browser profiles and data are isolated fixtures.
const {spawnSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..'),electron=require('electron')
const suites=['auth-ui','startup','dashboard','current-workflows','preferences-layout','journal','focus-room','smart-calendar','packaged','pwa-update']
const results=[]
for(const suite of suites){
  const started=Date.now()
  const run=spawnSync(electron,[path.join(__dirname,`${suite}.cjs`)],{cwd:root,encoding:'utf8',timeout:120000,windowsHide:true})
  const output=(run.stdout||'')+(run.stderr||'')
  // Older Electron runners may exit early when the final window closes.
  const passed=run.status===0&&!run.error&&output.includes('PASS ')&&!/AssertionError|Timed out:|Uncaught|Error: Script failed/.test(output)
  results.push({suite,passed,exitCode:run.status,durationMs:Date.now()-started,output})
  process.stdout.write(`${passed?'PASS':'FAIL'} ${suite} (${Date.now()-started} ms)\n`)
  if(!passed)process.stderr.write(output+(run.error?String(run.error):''))
}
fs.mkdirSync(path.join(root,'test-results'),{recursive:true})
fs.writeFileSync(path.join(root,'test-results/current-ui-regression.json'),JSON.stringify({at:new Date().toISOString(),results},null,2))
const failed=results.filter(row=>!row.passed).length
process.stdout.write(`${results.length-failed}/${results.length} current UI suites passed\n`)
process.exitCode=failed?1:0
