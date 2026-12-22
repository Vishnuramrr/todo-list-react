import { useEffect, useState } from 'react'
export function usePreferenceDraft(value, revision) {
  const [draft, setDraft] = useState(value)
  const [baseline, setBaseline] = useState({ value, revision })
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline.value)
  useEffect(() => {
    if (!dirty && baseline.revision !== revision) { setDraft(value); setBaseline({ value, revision }) }
  }, [value, revision, baseline.revision, dirty])
  const reset = () => { setDraft(value); setBaseline({ value, revision }) }
  const accept = (next, nextRevision) => { setDraft(next); setBaseline({ value: next, revision: nextRevision }) }
  return { draft, setDraft, dirty, stale: baseline.revision !== revision, revision: baseline.revision, reset, accept }
}
