import { useCallback, useEffect, useRef, useState } from 'react'
import { defaultPreferences } from '../lib/preferences'
import { exportPreferences, preferenceHistory, readPreferenceAssets, readPreferences, restorePreferenceHistory, savePreferences } from '../lib/preferenceStore'

export function usePreferences(owner) {
  const [state, setState] = useState({ owner: null, record: null, assets: [], error: '' })
  const [saving, setSaving] = useState(false)
  const session = useRef({ owner, epoch: 0 })
  if (session.current.owner !== owner) session.current = { owner, epoch: session.current.epoch + 1 }
  const epoch = session.current.epoch
  const request = useRef(0)
  const mounted = useRef(true)
  const channel = useRef(null)
  const isCurrent = useCallback(() => mounted.current && session.current.owner === owner && session.current.epoch === epoch, [owner, epoch])
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current++ } }, [])
  const reload = useCallback(async () => {
    if (!owner || !isCurrent()) return
    const version = ++request.current
    let legacy = null
    try { legacy = localStorage.getItem('react-todo-theme') } catch { /* storage may be restricted */ }
    try {
      const record = await readPreferences(owner, legacy)
      if (!isCurrent() || version !== request.current) return
      const assets = await readPreferenceAssets(owner)
      if (!isCurrent() || version !== request.current) return
      setState({ owner, record, assets, error: '' })
      return record
    } catch (error) {
      // Superseded failures must not become a late notice in a newer session.
      if (!isCurrent() || version !== request.current) return
      setState(current => ({ owner, record: current.owner === owner ? current.record : null, assets: current.owner === owner ? current.assets : [], error: error.message }))
      throw error
    }
  }, [owner, isCurrent])
  useEffect(() => {
    setSaving(false)
    const load = () => { void reload().catch(() => {}) }
    load()
    const listener = (event) => { if (event.data?.owner === owner) load() }
    const connection = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('myspace-preferences') : null
    channel.current = connection
    connection?.addEventListener('message', listener)
    window.addEventListener('focus', load)
    return () => { connection?.close(); window.removeEventListener('focus', load); channel.current = null }
  }, [owner, reload])
  async function write(patch, revision, image, historyId) {
    if (!owner || !isCurrent()) throw new Error('Your account changed. Open settings again.')
    request.current++
    setSaving(true)
    try {
      const record = historyId != null ? await restorePreferenceHistory(owner, historyId, revision) : await savePreferences(owner, patch, revision, image)
      if (isCurrent()) {
        // Re-read the committed record: another window may already have saved
        // a newer revision. Never publish an old write result over that revision.
        await reload()
        if (isCurrent()) {
          try { channel.current?.postMessage({ owner }) } catch { /* Advisory only; the IndexedDB commit succeeded. */ }
        }
      }
      return record
    } catch (error) {
      if (isCurrent()) await reload().catch(() => {})
      throw error
    } finally { if (isCurrent()) setSaving(false) }
  }
  const record = state.owner === owner ? state.record : null
  return { values: record?.values || defaultPreferences, revision: record?.revision,
    updatedAt: record?.updated_at, assets: state.owner === owner ? state.assets : [],
    loading: Boolean(owner && !record && !(state.owner === owner && state.error)), error: state.owner === owner ? state.error : '', saving,
    update: (patch, revision = record?.revision, image) => write(patch, revision, image), reload,
    history: () => preferenceHistory(owner), restore: (id) => write(null, record?.revision, null, id),
    exportData: async () => {
      const data = await exportPreferences(owner)
      const viewPreferences = {}
      for (const key of ['dashboard-widgets', 'tasks-view']) {
        try { const value = localStorage.getItem(`myspace:${owner}:${key}`); if (value) viewPreferences[key] = JSON.parse(value) }
        catch { /* retain the main export if a legacy view preference is unreadable */ }
      }
      return { ...data, viewPreferences }
    } }
}
