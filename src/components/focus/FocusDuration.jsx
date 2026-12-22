import { useEffect, useState } from 'react'
import { useLanguage } from '../ui/LanguageProvider'

const presets = [5, 10, 15, 25, 30, 45, 60]
export default function FocusDuration({ minutes, mode, disabled, onChange, onPendingChange }) {
  const { t } = useLanguage()
  const [custom, setCustom] = useState(!presets.includes(minutes))
  const [draft, setDraft] = useState(String(minutes))
  const maximum = mode === 'short' ? 60 : mode === 'long' ? 120 : 180
  useEffect(() => { setDraft(String(minutes)); setCustom(!presets.includes(minutes)) }, [minutes, mode])
  const valid = /^\d+$/.test(draft) && Number(draft) >= 1 && Number(draft) <= maximum
  const showCustom = custom || !presets.includes(minutes)
  useEffect(() => { onPendingChange(showCustom && (!valid || Number(draft) !== minutes)) }, [showCustom, draft, valid, minutes, onPendingChange])
  return <div className="ms-focus-duration">
    <label className="ms-field">{t('Duration')}<select aria-label={t('Timer duration')} disabled={disabled} value={showCustom ? 'custom' : minutes} onChange={event => {
      if (event.target.value === 'custom') { setCustom(true); setDraft(String(minutes)) }
      else { setCustom(false); void onChange(Number(event.target.value)) }
    }}>{presets.map(value => <option key={value} value={value}>{t('{value0} minutes', { value0: value })}</option>)}<option value="custom">{t('Custom duration')}</option></select></label>
    {showCustom && <form className="ms-focus-custom-duration" onSubmit={async event => { event.preventDefault(); if (!disabled && valid) await onChange(Number(draft)) }}>
      <label className="ms-field">{t('Custom minutes')}<input aria-label={t('Custom minutes')} type="number" min="1" max={maximum} step="1" required disabled={disabled} value={draft} aria-invalid={!valid} aria-describedby="ms-focus-duration-hint" onChange={event => setDraft(event.target.value)}/></label>
      <button type="submit" className="ms-button" disabled={disabled || !valid || Number(draft) === minutes}>{t('Set duration')}</button>
      <span className="ms-hint" id="ms-focus-duration-hint">{t('Choose 1–{maximum} whole minutes.', { maximum })}</span>
    </form>}
    {disabled && <p className="ms-hint">{t('Finish the session and save any settings edits to change duration.')}</p>}
  </div>
}
