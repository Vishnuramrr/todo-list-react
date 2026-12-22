import { useLanguage } from '../ui/LanguageProvider'
import { formatFocus } from '../../lib/personal'
import './FocusVisual.css'

export default function FocusVisual({style,remaining,duration,status}){
  const {t}=useLanguage()
  const fraction=duration>0?Math.max(0,Math.min(1,1-remaining/duration)):0
  const elapsed=Math.max(0,duration-remaining)
  const countdown=<div className="ms-focus-time" role="timer" aria-label={t('Focus countdown')} aria-live="off">{formatFocus(remaining)}</div>
  return <div className={`ms-focus-visual ${style}`} data-status={status||'idle'}><div className="ms-focus-dial"><svg className="ms-focus-countdown-circle" viewBox="0 0 240 240" role="progressbar" aria-label={t('Session progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fraction*100)}><circle className="ms-focus-ring-track" cx="120" cy="120" r="108"/><circle className="ms-focus-ring-fill" cx="120" cy="120" r="108" pathLength="100" strokeDasharray={`${fraction*100} 100`} transform="rotate(-90 120 120)"/></svg>
    {style==='classic'&&<svg className="ms-focus-analog" viewBox="0 0 240 240" aria-hidden="true">{Array.from({length:12},(_,i)=><line className="ms-focus-tick" key={i} x1="120" y1="30" x2="120" y2={i%3===0?'42':'36'} transform={`rotate(${i*30} 120 120)`}/>)}<line className="ms-focus-hand hour" x1="120" y1="120" x2="120" y2="78" transform={`rotate(${elapsed/3600000*30} 120 120)`}/><line className="ms-focus-hand minute" x1="120" y1="120" x2="120" y2="55" transform={`rotate(${elapsed/60000*6} 120 120)`}/><line className="ms-focus-hand second" x1="120" y1="130" x2="120" y2="49" transform={`rotate(${elapsed/1000*6} 120 120)`}/><circle cx="120" cy="120" r="5" fill="var(--accent)"/></svg>}
    {style!=='classic'&&countdown}</div>
    {style==='classic'&&countdown}
    <span className="ms-focus-visual-caption">{t(status==='finished'?'A little progress, well earned.':style==='classic'?'Elapsed time, at your pace.':'Make room for one thing.')}</span>
  </div>
}
