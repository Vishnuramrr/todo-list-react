import { useEffect, useState } from 'react'
import { LanguageProvider, useLanguage } from '../ui/LanguageProvider'
import LanguagePicker from '../ui/LanguagePicker'
import PwaUpdateNotice from '../ui/PwaUpdateNotice'
import '../ui/RenderBoundary.css'

function Notice({ language, setLanguage, dark }) {
  const { t } = useLanguage()
  return <main className={`app ms-app ${dark ? 'dark' : ''}`}>
    <PwaUpdateNotice/>
    <section className="ms-render-recovery ms-app-recovery ms-connection-setup" aria-labelledby="connection-heading">
      <LanguagePicker value={language} onChange={setLanguage}/>
      <span className="ms-recovery-symbol" aria-hidden="true">!</span>
      <h1 id="connection-heading">{t('MySpace connection setup needs attention')}</h1>
      <p>{t('Sign-in is unavailable in this build. Your saved local records and backups have not been cleared.')}</p>
      <p>{t('Ask the app maintainer to check the connection settings and rebuild the app, then reopen it.')}</p>
      <p>{t('Reloading checks this build again; it does not repair missing settings or clear saved data.')}</p>
      <button className="ms-button ms-primary" type="button" onClick={() => window.location.reload()}>{t('Reload MySpace')}</button>
    </section>
  </main>
}

export default function ConnectionSetupNotice() {
  const [language, setLanguage] = useState(() => {
    try { return sessionStorage.getItem('myspace-auth-language') === 'hi' ? 'hi' : 'en' } catch { return 'en' }
  })
  const [dark] = useState(() => {
    try { return localStorage.getItem('react-todo-theme') === 'dark' } catch { return false }
  })
  useEffect(() => {
    try { sessionStorage.setItem('myspace-auth-language', language) } catch { /* Language selection still works in memory. */ }
  }, [language])
  return <LanguageProvider language={language}><Notice language={language} setLanguage={setLanguage} dark={dark}/></LanguageProvider>
}
