const listeners = new Set()
export const connectionUnavailable = false
const persisted = JSON.parse(sessionStorage.getItem('myspace-ui-fixture') || 'null')
let session = persisted?.session || null
const user = { user_metadata: { full_name: 'Alex Morgan' }, id: 'test-user', email: 'friend@example.test' }
const now = new Date()
const date = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
const rows = persisted?.rows || [
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', user_id: user.id, title: 'Plan the day', priority: 'High', deadline: date(now), completed: false },
  { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', user_id: user.id, title: 'Finish report', priority: 'Medium', deadline: date(yesterday), completed: false },
  { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', user_id: user.id, title: 'Read a chapter', priority: 'Low', deadline: null, completed: true },
].map((task) => ({ ...task, created_at: now.toISOString() }))
function emit(event, next) {
  session = next
  for (const listener of listeners) listener(event, session)
}
export const fixture = {
  sessionFailure: new URLSearchParams(location.search).has('session-failure'),
  updates: [],
  offline: false,
  detailsEnabled: persisted?.detailsEnabled || false,
  rows,
  authCalls: [],
  login() { emit('SIGNED_IN', { user }) },
  loginAs(next) { emit('SIGNED_IN', { user: { id: next.id, email: next.email, user_metadata: { full_name: next.name } } }) },
  recovery() { emit('PASSWORD_RECOVERY', { user }) },
}
window.addEventListener('beforeunload', () => sessionStorage.setItem('myspace-ui-fixture', JSON.stringify({ session, rows, detailsEnabled: fixture.detailsEnabled })))
export const supabase = {
  auth: {
    async getSession() { if (fixture.sessionFailure) throw new Error('Synthetic session read failure'); return { data: { session }, error: null } },
    onAuthStateChange(listener) {
      listeners.add(listener)
      return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } }
    },
    async signInWithPassword(credentials) {
      fixture.authCalls.push('login')
      if (credentials.password === 'wrong-password') return { error: { message: 'Invalid login credentials' } }
      emit('SIGNED_IN', { user }); return { error: null }
    },
    async signUp() { fixture.authCalls.push('signup'); return { data: { session: null }, error: null } },
    async updateUser(update) { fixture.updates.push(update); return { error: null } },
    async signOut() { emit('SIGNED_OUT', null); return { error: null } },
    async resetPasswordForEmail() { return { error: null } },
  },
  from() {
    let mode = 'select', payload, single = false, fields = '*', limit = null, range = null
    const filters = {}
    const query = {
      select(value = '*') { fields = value; return query }, eq(k, v) { filters[k] = v; return query },
      is(k, v) { filters[k] = v; return query },
      order() { return query }, limit(value) { limit = value; return query }, maybeSingle() { single = true; return query },
      range(from, to) { range = [from, to]; return query },
      insert(data) { mode = 'insert'; payload = data; return query },
      update(data) { mode = 'update'; payload = data; return query },
      delete() { mode = 'delete'; return query },
      then(resolve, reject) {
        if (fixture.offline) return Promise.resolve({ data: null, error: { message: 'Test connection failure' } }).then(resolve, reject)
        if (fields === 'details,updated_at' && !fixture.detailsEnabled) return Promise.resolve({ error: { code: '42703', message: 'column details does not exist' } }).then(resolve, reject)
        let matches = rows.filter((row) => Object.entries(filters).every(([key, value]) => key === 'details' ? JSON.stringify(row.details || {}) === value : (row[key] ?? null) === value))
        if (mode === 'insert') {
          if (rows.some((item) => item.id === payload.id)) return Promise.resolve({ error: { code: '23505', message: 'duplicate key' } }).then(resolve, reject)
          const row = { ...payload }; rows.push(row); matches = [row]
        } else if (mode === 'update') matches.forEach((row) => Object.assign(row, payload))
        else if (mode === 'delete') matches.forEach((row) => rows.splice(rows.indexOf(row), 1))
        const count = matches.length
        if (limit != null) matches = matches.slice(0, limit)
        if (range) matches = matches.slice(range[0], range[1] + 1)
        return Promise.resolve({ data: single ? structuredClone(matches[0] ?? null) : structuredClone(matches), count, error: null }).then(resolve, reject)
      },
    }
    return query
  },
}
