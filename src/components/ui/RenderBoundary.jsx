import { Component } from 'react'
import { translate } from '../../lib/i18n'
import './RenderBoundary.css'

// A retry remounts UI only. This boundary never opens, clears or rewrites storage.
export default class RenderBoundary extends Component {
  state = { failed: false, language: 'en', dark: false }
  static getDerivedStateFromError() {
    return { failed: true, language: typeof document !== 'undefined' && document.documentElement.lang === 'hi' ? 'hi' : 'en', dark: typeof document !== 'undefined' && Boolean(document.querySelector('.app.dark')) }
  }
  render() {
    if (!this.state.failed) return this.props.children
    const language = ['en','hi'].includes(this.props.language) ? this.props.language : this.state.language
    const t = message => translate(language, message)
    return <section className={`ms-render-recovery ${this.props.scope === 'app' ? `app ms-app-recovery ${this.state.dark ? 'dark' : ''}` : ''}`} role="alert" lang={language}>
      <span className="ms-recovery-symbol" aria-hidden="true">!</span>
      <h1>{t('This screen could not be displayed')}</h1>
      <p>{t(this.props.scope === 'app' ? 'Try starting the app again.' : 'Try opening this screen again, or use the sidebar to open another screen.')}</p>
      <p>{t('This recovery screen does not clear saved records or backups. Unsaved edits on the affected screen may need to be entered again.')}</p>
      <button type="button" className="ms-button ms-primary" autoFocus onClick={() => { this.props.onRetry?.(); this.setState({ failed: false }) }}>{t('Try again')}</button>
    </section>
  }
}
