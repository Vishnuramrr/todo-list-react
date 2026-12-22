import { useSettingsDraftProtection } from '../../hooks/useSettingsDraftGuard'
import { useLanguage } from '../ui/LanguageProvider'
import { useEffect, useRef, useState } from 'react'
import AppearanceFields from './AppearanceFields'
import { validateTheme } from '../../lib/preferences'
import { usePreferenceDraft } from '../../hooks/usePreferenceDraft'

export default function PreferencesPage({ preferences, onDraftState, onPreview }) {
  const {t}=useLanguage()
  const form = usePreferenceDraft({ workspace: preferences.values.workspace, theme: preferences.values.theme }, preferences.revision)
  const [error,setError]=useState(''),[message,setMessage]=useState('')
  const [image,setImage]=useState(null),[imageBusy,setImageBusy]=useState(false)
  const uploadVersion=useRef(0)
  const reset=()=>{uploadVersion.current++;setImage(null);setImageBusy(false);form.reset();setError('');setMessage('')}
  useSettingsDraftProtection(onDraftState,form.dirty||Boolean(image),preferences.saving||imageBusy,reset)
  useEffect(()=>()=>{uploadVersion.current++;onPreview(null)},[onPreview])
  useEffect(()=>{try{onPreview({theme:validateTheme(form.draft.theme),image})}catch{/* Keep the last valid preview while editing a hex value. */}},[form.draft.theme,image,onPreview])
  const change=(key,value)=>{form.setDraft(current=>({...current,theme:{...current.theme,[key]:value}}));setMessage('')}
  const appearanceForm={...form,draft:form.draft.theme,setDraft:next=>form.setDraft(current=>({...current,theme:typeof next==='function'?next(current.theme):next}))}
  const changeWorkspace=(key,value)=>{form.setDraft(current=>({...current,workspace:{...current.workspace,[key]:value}}));setMessage('')}
  return <section className="ms-settings-page" aria-label={t('User preferences')}>
    <header className="ms-page-heading"><div><h1>{t('Preferences')}</h1></div></header>
    <form className="ms-settings-card ms-preferences-compact" onSubmit={async event=>{
      event.preventDefault();setError('');setMessage('')
      try{const saved=await preferences.update({...form.draft,theme:validateTheme(form.draft.theme)},form.revision,image);form.accept({workspace:saved.values.workspace,theme:saved.values.theme},saved.revision);setImage(null);setMessage('Display preferences saved.')}
      catch(failure){setError(failure.message)}
    }}>
      <fieldset className="ms-settings-fields ms-preferences-fields" disabled={preferences.saving}>
        <div className="ms-preferences-general">

            <label className="ms-field">{t('Workspace display name')}<input maxLength={60} placeholder={t('Use my account name')} value={form.draft.workspace.displayName} onChange={event=>changeWorkspace('displayName',event.target.value)}/></label>
            <label className="ms-field">{t('Preferred language')}<select value={form.draft.workspace.language} onChange={event=>changeWorkspace('language',event.target.value)}><option value="en">English</option><option value="hi">हिन्दी</option></select></label>

        </div>
        <div className="ms-preferences-appearance">
          <AppearanceFields form={appearanceForm} {...{change,image,setImage,imageBusy,setImageBusy,uploadVersion,setError,preferences}}/>
        </div>
        {form.stale&&<p className="ms-hint" role="status">{t('Preferences changed elsewhere. Reload saved preferences before editing.')}</p>}
        <footer className="ms-settings-actions"><button type="button" className="ms-button" onClick={reset}>{t('Reload saved preferences')}</button><button type="submit" className="ms-button ms-primary" disabled={(!form.dirty&&!image)||form.stale||preferences.saving||imageBusy}>{t('Save preferences')}</button></footer>
      </fieldset>
    </form>
    {error&&<p className="auth-error" role="alert">{t(error)}</p>}{message&&<p className="auth-success" role="status">{t(message)}</p>}
  </section>
}
