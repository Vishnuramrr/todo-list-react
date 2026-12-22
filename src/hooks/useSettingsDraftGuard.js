import { useCallback, useLayoutEffect, useRef, useState, useEffect } from 'react'

// Registration is scoped to both account and mounted form. Late cleanups cannot
// clear a new account's draft or approve an earlier account's navigation.
export function useSettingsDraftGuard(owner) {
  const active = useRef(owner); active.current = owner
  const current = useRef(null)
  const session = useRef({ owner, epoch: 0 })
  if (session.current.owner !== owner) {
    session.current = { owner, epoch: session.current.epoch + 1 }
    current.current = null
  }
  const epoch = session.current.epoch
  const [state, setState] = useState(null)
  const [pending, setPending] = useState(null)
  useEffect(() => {
    setState(value => value?.epoch === epoch ? value : null)
    setPending(value => value?.epoch === epoch ? value : null)
  }, [epoch])
  const update = useCallback(next => {
    if (active.current !== owner || session.current.epoch !== epoch) return
    if (next.clear) {
      if (current.current?.source !== next.source) return
      current.current = null; setState(null)
    } else {
      current.current = { ...next, owner, epoch }; setState(current.current)
    }
  }, [owner, epoch])
  const request = useCallback(action => {
    if (active.current !== owner || session.current.epoch !== epoch) return
    const draft = current.current
    if (draft?.owner === owner && draft.epoch === epoch && (draft.dirty || draft.busy)) setPending({ owner, epoch, source: draft.source, action })
    else action()
  }, [owner, epoch])
  const confirm = () => {
    const draft = current.current
    if (!pending || pending.owner !== owner || pending.epoch !== epoch || active.current !== owner || draft?.epoch !== epoch || draft?.source !== pending.source || draft?.owner !== owner || draft.busy) return
    if (draft.dirty) draft.discard()
    current.current = { ...draft, dirty: false }; setState(current.current)
    setPending(null); pending.action()
  }
  const visible = Boolean(pending && state && owner && pending.epoch === epoch && state.epoch === epoch && pending.owner === owner && state.owner === owner && pending.source === state.source)
  return { update, request, confirm, cancel: () => setPending(null), pending: Boolean(visible), busy: Boolean(visible && state.busy), dirty: Boolean(visible && state.dirty) }
}

export function useSettingsDraftProtection(update, dirty, busy, discard) {
  const source = useRef(Symbol('settings-draft'))
  const latest = useRef(discard); latest.current = discard
  useLayoutEffect(() => {
    update?.({ source: source.current, dirty, busy, discard: () => latest.current?.() })
  }, [update, dirty, busy])
  useLayoutEffect(() => {
    const id = source.current
    return () => update?.({ source: id, clear: true })
  }, [update])
  useEffect(() => {
    if (!dirty && !busy) return
    const protect = event => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', protect)
    return () => window.removeEventListener('beforeunload', protect)
  }, [dirty, busy])
}
