import { useLanguage } from './LanguageProvider'
import { useSyncExternalStore } from 'react'
import { pwaUpdates } from '../../lib/pwaUpdates'
import './PwaUpdateNotice.css'

export default function PwaUpdateNotice(){
  const {t}=useLanguage()
  const state=useSyncExternalStore(pwaUpdates.subscribe,pwaUpdates.getSnapshot,pwaUpdates.getSnapshot)
  if(state==='idle')return null
  return <aside className="ms-update-notice" aria-label={t("App update notice")}><div role="status"><strong>{t(state==='ready'?'An update is ready':'Offline support needs attention')}</strong><p>{t(state==='ready'?'Save your edits before updating. Then close all MySpace tabs and app windows and reopen. Open pages will not reload automatically.':'Offline support could not be initialized. You can continue using MySpace online.')}</p></div><button type="button" className="ms-button" onClick={pwaUpdates.dismiss}>{t("Not now")}</button></aside>
}
