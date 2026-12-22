import PreferencesPage from './PreferencesPage'

export default function PreferencesHub({preferences,onDraftState,onPreview}) {
  return <section className="ms-preferences-hub">
    <PreferencesPage preferences={preferences} onPreview={onPreview} onDraftState={onDraftState}/>
  </section>
}
