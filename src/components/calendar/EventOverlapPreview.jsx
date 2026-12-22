import { useLanguage } from '../ui/LanguageProvider'
import { eventOverlapPreview } from '../../lib/calendar'

export default function EventOverlapPreview({draft,events,loading,error}){
  const {t}=useLanguage()

  let preview,issue=''
  try{preview=eventOverlapPreview(draft,events)}catch(failure){issue=failure.message}
  return <section className="ms-event-overlap-preview" aria-label={t("Event overlap preview")}><h3>{t("Overlap preview")}</h3>
    {loading?<p className="ms-hint">{t("Loading saved events\u2026")}</p>:error?<p className="ms-hint">{t("Saved events could not be loaded. Overlaps cannot be checked yet.")}</p>:issue?<p className="ms-hint">{t(issue)}</p>:draft.allDay?<p className="ms-hint">{t("All-day events are excluded from this timed-event preview.")}</p>:<>
      {preview.invalidCount>0&&<p className="ms-hint">{t("Some saved events could not be checked and remain preserved for review.")}</p>}
      {preview.conflicts.length?<div className="ms-notice"><strong>{t("{value0} overlapping timed events",{value0:preview.conflicts.length})}</strong><ul>{preview.conflicts.slice(0,10).map((row,index)=><li key={index}>{row.title} · {row.start.replace('T',' ')} – {row.end.replace('T',' ')}</li>)}</ul>{preview.conflicts.length>10&&<p className="ms-hint">{t("Showing the first 10 overlaps.")}</p>}</div>:<p className="ms-hint">{t("No timed overlaps found in the checked events.")}</p>}
    </>}
    <p className="ms-hint">{t("This preview uses currently loaded events. Overlaps are allowed; saving does not move other events or rearrange plans.")}</p>
  </section>
}
