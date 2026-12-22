import 'fake-indexeddb/auto'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { defaultPreferences, validatePreferences, themeStyle, contrast, companionMessage, completionMessage } from '../src/lib/preferences.js'
import { preferencesDB, readPreferences, readPreferenceAssets, savePreferences, preferenceHistory,
  restorePreferenceHistory, exportPreferences, PreferenceConflictError } from '../src/lib/preferenceStore.js'
import { dbPromise } from '../src/lib/db.js'

beforeEach(async () => { const db = await preferencesDB; for (const name of db.objectStoreNames) await db.clear(name) })
const image = { id: 'wallpaper-a', name: 'Personal background.png', dataUrl: 'data:image/png;base64,aGVsbG8=' }

test('language persists per account and survives partial workspace edits and recovery',async()=>{
  const first=await readPreferences('alice','light')
  const hindi=await savePreferences('alice',{workspace:{language:'hi'}},first.revision)
  assert.equal((await readPreferences('alice')).values.workspace.language,'hi')
  assert.equal((await readPreferences('bob')).values.workspace.language,'en')
  const renamed=await savePreferences('alice',{workspace:{displayName:'Alice'}},hindi.revision)
  assert.equal(renamed.values.workspace.language,'hi')
  const history=await preferenceHistory('alice')
  await restorePreferenceHistory('alice',history[0].id,renamed.revision)
  assert.equal((await readPreferences('alice')).values.workspace.language,'hi')
})

test('preferences are account scoped and legacy theme is imported for only one account', async () => {
  const alice = await readPreferences('alice', 'dark')
  assert.equal(alice.values.theme.mode, 'dark')
  const updated = await savePreferences('alice', { companion: { ...alice.values.companion, name: 'Luna', avatar: 'fox' },
    workspace: { displayName: 'Alice' } }, alice.revision)
  const bob = await readPreferences('bob', 'dark')
  assert.equal(bob.values.companion.name, 'Kitty')
  assert.equal(bob.values.theme.mode, 'system')
  assert.equal(bob.values.workspace.displayName, '')
  assert.deepEqual((await readPreferences('alice')).values, updated.values)
  assert.equal((await preferenceHistory('bob')).length, 0)
})

test('a stale window cannot overwrite newer preferences or erase their checkpoint', async () => {
  const original = await readPreferences('alice')
  const latest = await savePreferences('alice', { theme: { ...original.values.theme, accent: '#24785f' } }, original.revision)
  await assert.rejects(savePreferences('alice', { companion: { ...original.values.companion, name: 'Old window' } }, original.revision), PreferenceConflictError)
  assert.deepEqual(await readPreferences('alice'), latest)
  const [backup] = await preferenceHistory('alice')
  assert.deepEqual(backup.record, original)
})

test('backgrounds, named themes and restored settings keep their original history and image references', async () => {
  const initial = await readPreferences('alice')
  const theme = { ...initial.values.theme, backgroundId: image.id, font: 'editorial' }
  const saved = await savePreferences('alice', { theme, savedThemes: [{ id: 'morning', name: 'Quiet morning', theme }] }, initial.revision, image)
  const changed = await savePreferences('alice', { theme: { ...theme, backgroundId: null, accent: '#226bba' }, savedThemes: [] }, saved.revision)
  const history = await preferenceHistory('alice')
  const restored = await restorePreferenceHistory('alice', history[0].id, changed.revision)
  assert.deepEqual(restored.values, saved.values)
  assert.equal((await readPreferenceAssets('alice')).length, 1)
  assert.equal((await preferenceHistory('alice')).length, 3)
  await readPreferences('bob')
  await assert.rejects(restorePreferenceHistory('bob', history[0].id, (await readPreferences('bob')).revision), /unavailable for your account/)
  const exported = await exportPreferences('alice')
  assert.equal(exported.assets[0].dataUrl, image.dataUrl)
  assert.equal(exported.history[0].record.revision, initial.revision)
  assert.equal((await exportPreferences('bob')).assets.length, 0)
})

test('a background reference from another account or unsafe image is rejected atomically', async () => {
  const alice = await readPreferences('alice')
  await savePreferences('alice', { theme: { ...alice.values.theme, backgroundId: image.id } }, alice.revision, image)
  const bob = await readPreferences('bob')
  await assert.rejects(savePreferences('bob', { theme: { ...bob.values.theme, backgroundId: image.id } }, bob.revision), /not saved for your account/)
  await assert.rejects(savePreferences('bob', { theme: { ...bob.values.theme, backgroundId: 'unsafe' } }, bob.revision,
    { id: 'unsafe', name: 'unsafe.svg', dataUrl: 'data:image/svg+xml;base64,aGVsbG8=' }), /Invalid background image/)
  assert.deepEqual(await readPreferences('bob'), bob)
  assert.equal((await preferenceHistory('bob')).length, 0)
})

