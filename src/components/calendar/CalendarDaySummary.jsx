import { useLanguage } from '../ui/LanguageProvider'
import { timedEventSummary } from '../../lib/calendar'
import { clock } from '../../lib/planner'

export default function CalendarDaySummary({date,events,loading,compact=false,detailsOnly=false}){
  const {t}=useLanguage()

  if(loading)return compact?null:<p role="status">{t("Loading event availability\u2026")}</p>
  const summary=timedEventSummary(events,date)
  if(compact&&!summary.invalidCount&&!summary.overlaps.length)return null
  return <section className="ms-calendar-day-summary" aria-label={t("Timed event summary")}>
    {!compact&&<><h3>{t("Event availability")}</h3><p className="ms-hint">{t("{value0} timed events occupy {value1} minutes on this date. Overlapping time is counted once. All-day events, tasks and habits are excluded from this total.",{value0:summary.eventCount,value1:summary.busyMinutes})}</p></>}
    {!detailsOnly&&summary.invalidCount>0&&<p className="ms-notice">{t("Some timed events need review and are excluded from this summary. Existing records are preserved.")}</p>}
    {!detailsOnly&&summary.overlaps.length>0&&<div className="ms-notice"><strong>{t("Overlapping timed events")}</strong><ul>{summary.overlaps.slice(0,20).map((row,index)=><li key={index}>{clock(row.start)} – {clock(row.end)} · {row.titles.join(' / ')}</li>)}</ul>{summary.overlaps.length>20&&<p className="ms-hint">{t("Showing 20 of {value0} overlapping pairs. ",{value0:summary.overlaps.length})}</p>}</div>}
  </section>
}
