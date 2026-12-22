import { useLanguage } from './LanguageProvider'
import { clock } from '../../lib/planner'
import './TimeWindows.css'

export default function TimeWindows({availability,onChoose,canChoose=true}){
  const {t}=useLanguage()

  return <details className="ms-time-windows"><summary>{t("Event-free windows \xB7 largest gap {value0} min",{value0:availability.largestGap})}</summary>
    <p className="ms-hint">{t("{value0} minutes across {value1} windows. Based on events only; tasks, habits, breaks and saved plan blocks are not subtracted.",{value0:availability.availableMinutes,value1:availability.slots.length})}</p>
    {!availability.slots.length?<p className="ms-hint">{t("No event-free time in this window.")}</p>:<ul>{availability.slots.slice(0,12).map(row=><li key={`${row.start}:${row.end}`}><strong>{clock(row.start)} – {clock(row.end)}</strong><span>{t("{value0} min",{value0:row.end-row.start})}</span>{onChoose&&<button className="ms-text-button" aria-label={t("Plan in {value0} to {value1}",{value0:clock(row.start),value1:clock(row.end)})} disabled={!canChoose||row.end-row.start<5} onClick={()=>onChoose(row)}>{t("Plan here")}</button>}</li>)}</ul>}
    {availability.slots.length>12&&<p className="ms-hint">{t("Showing the first 12 of {value0} windows.",{value0:availability.slots.length})}</p>}
  </details>
}
