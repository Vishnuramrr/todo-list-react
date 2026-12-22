import { useLanguage } from './LanguageProvider'
import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

export function Dialog({ title, onClose, children, className = '' }) {
  const {t}=useLanguage()
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    const previousFocus = document.activeElement
    dialog.showModal()
    // React's autoFocus runs while the native dialog is still closed. Focus the
    // explicitly marked control after showModal; native modal tabbing stays intact.
    dialog.querySelector('[data-dialog-initial-focus]:not(:disabled)')?.focus({ preventScroll: true })
    return () => {
      dialog.close()
      const otherDialog = document.querySelector('dialog[open]')
      if (previousFocus?.isConnected && (!otherDialog || otherDialog.contains(previousFocus))) previousFocus.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={ref} className={`ms-dialog ${className}`} onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => { if (event.target === event.currentTarget) {
      const bounds = event.currentTarget.getBoundingClientRect()
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose()
    } }} aria-label={t(title)}>
    <header className="ms-dialog-header"><h2>{t(title)}</h2><button type="button" className="ms-icon-button" onClick={onClose} aria-label={t("Close dialog")}><Icon name="close" /></button></header>
    {children}
  </dialog>
}
export function ConfirmDialog({ title, message, onClose, onConfirm }) {
  const {t}=useLanguage()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <Dialog title={title} onClose={() => { if (!busy) onClose() }}>
    <p className="ms-dialog-copy">{t(message)}</p>{error && <p className="ms-dialog-copy auth-error" role="alert">{t(error)}</p>}<footer className="ms-dialog-footer">
      <button type="button" className="ms-button" data-dialog-initial-focus disabled={busy} onClick={onClose}>{t("Cancel")}</button>
      <button type="button" className="ms-button ms-danger" disabled={busy} onClick={async () => {
        setBusy(true)
        try { if (await onConfirm()) onClose(); else setError('Could not delete these tasks. Please try again.') }
        catch (failure) { setError(failure.message) } finally { setBusy(false) }
      }}>{t(busy ? 'Deleting…' : 'Delete')}</button>
    </footer>
  </Dialog>
}
