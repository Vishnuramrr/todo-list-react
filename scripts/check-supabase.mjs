import { loadEnv } from 'vite'

// Never print keys or query task records. This uses only the public application
// endpoints; the OpenAPI root requires an admin key and is not a health check.
const env = loadEnv('development', process.cwd(), '')
const url = env.VITE_SUPABASE_URL?.trim()
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

async function request(path) {
  const response = await fetch(new URL(path, url), {
    headers: { apikey: key }, signal: AbortSignal.timeout(15000),
  })
  const body = await response.json()
  return { status: response.status, code: body.code, message: body.message || body.msg || body.error }
}

async function main() {
  if (!url || !URL.canParse(url) || !key) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.')
  if (key.startsWith('sb_secret_')) throw new Error('A secret key must never be used in the frontend. Use the project publishable key.')
  if (key.split('.').length === 3) {
    let claims
    try { claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')) } catch { throw new Error('The configured API key is malformed.') }
    if (claims.role !== 'anon') throw new Error('Use a publishable or legacy anon key, never a privileged key, in Vite.')
  }
  let ready = true
  for (const [name, path] of [
    ['Authentication', '/auth/v1/settings'],
    ['Basic task columns', '/rest/v1/tasks?select=id,user_id,title,priority,deadline,completed,created_at&limit=0'],
    ['Advanced task details', '/rest/v1/tasks?select=details,updated_at&limit=0'],
  ]) {
    const result = await request(path)
    if (result.status === 200) console.log(`PASS ${name}: HTTP 200`)
    else if (['42703', 'PGRST204'].includes(result.code)) {
      ready = false
      console.log(`MISSING ${name}: apply the reviewed task-details migration.`)
    } else {
      ready = false
      console.log(`FAIL ${name}: HTTP ${result.status}${result.code ? ` (${result.code})` : ''}`)
    }
  }
  console.log('These checks return no task rows and do not verify authenticated writes or RLS isolation.')
  process.exitCode = ready ? 0 : 1
}
main().catch((error) => { console.error(`Supabase check failed: ${error.message}`); process.exitCode = 1 })
