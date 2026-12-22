export const sessionCheckMessage = 'Could not check your saved session. Your local data is unchanged. Please try again.'

// A timed-out or superseded read must never replace a newer auth event.
// This observer does not change credentials, storage, or authentication policy.
export function observeAuthSession(auth, { onSession, onEvent, onLoading, onError }, { timeoutMs = 15000 } = {}) {
  let stopped = false, version = 0, timer
  const clear = () => { clearTimeout(timer); timer = undefined }
  async function retry() {
    if (stopped) return
    const request = ++version
    const current = () => !stopped && request === version
    clear(); onError(''); onLoading(true)
    timer = setTimeout(() => {
      if (!current()) return
      version++; clear(); onError(sessionCheckMessage); onLoading(false)
    }, timeoutMs)
    try {
      const result = await auth.getSession()
      if (!current()) return
      if (result.error) throw result.error
      clear(); onSession(result.data?.session ?? null); onLoading(false)
    } catch {
      if (!current()) return
      clear(); onError(sessionCheckMessage); onLoading(false)
    }
  }
  void retry()
  const { data: { subscription } } = auth.onAuthStateChange((event, session) => {
    if (stopped) return
    version++; clear(); onError(''); onSession(session ?? null)
    onEvent(event, session); onLoading(false)
  })
  return { retry, unsubscribe() { stopped = true; version++; clear(); subscription.unsubscribe() } }
}
