const unavailable = (status = 'unavailable') => ({ status, usage: null, quota: null, percent: null, persistent: null })

// Browser-wide origin estimates, not per-user record sizes. Never mutate storage.
export async function readStorageHealth({ storage, timeoutMs = 3000 } = {}) {
  let timer
  try {
    storage ??= globalThis.navigator?.storage
    if (typeof storage?.estimate !== 'function') return unavailable('unsupported')
    const read = Promise.allSettled([
      Promise.resolve().then(() => storage.estimate()),
      Promise.resolve().then(() => typeof storage.persisted === 'function' ? storage.persisted() : null),
    ]).then(([estimate, persistence]) => {
      const data = estimate.status === 'fulfilled' ? estimate.value : null
      const usage = typeof data?.usage === 'number' && Number.isFinite(data.usage) && data.usage >= 0 ? data.usage : null
      const quota = typeof data?.quota === 'number' && Number.isFinite(data.quota) && data.quota > 0 ? data.quota : null
      const persistent = persistence.status === 'fulfilled' && typeof persistence.value === 'boolean' ? persistence.value : null
      const percent = usage !== null && quota !== null ? Math.round(usage / quota * 100) : null
      return { status: usage !== null && quota !== null ? 'available' : 'unavailable', usage, quota, percent: Number.isFinite(percent) ? percent : null, persistent }
    })
    return await Promise.race([read, new Promise(resolve => { timer = setTimeout(() => resolve(unavailable()), timeoutMs) })])
  } catch { return unavailable() }
  finally { clearTimeout(timer) }
}

export function storageBytes(value, locale = 'en-IN') {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = value === 0 ? 0 : Math.min(4, Math.max(0, Math.floor(Math.log(value) / Math.log(1024))))
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value / 1024 ** index)} ${units[index]}`
}
