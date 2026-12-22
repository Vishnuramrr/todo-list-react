import { useEffect, useRef, useState } from 'react'
import { readStorageHealth, storageBytes } from '../../lib/storageHealth'
import { useLanguage } from '../ui/LanguageProvider'
import './StorageHealth.css'

export default function StorageHealth() {
  const { t, locale } = useLanguage()
  const [state, setState] = useState({ loading: true, snapshot: null })
  const request = useRef(0), mounted = useRef(false)
  async function refresh() {
    const id = ++request.current
    setState({ loading: true, snapshot: null })
    const snapshot = await readStorageHealth()
    if (mounted.current && request.current === id) setState({ loading: false, snapshot })
  }
  useEffect(() => { mounted.current = true; void refresh(); return () => { mounted.current = false; request.current++ } }, [])
  const value = state.snapshot
  return <section className="ms-settings-card ms-storage-health" aria-label={t('Local storage health')} aria-busy={state.loading}>
    <div className="ms-section-heading"><h2>{t('Local storage health')}</h2><button type="button" className="ms-button" disabled={state.loading} onClick={() => void refresh()}>{t('Refresh storage information')}</button></div>
    <p>{t('These browser estimates cover this site or app profile, including other accounts and cached files. They are not the size of your account or backups.')}</p>
    {state.loading ? <p role="status">{t('Checking local storage…')}</p> : <>
      {value.status !== 'available' && <p role="status" className="ms-hint">{t(value.status === 'unsupported' ? 'This browser does not provide storage estimates.' : 'Storage information is unavailable. This check does not clear saved data.')}</p>}
      <dl><div><dt>{t('Estimated usage')}</dt><dd>{storageBytes(value.usage, locale) ?? t('Unavailable')}</dd></div><div><dt>{t('Reported quota')}</dt><dd>{storageBytes(value.quota, locale) ?? t('Unavailable')}</dd></div><div><dt>{t('Persistence')}</dt><dd>{t(value.persistent === true ? 'Granted by browser' : value.persistent === false ? 'Best effort' : 'Unavailable')}</dd></div></dl>
      {value.percent !== null && <><progress max="100" value={Math.min(100, Math.max(0, value.percent))} aria-label={t('Estimated storage usage')} /><p className="ms-hint">{t('{percent}% of reported quota', { percent: value.percent })}</p></>}
      {value.percent >= 80 && <p className="ms-notice" role="status">{t('The storage estimate is at least 80% of the reported quota. Keep exports outside the app before adding more large files.')}</p>}
    </>}
    <p className="ms-hint">{t('Persistence reduces automatic eviction risk; it is not a backup. Browser cleanup can still remove records and checkpoints together. This panel never deletes data or requests permission automatically.')}</p>
  </section>
}
