import { test } from 'node:test'
import assert from 'node:assert/strict'
import { translate } from '../src/lib/i18n.js'
import { defaultPreferences,validatePreferences } from '../src/lib/preferences.js'
import { hiRemaining } from '../src/lib/locales/hiRemaining.js'

test('remaining screens have bundled Hindi labels and preserve every interpolation slot',()=>{
  for(const label of ['New habit','Event title','Planning backups','Start time','Write an entry','Session history','New project','Notification backups','Save companion','Save focus settings','Welcome to your space','Forgot Password']){
    assert.match(translate('hi',label),/[\u0900-\u097f]/,label)
    assert.equal(translate('en',label),label)
  }
  for(const [key,value] of Object.entries(hiRemaining)){
    assert.deepEqual([...key.matchAll(/\{(\w+)\}/g)].map(row=>row[1]).sort(),[...value.matchAll(/\{(\w+)\}/g)].map(row=>row[1]).sort(),key)
  }
})

test('translated status templates preserve user text, punctuation and empty React values',()=>{
  const title='My Task <नमस्ते> {literal}'
  assert.ok(translate('hi','History: {value0}',{value0:title}).includes(title))
  assert.ok(translate('hi','History: '+title).includes(title))
  assert.match(translate('hi','running'),/[\u0900-\u097f]/)
  assert.equal(translate('en','{a}{b}{c}',{a:undefined,b:false,c:0}),'0')
  assert.equal(translate('hi','Unrecognized provider error 123'),'Unrecognized provider error 123')
  assert.equal(translate('hi',null),null)
  assert.equal(translate('hi','constructor'),'constructor')
  assert.equal(translate('hi','__proto__'),'__proto__')
  assert.ok(translate('hi',title+': task dates changed.').includes(title))
  for(const value of ['Month','Week','Day','Daily','Weekly','Monthly','Good','Great','Hard'])assert.match(translate('hi',value),/[\u0900-\u097f]/)
})

test('English remains the default and Hindi translates known interface text with safe interpolation',()=>{
  assert.equal(translate('en','My Tasks'),'My Tasks')
  assert.equal(translate('hi','My Tasks'),'मेरे कार्य')
  assert.equal(translate('hi','{count} task changes waiting',{count:3}),'कार्य के 3 बदलाव बाकी हैं')
  assert.equal(translate('hi','Unknown user content'),'Unknown user content')
  assert.equal(translate('hi','{name}',{name:'<script>plain text</script>'}),'<script>plain text</script>')
  assert.equal(translate('hi','{missing}'),'{missing}')
})

test('legacy preferences default to English and unsupported language settings are rejected',()=>{
  assert.equal(validatePreferences({...defaultPreferences,workspace:{displayName:'Existing user'}}).workspace.language,'en')
  assert.equal(validatePreferences({...defaultPreferences,workspace:{displayName:'User',language:'hi'}}).workspace.language,'hi')
  assert.throws(()=>validatePreferences({...defaultPreferences,workspace:{language:'unsupported'}}),/language/)
})