test('history quota failure rolls back the preference write and new image together', async () => {
  const initial = await readPreferences('alice')
  const add = IDBObjectStore.prototype.add
  IDBObjectStore.prototype.add = function (...args) {
    if (this.name === 'history') throw new DOMException('Storage full', 'QuotaExceededError')
    return add.apply(this, args)
  }
  try {
    await assert.rejects(savePreferences('alice', { theme: { ...initial.values.theme, backgroundId: image.id } }, initial.revision, image), /Storage full/)
  } finally { IDBObjectStore.prototype.add = add }
  assert.deepEqual(await readPreferences('alice'), initial)
  assert.equal((await readPreferenceAssets('alice')).length, 0)
})

test('preference saves never change the existing task database or its version', async () => {
  const db = await dbPromise
  const originalVersion = db.version
  const task = { id: 'task-a', user_id: 'alice', title: 'Do not touch', details: { notes: 'Saved task' } }
  await db.put('tasks', task); await db.put('syncQueue', { user_id: 'alice', task_id: 'task-a', queueId: 1 }); await db.put('backups', { backupId: 1, user_id: 'alice', tasks: [task] })
  const initial = await readPreferences('alice')
  await savePreferences('alice', { workspace: { displayName: 'Alice' } }, initial.revision)
  assert.equal(db.version, originalVersion)
  assert.deepEqual(await db.get('tasks', 'task-a'), task)
  assert.equal((await db.getAll('syncQueue')).length, 1)
  assert.equal((await db.getAll('backups')).length, 1)
})

test('unknown future preference formats and invalid stored colors are preserved, not overwritten', async () => {
  const db = await preferencesDB
  const future = { user_id: 'alice', format: 2, revision: 'future', values: { ...defaultPreferences } }
  await db.put('accounts', future)
  await assert.rejects(readPreferences('alice'), /newer format/)
  await assert.rejects(savePreferences('alice', {}, 'future'), /newer format/)
  assert.deepEqual(await db.get('accounts', 'alice'), future)
  const invalid = { ...future, format: 1, values: { ...defaultPreferences, theme: { ...defaultPreferences.theme, accent: 'url(secret)' } } }
  await db.put('accounts', invalid)
  await assert.rejects(readPreferences('alice'), /six-digit hex/)
  assert.deepEqual(await db.get('accounts', 'alice'), invalid)
})

test('accent colors produce readable text and button labels in both theme modes', () => {
  for (const accent of ['#ffffff','#000000','#ffff00','#7661d8','#226bba','#c34b76','#aaaaaa','#00ffff']) {
    for (const dark of [false,true]) {
      const style = themeStyle({ ...defaultPreferences.theme, accent }, dark)
      assert.ok(contrast(style['--accent'], dark ? '#1c1d22' : '#ffffff') >= 4.5)
      if (dark) assert.ok(contrast(style['--accent'], '#182844') >= 4.5)
      assert.ok(contrast(accent, style['--accent-on']) >= 4.5)
    }
  }
})

test('greetings follow local time and motivations remain stable within a day', () => {
  const companion = { ...defaultPreferences.companion, name: 'Luna', tone: 'focused' }
  const morning = companionMessage(companion, new Date(2026, 10, 12, 9), 'Alex Morgan')
  const evening = companionMessage(companion, new Date(2026, 10, 12, 19), 'Alex Morgan')
  assert.equal(morning.greeting, 'Good morning, Alex.')
  assert.equal(evening.greeting, 'Good evening, Alex.')
  assert.equal(morning.motivation, evening.motivation)
  assert.match(completionMessage(companion, 'Real task'), /Real task/)
})

test('invalid companion settings and invalid saved theme references cannot overwrite valid settings', async () => {
  const original = await readPreferences('alice')
  await assert.rejects(savePreferences('alice', { companion: { ...original.values.companion, name: '   ' } }, original.revision), /Companion name/)
  await assert.rejects(savePreferences('alice', { theme: { ...original.values.theme, backgroundId: 'missing' } }, original.revision), /not saved/)
  assert.throws(() => validatePreferences({ ...defaultPreferences, savedThemes: Array.from({length:11}, (_,index) => ({ id: `theme-${index}`, name:'Theme', theme: defaultPreferences.theme })) }), /up to 10/)
  assert.deepEqual(await readPreferences('alice'), original)
})
