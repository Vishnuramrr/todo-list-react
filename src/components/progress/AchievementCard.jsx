import { useLanguage } from '../ui/LanguageProvider'
import Icon from '../ui/Icon'

export default function AchievementCard({badge}){
  const {t,locale}=useLanguage()
  return <article className={`ms-progress-card ms-badge ${badge.unlocked?'unlocked':'locked'}`} data-badge-id={badge.id} data-badge-group={badge.group} aria-labelledby={`badge-title-${badge.id}`}>
    <div className="ms-badge-top"><span className="ms-badge-medallion" aria-hidden="true"><Icon name={badge.icon} size={34}/><span className="ms-badge-seal"><Icon name={badge.unlocked?'check':'clock'} size={12}/></span></span><span className="ms-badge-state">{t(badge.unlocked?'Unlocked':'Locked')}</span></div>
    <h3 id={`badge-title-${badge.id}`}>{t(badge.title)}</h3><p className="ms-badge-description">{t(badge.description)}</p>
    <div className="ms-badge-meter"><span>{t(badge.unlocked?'Requirement met':'Unlock progress')}</span><strong>{Math.min(badge.value,badge.target).toLocaleString(locale)} / {badge.target.toLocaleString(locale)}</strong></div>
    <progress max={badge.target} value={Math.min(badge.target,badge.value)} aria-label={t('{value0} achievement progress',{value0:t(badge.title)})}/>
    <dl className="ms-badge-details"><div><dt>{t('Related activity XP')}</dt><dd>{badge.activityXp.toLocaleString(locale)} XP</dd></div><div><dt>{t('Verified date')}</dt><dd>{badge.unlocked?(badge.verifiedAt?<time dateTime={badge.verifiedAt}>{new Date(badge.verifiedAt).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'})}</time>:t('Date unavailable')):t('Not unlocked yet')}</dd></div></dl>
  </article>
}
