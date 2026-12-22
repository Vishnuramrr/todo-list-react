import { useLanguage } from '../ui/LanguageProvider'
import { useLayoutEffect, useRef } from 'react'
import '../Sidebar.css'
import Icon from '../ui/Icon'

const groups = [
  { title: 'WORKSPACE', items: [ ['home', 'Home', 'home'], ['tasks', 'My Tasks', 'tasks'], ['calendar', 'Smart Calendar', 'calendar'], ['projects', 'Projects', 'folder'] ] },
  { title: 'YOUR RHYTHM', items: [ ['habits', 'Habits', 'repeat'], ['focus', 'Focus Room', 'clock'], ['journal', 'Daily Journal', 'journal'] ] },
  { title: 'MAKE IT YOURS', items: [ ['preferences', 'Preferences', 'settings'] ] },
]
export default function Sidebar({ user, activePage, onNavigate, menuOpen, onToggleMenu, pendingCount }) {
  const {t}=useLanguage()
  const menu = useRef(null), toggle = useRef(null), wasOpen = useRef(menuOpen)
  useLayoutEffect(() => {
    // The mobile navigation is an inline disclosure, not a modal. Restore focus
    // only if collapsing it would hide the currently focused control.
    if (wasOpen.current && !menuOpen && window.matchMedia('(max-width: 760px)').matches && menu.current?.contains(document.activeElement)) {
      toggle.current?.focus({ preventScroll: true })
    }
    wasOpen.current = menuOpen
  }, [menuOpen])
  const handleKeyDown = event => {
    if (event.key !== 'Escape' || !menuOpen || !window.matchMedia('(max-width: 760px)').matches || document.querySelector('dialog[open]')) return
    event.preventDefault()
    event.stopPropagation()
    onToggleMenu()
    toggle.current?.focus({ preventScroll: true })
  }
  const name = user.user_metadata?.full_name || user.email?.split('@')[0] || 'My workspace'
  return <aside className={`workspace-sidebar ${menuOpen ? 'menu-open' : ''}`} onKeyDown={handleKeyDown}>
    <div className="sidebar-brand"><span className="brand-icon"><Icon name="spark" size={25} /></span><div><h2>{t("MySpace")}<span className="ms-brand-dot">.</span></h2><span>{t("YOUR LIFE. YOUR SPACE. YOUR PROGRESS.")}</span></div></div>
    <button ref={toggle} type="button" className="mobile-menu-toggle" aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={onToggleMenu}><Icon name={menuOpen ? 'close' : 'menu'} />{t(menuOpen ? 'Close menu' : 'Open menu')}</button>
    <div ref={menu} id="workspace-navigation" className="sidebar-menu">
      <nav className="sidebar-navigation" aria-label={t("Workspace")}>{groups.map((group) => <div className="sidebar-group" key={group.title}>{group.title==='WORKSPACE'&&<p className="sidebar-section-title">{t(group.title)}</p>}{group.items.map(([id, label, icon, phase]) => <button type="button" key={id} data-page={id} className={`sidebar-link ${activePage === id ? 'active' : ''}`} disabled={Boolean(phase)} title={phase?t("Planned for Phase {value0}",{value0:phase}):undefined} aria-current={activePage === id ? 'page' : undefined} onClick={() => onNavigate(id)}><Icon name={icon} size={18} /><span>{t(label)}</span>{phase && <span className="ms-soon">{t("Soon")}</span>}</button>)}</div>)}</nav>
      <div className="sidebar-profile"><span className="profile-avatar">{name.slice(0, 1).toUpperCase()}</span><div className="profile-info"><strong>{name}</strong><span>{pendingCount ? t('{count} changes waiting',{count:pendingCount}) : t('Personal workspace')}</span></div><span className="ms-profile-status" title={t("Personal account")} /></div>
    </div>
  </aside>
}
