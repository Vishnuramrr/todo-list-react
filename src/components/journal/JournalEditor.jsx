import { useLanguage } from '../ui/LanguageProvider'
import { useEffect, useState } from 'react'
import { Dialog } from '../ui/Dialog'
import { localDate } from '../../lib/tasks'
import { moods, moodLabels } from '../../lib/personal'

export default function JournalEditor({entry,onSave,onClose}){
  const {t}=useLanguage()

  const [original]=useState(()=>entry || {id:crypto.randomUUID(),title:'',content:'',date:localDate(),mood:''})
  const [draft,setDraft]=useState(original),[busy,setBusy]=useState(false),[error,setError]=useState(''),[discard,setDiscard]=useState(false)
  const dirty=['title','content','date','mood'].some(key=>draft[key]!==original[key])
  useEffect(()=>{const handler=event=>{if(dirty || busy){event.preventDefault();event.returnValue=''}};window.addEventListener('beforeunload',handler);return()=>window.removeEventListener('beforeunload',handler)},[dirty,busy])
  const close=()=>{if(!busy){if(dirty)setDiscard(true);else onClose()}}
  const change=(key,value)=>{setDiscard(false);setDraft(old=>({...old,[key]:value}))}
  return <Dialog title={entry?t("Edit journal entry"):t("Write a journal entry")} onClose={close} className="ms-journal-editor"><form onSubmit={async event=>{event.preventDefault();setBusy(true);setError('');try{await onSave(draft,entry?.revision ?? null);onClose()}catch(failure){setError(failure.message)}finally{setBusy(false)}}}>
    <fieldset className="ms-editor-body ms-personal-fields" disabled={busy}><label className="ms-field">{t("Entry title")}<input data-dialog-initial-focus maxLength={200} placeholder={t("A thought to remember")} value={draft.title} onChange={event=>change('title',event.target.value)} /></label><div className="ms-form-grid"><label className="ms-field">{t("Entry date")}<input type="date" required value={draft.date} onChange={event=>change('date',event.target.value)} /></label><label className="ms-field">{t("Mood")}<select value={draft.mood} onChange={event=>change('mood',event.target.value)}><option value="">{t("Prefer not to say")}</option>{moods.map(mood=><option key={mood} value={mood}>{t(moodLabels[mood])}</option>)}</select></label></div><label className="ms-field">{t("Reflection")}<textarea rows={10} required maxLength={50000} value={draft.content} placeholder={t("Write what is on your mind…")} onChange={event=>change('content',event.target.value)} /></label><details className="ms-journal-storage"><summary>{t("Storage and privacy")}</summary><p className="ms-hint">{t("Saved only for this account on this device. Your entries are plain text and are not uploaded. Browser storage is not encrypted by MySpace. Choose Save entry before leaving.")}</p></details>{error && <p role="alert">{t(error)}</p>}
    {discard && <div className="ms-notice" role="alert"><span>{t("Discard your unsaved changes?")}</span><button type="button" className="ms-button" onClick={()=>setDiscard(false)}>{t("Keep writing")}</button><button type="button" className="ms-button ms-danger" onClick={onClose}>{t("Discard changes")}</button></div>}</fieldset>
    <footer className="ms-dialog-footer"><button type="button" className="ms-button" disabled={busy} onClick={close}>{t("Cancel")}</button><button type="submit" className="ms-button ms-primary" disabled={busy}>{busy?t("Saving\u2026"):t("Save entry")}</button></footer>
  </form></Dialog>
}
