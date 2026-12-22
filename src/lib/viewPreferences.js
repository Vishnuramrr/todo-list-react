import { defaultDashboardLayout, decodeDashboardLayout } from './dashboardLayout.js'
const defaults = {
  'dashboard-widgets': defaultDashboardLayout(),
  'tasks-view': { view: 'list' },
  'focus-view': { style: 'digital' },
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
function decode(name, raw) {
  const value = { ...defaults[name] }
  if (raw === null) return { raw, value, object: {}, valid: true }
  let object
  try { object = JSON.parse(raw) } catch { return { raw, value, object: {}, valid: false } }
  if (!object || typeof object !== 'object' || Array.isArray(object)) return { raw, value, object: {}, valid: false }
  if (name === 'dashboard-widgets') return { raw, object, ...decodeDashboardLayout(object) }
  let valid = true
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(object, key)) continue
    const accepted = name === 'tasks-view' ? ['list', 'board', 'calendar'].includes(object[key]) : name === 'focus-view' ? ['classic','cute','digital'].includes(object[key]) : typeof object[key] === 'boolean'
    if (accepted) value[key] = object[key]
    else valid = false
  }
  return { raw, value, object, valid }
}

// Small display preferences only; never open IndexedDB or modify task records.
export function createViewPreferenceStore({ storage = () => globalThis.localStorage, locks = () => globalThis.navigator?.locks, events = typeof window === 'undefined' ? null : window } = {}) {
  const entries = new Map()
  const read = record => {
    try { return decode(record.name, storage().getItem(record.key)) } catch { return null }
  }
  function publish(record, value, issue, pending) {
    const copy = structuredClone(value)
    if (copy.order) Object.freeze(copy.order)
    if (copy.locked) Object.freeze(copy.locked)
    record.snapshot = Object.freeze({ value: Object.freeze(copy), issue, pending, version: record.base?.raw ?? null })
    for (const listener of record.listeners) listener()
  }
  function refresh(record) {
    const saved = read(record)
    if (record.snapshot?.pending) {
      if (saved && saved.valid && same(saved.value, record.snapshot.value)) {
        record.base = saved; publish(record, saved.value, null, false)
      } else if (saved && (!record.base || saved.raw !== record.base.raw)) publish(record, record.snapshot.value, 'conflict', true)
      return
    }
    if (!saved) { publish(record, record.snapshot?.value || defaults[record.name], 'read', false); return }
    record.base = saved
    publish(record, saved.value, saved.valid ? null : 'invalid', false)
  }
  async function save(record, force = false) {
    const revision = record.revision
    const write = () => {
      if (record.revision !== revision || !record.listeners.size || !record.snapshot.pending) return
      const saved = read(record), desired = record.snapshot.value
      if (!saved) { publish(record, desired, 'write', true); return }
      if (saved.valid && same(saved.value, desired)) { record.base = saved; publish(record, desired, null, false); return }
      if (!force && saved.raw !== record.base?.raw && (!saved.valid || !record.base || !same(saved.value, record.base.value))) {
        publish(record, desired, 'conflict', true); return
      }
      const raw = JSON.stringify({ ...saved.object, ...desired })
      try { storage().setItem(record.key, raw) }
      catch { publish(record, desired, 'write', true); return }
      record.base = decode(record.name, raw)
      publish(record, desired, null, false)
    }
    try {
      const manager = locks()
      if (manager?.request) await manager.request(`myspace-view:${record.key}`, write)
      else write()
    } catch { if (record.revision === revision && record.snapshot.pending) publish(record, record.snapshot.value, 'write', true) }
  }
  function storageChanged(event) {
    for (const record of entries.values()) if (record.listeners.size && (event.key === null || event.key === record.key)) refresh(record)
  }
  return {
    open(owner, name) {
      if (typeof owner !== 'string' || !owner || !Object.hasOwn(defaults, name)) throw new Error('A valid account and view are required.')
      const key = `myspace:${owner}:${name}`
      let record = entries.get(key)
      if (!record) {
        record = { key, name, listeners: new Set(), revision: 0, base: null, snapshot: null }
        entries.set(key, record); refresh(record)
      }
      return {
        snapshot: () => record.snapshot,
        subscribe(listener) {
          record.listeners.add(listener)
          events?.addEventListener('storage', storageChanged)
          refresh(record)
          return () => {
            record.listeners.delete(listener)
            if (!record.listeners.size) {
              record.revision++
              if (record.snapshot.pending && !record.snapshot.issue) publish(record, record.snapshot.value, 'write', true)
            }
            if (![...entries.values()].some(item => item.listeners.size)) events?.removeEventListener('storage', storageChanged)
          }
        },
        update(next) {
          const value = typeof next === 'function' ? next(record.snapshot.value) : next
          const parsed = decode(name, JSON.stringify(value))
          if (!parsed.valid) throw new Error('Use valid view preferences.')
          record.revision++; publish(record, parsed.value, null, true)
          return save(record)
        },
        retry: () => save(record),
        keep: () => save(record, true),
        // Explicit layout Save: unlike update(), failure never publishes an
        // optimistic preference value. The editor owns its uncommitted draft.
        async commit(value, expectedVersion) {
          const parsed = decode(name, JSON.stringify(value))
          if (!parsed.valid) return { ok: false, issue: 'invalid' }
          const revision = ++record.revision
          const write = () => {
            if (revision !== record.revision || !record.listeners.size) return { ok: false, issue: 'cancelled' }
            const saved = read(record)
            if (!saved) return { ok: false, issue: 'write' }
            if (saved.raw !== expectedVersion) {
              record.base = saved; publish(record, saved.value, saved.valid ? null : 'invalid', false)
              return { ok: false, issue: 'conflict' }
            }
            const raw = JSON.stringify({ ...saved.object, ...parsed.value })
            try { storage().setItem(key, raw) } catch { return { ok: false, issue: 'write' } }
            record.base = decode(name, raw); publish(record, parsed.value, null, false)
            return { ok: true }
          }
          try {
            const manager = locks()
            return manager?.request ? await manager.request(`myspace-view:${key}`, write) : write()
          } catch { return { ok: false, issue: 'write' } }
        },
        reload() { record.revision++; record.snapshot = { ...record.snapshot, pending: false }; refresh(record) },
      }
    },
  }
}

export const viewPreferences = createViewPreferenceStore()
