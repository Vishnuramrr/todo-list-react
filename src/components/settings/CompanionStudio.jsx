import { useSettingsDraftProtection } from '../../hooks/useSettingsDraftGuard'
import { useLanguage } from '../ui/LanguageProvider'
import { useState } from 'react'
import { avatars } from '../../lib/preferences'
import { usePreferenceDraft } from '../../hooks/usePreferenceDraft'
import CompanionAvatar from '../companion/CompanionAvatar'
import CompanionCard from '../companion/CompanionCard'

export function CompanionFields({ value, onChange }) {
  const {t}=useLanguage()
  return <>
      <label className="ms-field">{t("Companion name")}<input required maxLength={30} value={value.name} onChange={(event) => onChange('name', event.target.value)} /></label>
      <fieldset className="ms-choice-field"><legend>{t("Choose an avatar")}</legend><div className="ms-avatar-choices">{avatars.map((avatar) => <label key={avatar} className={value.avatar === avatar ? 'selected' : ''}>
        <input type="radio" name="companion-avatar" value={avatar} checked={value.avatar === avatar} onChange={() => onChange('avatar', avatar)} /><CompanionAvatar avatar={avatar} size={58} /><span>{t(avatar)}</span>
      </label>)}</div></fieldset>
      <label className="ms-field">{t("Encouragement style")}<select value={value.tone} onChange={(event) => onChange('tone', event.target.value)}><option value="gentle">{t("Gentle & reassuring")}</option><option value="upbeat">{t("Bright & upbeat")}</option><option value="focused">{t("Calm & focused")}</option></select></label>
      {Object.entries({ visible: 'Enable companion', greetings: 'Personalized time-of-day greetings', motivation: 'Daily motivational messages', celebrations: 'Encouragement when I complete a task' }).map(([key, label]) => <label className="ms-setting-toggle" key={key}><input type="checkbox" checked={value[key]} onChange={(event) => onChange(key, event.target.checked)} /><span>{t(label)}</span></label>)}
  </>
}

export default function CompanionStudio({ preferences, name, onDraftState,onHome }) {
  const {t}=useLanguage()

  const form = usePreferenceDraft(preferences.values.companion, preferences.revision)
  const [error, setError] = useState(''), [message, setMessage] = useState('')
  const [previewHour, setPreviewHour] = useState(9)
  useSettingsDraftProtection(onDraftState, form.dirty, preferences.saving, form.reset)
  const change = (key, value) => { form.setDraft({ ...form.draft, [key]: value }); setMessage('') }
  const previewDate = new Date(); previewDate.setHours(previewHour)
  return <section className="ms-settings-page ms-companion-studio" aria-label={t("Personal Companion settings")}>
    <header className="ms-page-heading"><div><h1>{t("My Companion")}</h1><p>{t("Choose a name, a colourful avatar and your encouragement style.")}</p></div><span className="ms-preference-badge">{t("Saved for your account on this device")}</span></header>
    <p className="ms-hint">{t("The Home companion widget is optional. Show or hide it in Customize widgets.")}{onHome&&<button type="button" className="ms-text-button" onClick={onHome}>{t("Go to Home")}</button>}</p>
    <div className="ms-studio-grid"><form className="ms-settings-card" onSubmit={async (event) => {
      event.preventDefault(); setError(''); setMessage('')
      try { const saved = await preferences.update({ companion: form.draft }, form.revision); form.accept(saved.values.companion, saved.revision); setMessage('Companion preferences saved on this device.') }
      catch (failure) { setError(failure.message) }
    }}>
      <fieldset className="ms-settings-fields" disabled={preferences.saving}>
      <CompanionFields value={form.draft} onChange={change}/>
      {form.stale && <p className="ms-hint">{t("Saved preferences changed in another window. Reload them before saving this draft.")}</p>}
      {error && <p className="auth-error" role="alert">{t(error)}</p>}{message && <p className="auth-success" role="status">{t(message)}</p>}
      <footer className="ms-settings-actions"><button type="button" className="ms-button" onClick={() => { form.reset(); setError(''); setMessage('') }}>{t("Reload saved settings")}</button><button type="submit" className="ms-button ms-primary" disabled={preferences.saving || !form.dirty || form.stale}>{t("Save companion")}</button></footer></fieldset>
    </form><div className="ms-studio-aside"><CompanionCard companion={form.draft} name={name} now={previewDate} preview />
      <div className="ms-preview-time" aria-label={t("Greeting preview time")}><button type="button" className="ms-button" aria-pressed={previewHour === 9} onClick={() => setPreviewHour(9)}>{t("Morning preview")}</button><button type="button" className="ms-button" aria-pressed={previewHour === 19} onClick={() => setPreviewHour(19)}>{t("Evening preview")}</button></div>
    </div></div>
  </section>
}
