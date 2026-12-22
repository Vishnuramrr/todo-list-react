import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { Dialog } from '../ui/Dialog'

export default function SignOutDialog({onClose,onReview,onSignOut,authError}){
  const {t}=useLanguage()
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  return <Dialog title={t("Sign out with unsaved plan?")} onClose={()=>{if(!busy)onClose()}}>
    <p className="ms-dialog-copy">{t("Signing out discards the unsaved planner draft retained in this session. Saved records and recovery checkpoints stay on this device. Review and save your plan first if you want to keep these edits.")}</p>
    {(error||authError)&&<p className="ms-dialog-copy" role="alert">{t(error||authError)}</p>}
    <footer className="ms-dialog-footer"><button className="ms-button" disabled={busy} onClick={onClose}>{t("Keep working")}</button><button className="ms-button" disabled={busy} onClick={onReview}>{t("Review planner")}</button><button className="ms-button ms-danger" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await onSignOut()}catch(failure){setError(failure.message)}finally{setBusy(false)}}}>{t(busy?'Signing out…':'Sign out and discard draft')}</button></footer>
  </Dialog>
}
