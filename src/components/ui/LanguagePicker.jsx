import { useLanguage } from './LanguageProvider'

export default function LanguagePicker({value,onChange,disabled=false}){
  const {t}=useLanguage()
  return <label className="ms-language-picker"><span className="sr-only">{t('Language')}</span><select aria-label={t('Language')} data-language-picker value={value} disabled={disabled} onChange={event=>onChange(event.target.value)}><option value="en">{t("English")}</option><option value="hi">हिन्दी</option></select></label>
}
