import { useLanguage } from '../ui/LanguageProvider'
import CompanionCard from './CompanionCard'

export default function CompanionWidget({companion,name,now,loading,error,onCustomize}){
  const {t}=useLanguage()
  if(loading)return <p className="ms-hint" role="status">{t('Loading your companion…')}</p>
  if(error)return <p className="ms-hint" role="status">{t('Companion settings are unavailable. Reload preferences to try again.')}</p>
  if(!companion?.visible)return <div className="ms-companion-disabled"><h2>{t('My Companion')}</h2><p className="ms-hint">{t('Your companion is disabled in Preferences.')}</p><button className="ms-button" onClick={onCustomize}>{t('Companion settings')}</button></div>
  return <CompanionCard compact companion={companion} name={name} now={now} onCustomize={onCustomize}/>
}
