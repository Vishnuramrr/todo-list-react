import { useLanguage } from '../ui/LanguageProvider'
import { readBackgroundImage } from '../../lib/backgroundImage'
import Icon from '../ui/Icon'

const presets = [ ['Iris', '#7661d8'], ['Ocean', '#226bba'], ['Forest', '#24785f'], ['Rose', '#c34b76'], ['Amber', '#ac6816'], ['Slate', '#607084'] ]

export default function AppearanceFields({form,change,image,setImage,imageBusy,setImageBusy,uploadVersion,setError,preferences}) {
  const {t}=useLanguage()
  return <>
      <fieldset className="ms-choice-field"><legend>{t("Theme mode")}</legend><div className="ms-segmented">{['light','dark','system'].map((mode) => <label key={mode}><input type="radio" name="theme-mode" checked={form.draft.mode === mode} onChange={() => change('mode', mode)} /><Icon name={mode === 'dark' ? 'moon' : mode === 'system' ? 'grid' : 'sun'} size={16} />{mode==='system'?t("Automatic"):t(mode[0].toUpperCase()+mode.slice(1))}</label>)}</div></fieldset>
      <fieldset className="ms-choice-field"><legend>{t("Accent color")}</legend><div className="ms-accent-choices">{presets.map(([name, color]) => <button type="button" key={color} className="ms-accent-choice" style={{ '--swatch': color }} aria-label={t("{value0} accent",{value0:t(name)})} aria-pressed={form.draft.accent === color} onClick={() => change('accent', color)} />)}</div>
        <div className="ms-color-inputs"><label>{t("Custom accent")}<input type="color" aria-label={t("Custom accent color")} value={/^#[\da-f]{6}$/i.test(form.draft.accent) ? form.draft.accent : '#7661d8'} onChange={(event) => change('accent', event.target.value)} /></label><label className="ms-field">{t("Hex color")}<input maxLength={7} value={form.draft.accent} onChange={(event) => change('accent', event.target.value)} /></label></div>
      </fieldset>
      <fieldset className="ms-choice-field ms-background-fields"><legend>{t("Personal background")}</legend>
        <label className="ms-field">{t("Background image")}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={imageBusy || preferences.saving} onChange={async (event) => {
          const file = event.target.files?.[0]; event.target.value = ''; if (!file) return
          const version = ++uploadVersion.current
          setImageBusy(true); setError('')
          try { const next = await readBackgroundImage(file); if (uploadVersion.current === version) { setImage(next); form.setDraft((current) => ({ ...current, backgroundId: next.id })) } }
          catch (failure) { if (uploadVersion.current === version) setError(failure.message) }
          finally { if (uploadVersion.current === version) setImageBusy(false) }
        }} /></label>
        {imageBusy && <p role="status">{t("Preparing your background\u2026")}</p>}
        <label className="ms-field">{t("Saved background")}<select value={form.draft.backgroundId || ''} onChange={(event) => { uploadVersion.current++; setImageBusy(false); setImage(null); change('backgroundId', event.target.value || null) }}><option value="">{t("No background image")}</option>{preferences.assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}{image && <option value={image.id}>{t("{value0} (not saved yet)",{value0:image.name})}</option>}</select></label>
      </fieldset>
  </>
}
