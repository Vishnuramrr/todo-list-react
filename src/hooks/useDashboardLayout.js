import { useEffect, useRef, useState } from 'react'
import { useUserPreference } from './useUserPreference'
import { useSettingsDraftProtection } from './useSettingsDraftGuard'
import { sameLayout } from '../lib/dashboardLayout'

export function useDashboardLayout(owner, onDraftState) {
  const [saved, , status] = useUserPreference(owner, 'dashboard-widgets')
  const [draft, setDraft] = useState(null), [baseline, setBaseline] = useState(null)
  const [busy, setBusy] = useState(false), [issue, setIssue] = useState(''), [message, setMessage] = useState('')
  const mounted = useRef(true), saving = useRef(false), opener = useRef(null)
  const wasEditing = useRef(false)
  useEffect(() => {
    if (wasEditing.current && !draft) opener.current?.focus({ preventScroll: true })
    wasEditing.current = Boolean(draft)
  }, [Boolean(draft)])
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const dirty = Boolean(draft && !sameLayout(draft, baseline.value))
  const cancel = () => { if (saving.current) return; setDraft(null); setBaseline(null); setIssue(''); setMessage('Layout changes cancelled.'); opener.current?.focus({ preventScroll: true }) }
  useSettingsDraftProtection(onDraftState, dirty, busy, cancel)
  const begin = () => { setBaseline({ value: structuredClone(saved), version: status.version }); setDraft(structuredClone(saved)); setIssue(''); setMessage('') }
  const loadSaved = () => { status.reload(); setDraft(null); setBaseline(null); setIssue(''); setMessage('Saved layout is now shown.'); opener.current?.focus({ preventScroll: true }) }
  async function save(reviewed = false) {
    if (!draft || saving.current) return
    saving.current = true; setBusy(true); setIssue('')
    try {
      const result = await status.commit(draft, reviewed ? status.version : baseline.version)
      if (!mounted.current) return
      if (result.ok) { setDraft(null); setBaseline(null); setMessage('Dashboard layout saved on this device.'); opener.current?.focus({ preventScroll: true }) }
      else setIssue(result.issue)
    } finally { saving.current = false; if (mounted.current) setBusy(false) }
  }
  return { layout: draft || saved, editing: Boolean(draft), dirty, busy, issue, message, opener, status,
    stale: Boolean(draft && baseline.version !== status.version), begin, cancel, loadSaved, save,
    change: next => { if (!saving.current) { setDraft(next); setIssue(''); setMessage('') } },
  }
}
