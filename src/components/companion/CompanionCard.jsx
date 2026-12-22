import { useLanguage } from '../ui/LanguageProvider'
import { companionMessage } from '../../lib/preferences'
import CompanionAvatar from './CompanionAvatar'
export default function CompanionCard({ companion, name, now = new Date(), onCustomize, preview = false,compact=false }) {
  const {t}=useLanguage()

  if (!companion.visible && !preview) return null
  const message = companionMessage(companion, now, name)
  const greeting = `${t(now.getHours()<12?'Good morning':now.getHours()<17?'Good afternoon':'Good evening')}${name?`, ${name.split(' ')[0]}`:''}.`
  return <section className={`ms-companion-card ${compact?'ms-companion-compact':''}`} aria-label={preview?t("Companion preview"):t("Personal companion")}>
    <CompanionAvatar avatar={companion.avatar} size={compact?52:80}/>
    <div><span className="ms-eyebrow">{preview?t("YOUR COMPANION PREVIEW"):t("A MOMENT WITH")} {companion.name}</span>
      <h2>{companion.greetings?greeting:t("{value0} is here for you.",{value0:companion.name})}</h2>
      <p>{companion.motivation?t(message.motivation):t("A quiet companion for your personal space.")}</p></div>
    {onCustomize && <button className="ms-text-button" type="button" onClick={onCustomize}>{t("Customize companion")}</button>}
  </section>
}
