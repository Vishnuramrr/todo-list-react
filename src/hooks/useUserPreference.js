import { useMemo, useSyncExternalStore } from 'react'
import { viewPreferences } from '../lib/viewPreferences'

export function useUserPreference(userId, name) {
  const view = useMemo(() => viewPreferences.open(userId, name), [userId, name])
  const snapshot = useSyncExternalStore(view.subscribe, view.snapshot, view.snapshot)
  return [snapshot.value, view.update, { issue: snapshot.issue, pending: snapshot.pending, version: snapshot.version, commit: view.commit, retry: view.retry, keep: view.keep, reload: view.reload }]
}
