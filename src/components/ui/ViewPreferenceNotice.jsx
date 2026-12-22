import { useLanguage } from './LanguageProvider'

export default function ViewPreferenceNotice({ status }) {
  const { t } = useLanguage()
  if (!status.issue) return null
  const message = status.issue === 'conflict'
    ? 'Saved view preferences changed elsewhere. Your temporary choice is preserved. Choose which view to use.'
    : status.issue === 'invalid'
      ? 'Some saved view preferences are invalid. Safe defaults are shown; the stored value has not been changed.'
      : status.issue === 'read'
        ? 'Saved view preferences could not be read. The current view may be temporary.'
        : 'This view could not be saved on this device. Your temporary choice is retained while navigating in this app session.'
  return <div className="ms-notice ms-view-preference-notice" role="status" aria-live="polite">
    <span>{t(message)}</span><div className="ms-inline-actions">
      {status.issue === 'conflict' ? <><button className="ms-button" type="button" onClick={status.reload}>{t('Use saved view')}</button><button className="ms-button" type="button" onClick={() => void status.keep()}>{t('Keep my view')}</button></>
        : status.pending ? <button className="ms-button" type="button" onClick={() => void status.retry()}>{t('Retry saving view')}</button>
          : <button className="ms-button" type="button" onClick={status.reload}>{t('Reload saved view')}</button>}
    </div>
  </div>
}
