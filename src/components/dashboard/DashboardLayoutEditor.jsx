import { useLanguage } from '../ui/LanguageProvider'
import Icon from '../ui/Icon'
import { widgetIds, widgetLabels } from '../../lib/dashboardLayout'

export default function DashboardLayoutEditor({ editor }) {
  const { t } = useLanguage()
  const conflict = editor.stale || editor.issue === 'conflict'
  return <>
    <div className="ms-section-heading ms-widget-heading"><div><span className="ms-eyebrow">{t('A LITTLE CLARITY FOR YOUR DAY')}</span><h2>{t('Your workspace')}</h2></div>
      {!editor.editing && <button ref={editor.opener} className="ms-button ms-widget-customize" type="button" onClick={editor.begin}><Icon name="grid" size={15}/>{t('Customize widgets')}</button>}
    </div>
    {editor.editing && <section className="ms-layout-editor" aria-label={t('Dashboard layout editor')} aria-busy={editor.busy}>
      <h3>{t('Edit dashboard layout')}</h3>
      <p className="ms-hint">{t('Drag a handle, use its arrow keys, or use the move buttons. Locked widgets stay in their slots. Changes are saved only when you choose Save layout.')}</p>
      <fieldset className="ms-widget-menu" disabled={editor.busy}><legend>{t('Widget visibility')}</legend><div className="ms-widget-visibility">{widgetIds.filter(id=>!['upcoming','activity'].includes(id)).map(id => <label key={id}><input type="checkbox" checked={editor.layout[id]} onChange={() => editor.change({ ...editor.layout, [id]: !editor.layout[id] })}/>{t(widgetLabels[id])}</label>)}</div></fieldset>
      {conflict && <div className="ms-notice ms-layout-notice" role="status"><p>{t('The saved layout changed elsewhere. Your draft is preserved. Review which layout to keep.')}</p><div className="ms-inline-actions"><button className="ms-button" type="button" disabled={editor.busy} onClick={editor.loadSaved}>{t('Use saved layout')}</button><button className="ms-button" type="button" disabled={editor.busy} onClick={() => void editor.save(true)}>{t('Keep my layout')}</button></div></div>}
      {editor.issue && editor.issue !== 'conflict' && <p className="ms-notice ms-layout-notice" role="alert">{t('Layout could not be saved. Your edits are still here. Retry saving or cancel to use the saved layout.')}</p>}
      <div className="ms-inline-actions"><button className="ms-button" type="button" disabled={editor.busy} onClick={editor.cancel}>{t('Cancel layout changes')}</button><button className="ms-button ms-primary" type="button" disabled={editor.busy || conflict} onClick={() => void editor.save()}>{t(editor.busy ? 'Saving layout…' : editor.issue ? 'Retry saving layout' : 'Save layout')}</button></div>
    </section>}
    <p className="ms-layout-message" role="status" aria-live="polite">{editor.message ? t(editor.message) : ''}</p>
  </>
}
