// Build-time configuration only. Never return or log the supplied credentials/errors.
// A syntactically valid configuration still needs normal authentication/API checks.
export function initializeConnection(createClient, url, key) {
  if (typeof url !== 'string' || typeof key !== 'string' || !url.trim() || !key.trim()) return { client: null, unavailable: true }
  try {
    const parsed = new URL(url)
    if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password || parsed.search || parsed.hash) return { client: null, unavailable: true }
    const client = createClient(url, key)
    if (!client) return { client: null, unavailable: true }
    return { client, unavailable: false }
  } catch {
    return { client: null, unavailable: true }
  }
}
