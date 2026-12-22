import { openDB } from 'idb'
import { defaultPreferences, validatePreferences } from './preferences.js'

// Deliberately separate from daily-task-manager: no task-store version change.
export const preferencesDB = openDB('myspace-preferences', 1, { upgrade(db) {
  db.createObjectStore('accounts', { keyPath: 'user_id' })
  db.createObjectStore('history', { keyPath: 'id', autoIncrement: true }).createIndex('user_id', 'user_id')
  db.createObjectStore('assets', { keyPath: 'key' }).createIndex('user_id', 'user_id')
  db.createObjectStore('meta')
} })
export class PreferenceConflictError extends Error {
  constructor() { super('Preferences changed in another window. Reload the saved settings before saving again.'); this.name = 'PreferenceConflictError' }
}
const requireOwner = (owner) => { if (typeof owner !== 'string' || !owner) throw new Error('Sign in to save preferences.') }
const requireFormat = (record) => { if (record && record.format !== 1) throw new Error('These preferences use a newer format. Existing settings were preserved.') }
export async function readPreferences(owner, legacyTheme) {
  requireOwner(owner)
  const db = await preferencesDB
  const tx = db.transaction(['accounts', 'meta'], 'readwrite', { durability: 'strict' })
  try {
    let record = await tx.objectStore('accounts').get(owner)
    requireFormat(record)
    if (record) record = { ...record, values: validatePreferences(record.values) }
    if (!record) {
      const claimed = await tx.objectStore('meta').get('legacy-theme-owner')
      const mode = !claimed && ['light', 'dark'].includes(legacyTheme) ? legacyTheme : 'system'
      record = { user_id: owner, format: 1, revision: crypto.randomUUID(), updated_at: new Date().toISOString(),
        values: validatePreferences({ ...structuredClone(defaultPreferences), theme: { ...defaultPreferences.theme, mode } }) }
      await tx.objectStore('accounts').add(record)
      if (!claimed) await tx.objectStore('meta').put(owner, 'legacy-theme-owner')
    }
    await tx.done
    return record
  } catch (error) { try { tx.abort() } catch { /* already aborted */ } await tx.done.catch(() => {}); throw error }
}
export async function readPreferenceAssets(owner) {
  requireOwner(owner)
  const assets = await (await preferencesDB).getAllFromIndex('assets', 'user_id', owner)
  if (assets.some((asset) => typeof asset.dataUrl !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(asset.dataUrl))) throw new Error('A saved background is invalid. Your saved data was preserved.')
  return assets
}
export async function savePreferences(owner, patch, expectedRevision, image = null) {
  requireOwner(owner)
  const db = await preferencesDB
  const tx = db.transaction(['accounts', 'history', 'assets'], 'readwrite', { durability: 'strict' })
  try {
    const previous = await tx.objectStore('accounts').get(owner)
    requireFormat(previous)
    if (!previous || previous.revision !== expectedRevision) throw new PreferenceConflictError()
    const unknown = Object.keys(patch).filter((key) => !['companion', 'theme', 'workspace', 'savedThemes'].includes(key))
    if (unknown.length) throw new Error('Unsupported preference section.')
    const values = validatePreferences({ ...previous.values, ...patch,...(patch.workspace?{workspace:{...previous.values.workspace,...patch.workspace}}:{}) })
    if (image) {
      if (!/^[\w-]{1,80}$/.test(image.id) || typeof image.dataUrl !== 'string' ||
          !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image.dataUrl) || image.dataUrl.length > 2800000 ||
          typeof image.name !== 'string' || image.name.length > 120 || values.theme.backgroundId !== image.id) throw new Error('Invalid background image. Use a PNG, JPEG or WebP image under 2 MB.')
      const key = `${owner}:${image.id}`
      const existing = await tx.objectStore('assets').get(key)
      if (existing && existing.dataUrl !== image.dataUrl) throw new Error('This background identity is already in use.')
      if (!existing && await tx.objectStore('assets').index('user_id').count(owner) >= 20) throw new Error('20 backgrounds are already saved. Choose an existing background.')
      if (!existing) await tx.objectStore('assets').add({ key, user_id: owner, id: image.id, name: image.name,
        dataUrl: image.dataUrl, created_at: new Date().toISOString() })
    }
    for (const theme of [values.theme, ...values.savedThemes.map((item) => item.theme)]) {
      if (theme.backgroundId && !(await tx.objectStore('assets').get(`${owner}:${theme.backgroundId}`))) throw new Error('This background is not saved for your account.')
    }
    // Immutable previous values + image references. No automatic history pruning.
    await tx.objectStore('history').add({ user_id: owner, record: previous, created_at: new Date().toISOString() })
    const next = { user_id: owner, format: 1, revision: crypto.randomUUID(), updated_at: new Date().toISOString(), values }
    await tx.objectStore('accounts').put(next)
    await tx.done
    return next
  } catch (error) { try { tx.abort() } catch { /* already aborted */ } await tx.done.catch(() => {}); throw error }
}
export async function preferenceHistory(owner) {
  requireOwner(owner)
  return (await (await preferencesDB).getAllFromIndex('history', 'user_id', owner)).reverse()
}
export async function restorePreferenceHistory(owner, id, expectedRevision) {
  requireOwner(owner)
  const snapshot = await (await preferencesDB).get('history', id)
  if (!snapshot || snapshot.user_id !== owner) throw new Error('This preference checkpoint is unavailable for your account.')
  requireFormat(snapshot.record)
  return savePreferences(owner, snapshot.record.values, expectedRevision)
}
export async function exportPreferences(owner) {
  requireOwner(owner)
  const db = await preferencesDB
  const tx = db.transaction(['accounts', 'history', 'assets'], 'readonly')
  const record = await tx.objectStore('accounts').get(owner)
  requireFormat(record)
  const history = await tx.objectStore('history').index('user_id').getAll(owner)
  const assets = await tx.objectStore('assets').index('user_id').getAll(owner)
  await tx.done
  return { product: 'MySpace', format: 1, exported_at: new Date().toISOString(), record, history, assets }
}
