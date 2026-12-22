import { useSettingsDraftProtection } from '../../hooks/useSettingsDraftGuard'
import { useLanguage } from '../ui/LanguageProvider'
import { useEffect, useRef, useState } from 'react'
import { usePreferenceDraft } from '../../hooks/usePreferenceDraft'
import AppearanceFields from './AppearanceFields'
import { validateTheme } from '../../lib/preferences'
import Icon from '../ui/Icon'

export default function ThemeStudio({ preferences, onPreview, onDraftState, embedded = false }) {
  const {t}=useLanguage()

  const form = usePreferenceDraft(preferences.values.theme, preferences.revision)
  const [image, setImage] = useState(null), [imageBusy, setImageBusy] = useState(false)
  const [themeName, setThemeName] = useState(''), [error, setError] = useState(''), [message, setMessage] = useState('')
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    update(); query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  const uploadVersion = useRef(0)
  useSettingsDraftProtection(onDraftState, form.dirty || Boolean(themeName) || Boolean(image), preferences.saving || imageBusy, () => { uploadVersion.current++; setImageBusy(false); setImage(null); setThemeName(''); form.reset() })
  useEffect(() => () => { uploadVersion.current++; onPreview(null) }, [onPreview])
  useEffect(() => {
    try { onPreview({ theme: validateTheme(form.draft), image }) } catch { /* retain the last valid preview while typing hex */ }
  }, [form.draft, image, onPreview])
  const change = (key, value) => { form.setDraft({ ...form.draft, [key]: value }); setMessage('') }
  async function save(named = false) {
    setError(''); setMessage('')
    try {
      const theme = validateTheme(form.draft)
      const savedThemes = named ? [...preferences.values.savedThemes, { id: crypto.randomUUID(), name: themeName, theme }] : preferences.values.savedThemes
      const saved = await preferences.update({ theme, savedThemes }, form.revision, image)
      form.accept(saved.values.theme, saved.revision); setImage(null)
      if (named) setThemeName('')
      setMessage(named ? 'Personal theme saved and applied.' : 'Appearance saved on this device.')
    } catch (failure) { setError(failure.message) }
  }
  return <section className="ms-settings-page ms-theme-studio" aria-label={t(embedded ? "Appearance settings" : "Theme Studio")}>
    <header className="ms-page-heading"><div><span className="ms-eyebrow">{t("MAKE YOURSELF AT HOME")}</span><h1>{t(embedded ? "Appearance" : "Theme Studio")}</h1><p>{t("A space that feels like you. Preview freely, then save your favorites.")}</p></div><span className="ms-preference-badge">{t("Live preview \xB7 unsaved until you save")}</span></header>
    <div className="ms-studio-grid"><form className="ms-settings-card" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <fieldset className="ms-settings-fields" disabled={preferences.saving}><h2>{t("Light, color & character")}</h2>
      <AppearanceFields {...{form,change,image,setImage,imageBusy,setImageBusy,uploadVersion,setError,preferences}}/>
      {form.stale && <p className="ms-hint">{t("Saved settings changed elsewhere. Reload before saving this draft.")}</p>}
      {error && <p role="alert" className="auth-error">{t(error)}</p>}{message && <p role="status" className="auth-success">{t(message)}</p>}
      <footer className="ms-settings-actions"><button type="button" className="ms-button" disabled={preferences.saving} onClick={() => { uploadVersion.current++; setImageBusy(false); setImage(null); form.reset(); setError(''); setMessage('') }}>{t("Revert preview")}</button><button type="submit" className="ms-button ms-primary" disabled={preferences.saving || imageBusy || !form.dirty || form.stale}>{t("Save appearance")}</button></footer></fieldset>
    </form><div className="ms-studio-aside">
      <div className="ms-settings-card ms-theme-preview"><span className="ms-eyebrow">{t("YOUR WORKSPACE, REIMAGINED")}</span><h2>{t("Room for a fresh perspective.")}</h2><p>{t("Typography, accent and card choices preview throughout your workspace. Unsaved appearance changes require confirmation before leaving.")}</p><div className="ms-preview-sample"><Icon name="check" /><span>{t("A little clarity.")}<small>{t("A little progress, every day.")}</small></span><span className="ms-preview-dot" /></div><span className="ms-button ms-primary">{t("Your next step")}</span></div>
      <section className="ms-settings-card"><h2>{t("Your personal themes")}</h2><p>{t("Keep up to 10 looks and switch whenever you like. Archived looks remain in preference history.")}</p><label className="ms-field">{t("Theme name")}<input maxLength={40} disabled={preferences.saving} value={themeName} onChange={(event) => setThemeName(event.target.value)} placeholder={t("e.g. Quiet mornings")} /></label><button type="button" className="ms-button" disabled={!themeName.trim() || imageBusy || preferences.saving || form.stale} onClick={() => void save(true)}>{t("Save as personal theme")}</button>
        {!preferences.values.savedThemes.length && <p className="ms-hint">{t("Your saved themes will appear here.")}</p>}
        <ul className="ms-saved-themes">{preferences.values.savedThemes.map((item) => <li key={item.id}><span className="ms-saved-swatch" style={{ background: item.theme.accent }} /><strong>{item.name}</strong><button type="button" className="ms-text-button" disabled={preferences.saving} onClick={() => { uploadVersion.current++; setImageBusy(false); setImage(null); form.setDraft(item.theme); setMessage('Theme loaded into preview. Save appearance to keep it.') }}>{t("Preview theme")}</button><button type="button" className="ms-text-button" aria-label={t("Archive theme {value0}",{value0:item.name})} disabled={preferences.saving || imageBusy || form.dirty || form.stale} onClick={async () => {
          setError(''); try { const saved = await preferences.update({ savedThemes: preferences.values.savedThemes.filter((theme) => theme.id !== item.id) }, form.revision); form.accept(saved.values.theme, saved.revision); setMessage('Theme archived in preference history.') } catch (failure) { setError(failure.message) }
        }}>{t("Archive")}</button></li>)}</ul>
      </section>
      <section className="ms-settings-card"><h2>{t("Accessibility")}</h2><p role="status" data-motion-status>{t(reducedMotion ? "Reduced motion is on" : "Standard motion is on")}</p><p className="ms-hint">{t("Animations follow your device’s reduced-motion setting.")}</p></section>
    </div></div>
  </section>
}
