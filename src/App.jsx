import RenderBoundary from './components/ui/RenderBoundary'
import ConnectionSetupNotice from './components/auth/ConnectionSetupNotice'
import { connectionUnavailable } from './lib/supabase'
import { useSettingsDraftGuard } from './hooks/useSettingsDraftGuard'
import LanguagePicker from './components/ui/LanguagePicker'
import { LanguageProvider } from './components/ui/LanguageProvider'
import { translate } from './lib/i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from './hooks/useAuth'
import { useGreetingThought } from './hooks/useGreetingThought'
import { usePlayfulMotion } from './hooks/usePlayfulMotion'
import { useTasks } from './hooks/useTasks'
import { usePreferences } from './hooks/usePreferences'
import { useSystemTheme } from './hooks/useSystemTheme'
import { usePersonal } from './hooks/usePersonal'
import { useProgress } from './hooks/useProgress'
import HabitReminderAlert from './components/habits/HabitReminderAlert'
import { useNotifications } from './hooks/useNotifications'
import { usePlanning } from './hooks/usePlanning'
import { useViewSession } from './hooks/useViewSession'
import { formatFocus } from './lib/personal'
import { themeStyle } from './lib/preferences'
import AuthScreen from './components/auth/AuthScreen'
import Sidebar from './components/sidebar/Sidebar'
import Dashboard from './components/dashboard/Dashboard'
import TaskManager from './components/tasks/TaskManager'
import HabitsPage from './components/habits/HabitsPage'
import SmartCalendar from './components/calendar/SmartCalendar'
import FocusRoom from './components/focus/FocusRoom'
import JournalPage from './components/journal/JournalPage'
import WorkspacePage from './components/workspace/WorkspacePage'
import DailyPlanner from './components/planning/DailyPlanner'
import TaskEditor from './components/tasks/TaskEditor'
import PreferencesHub from './components/settings/PreferencesHub'
import { Dialog, ConfirmDialog } from './components/ui/Dialog'
import SignOutDialog from './components/auth/SignOutDialog'
import PwaUpdateNotice from './components/ui/PwaUpdateNotice'
import Icon from './components/ui/Icon'
import './App.css'
import './styles/workspace.css'
import './styles/personalization.css'
import './styles/motion.css'
import './styles/color.css'
import './styles/refinement.css'
import './components/dashboard/WidgetPanels.css'
import './components/dashboard/DashboardLayout.css'

export default function App() {
  return connectionUnavailable ? <ConnectionSetupNotice/> : <WorkspaceApp/>
}

function WorkspaceApp() {
  usePlayfulMotion()
  const auth = useAuth()
  const settingsGuard = useSettingsDraftGuard(auth.user?.id)
  const [authLanguage,setAuthLanguage]=useState(()=>{try{const value=sessionStorage.getItem('myspace-auth-language');return ['en','hi'].includes(value)?value:'en'}catch{return 'en'}})
  useEffect(()=>{try{sessionStorage.setItem('myspace-auth-language',authLanguage)}catch{}},[authLanguage])
  const greetingThought=useGreetingThought(auth.user?.id)
  const plannerView=useViewSession(auth.user?.id),calendarView=useViewSession(auth.user?.id)
  const store = useTasks(auth.user?.id)
  const preferences = usePreferences(auth.user?.id)
  const personal = usePersonal(auth.user?.id)
  useProgress(auth.user?.id, JSON.stringify(store.tasks.map(task=>[task.id,task.completed,task.details?.completedAt,task.localMeta?.remoteId])), JSON.stringify(personal.sessions.map(session=>[session.id,session.outcome,session.recovered])))
  const notifications = useNotifications(auth.user?.id, JSON.stringify(store.tasks.map(task=>[task.id,task.completed,task.deadline,task.title])), JSON.stringify(personal.sessions.map(session=>[session.id,session.outcome,session.recovered])))
  const planning = usePlanning(auth.user?.id, JSON.stringify(store.tasks.map(task=>[task.id,task.completed,task.title,task.priority,task.deadline,task.details?.startDate])))
  const language=auth.user?(preferences.values.workspace.language||'en'):authLanguage
  useEffect(()=>{if(auth.user&&!preferences.loading&&!preferences.error)setAuthLanguage(language)},[auth.user,preferences.loading,preferences.error,language])
  const t=(text,values)=>translate(language,text,values)
  const systemDark = useSystemTheme()
  const [activePage, setActivePage] = useState('home')
  const [preferenceSection,setPreferenceSection]=useState('general')
  const [plannerTarget,setPlannerTarget]=useState(null)
  const [calendarTarget,setCalendarTarget]=useState(null)
  useEffect(()=>{
    if(activePage!=='calendar')setPlannerTarget(null)
    if(activePage!=='calendar')setCalendarTarget(null)
  },[activePage])
  useEffect(()=>{
    // Read the current session at the event, including drafts in the Calendar tab.
    const protect=event=>{const session=plannerView.read();if(session?.draft&&JSON.stringify(session.draft)!==session.savedSignature){event.preventDefault();event.returnValue=''}}
    window.addEventListener('beforeunload',protect)
    return()=>window.removeEventListener('beforeunload',protect)
  },[auth.user?.id])
  const [menuOpen, setMenuOpen] = useState(false)
  const [authDarkMode, setAuthDarkMode] = useState(() => { try { return localStorage.getItem('react-todo-theme') === 'dark' } catch { return false } })
  const [themePreview, setThemePreview] = useState(null)
  const [preferenceError, setPreferenceError] = useState('')
  const activePreview = themePreview?.owner === auth.user?.id ? themePreview : null
  const previewTheme = useCallback((next) => setThemePreview(next ? { ...next, owner: auth.user?.id } : null), [auth.user?.id])
  const theme = activePreview?.theme || preferences.values.theme
  const darkMode = theme.mode === 'system' ? systemDark : theme.mode === 'dark'
  const background = activePreview?.image?.id === theme.backgroundId ? activePreview.image.dataUrl : preferences.assets.find((asset) => asset.id === theme.backgroundId)?.dataUrl
  const displayUser = preferences.values.workspace.displayName ? { ...auth.user, user_metadata: { ...auth.user?.user_metadata, full_name: preferences.values.workspace.displayName } } : auth.user
  const [search, setSearch] = useState('')
  const [focusSearch, setFocusSearch] = useState(0)
  const [editor, setEditor] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [logoutOpen,setLogoutOpen]=useState(false)
  const owner = useRef(auth.user?.id)
  useEffect(() => { try { localStorage.setItem('react-todo-theme', authDarkMode ? 'dark' : 'light') } catch { /* auth appearance remains usable */ } }, [authDarkMode])
  useEffect(() => {
    if (owner.current !== auth.user?.id) {
      setActivePage('home');setPreferenceSection('general'); setPlannerTarget(null); setCalendarTarget(null); setMenuOpen(false); setEditor(null); setConfirm(null); setSearch('');  setThemePreview(null); setPreferenceError('');setLogoutOpen(false)
      owner.current = auth.user?.id
    }
  }, [auth.user?.id])
  useEffect(() => {
    if (focusSearch) document.querySelector('[data-task-search]')?.focus()
  }, [focusSearch, activePage])
  const openSearch = useCallback(() => settingsGuard.request(() => { setActivePage('tasks'); setMenuOpen(false); setFocusSearch((count) => count + 1) }), [settingsGuard.request])
  useEffect(() => {
    const handler = (event) => {
      if (auth.user && !editor && !document.querySelector('dialog[open]') && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); openSearch()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [auth.user, editor, openSearch])
  if (!auth.user || auth.authLoading || auth.authMode === 'reset') return <LanguageProvider language={authLanguage}><PwaUpdateNotice/><AuthScreen languageControl={<LanguagePicker value={authLanguage} onChange={setAuthLanguage} disabled={auth.authSubmitting}/>} auth={auth} darkMode={authDarkMode} setDarkMode={setAuthDarkMode} /></LanguageProvider>
  const name = displayUser.user_metadata?.full_name || displayUser.email?.split('@')[0] || 'Friend'
  const toggleTask = store.toggleTask
  const setStatus = store.setStatus
  const saveTask = store.saveTask
  const taskStore = { ...store, toggleTask, setStatus }
  const navigate = (page) => {
    if(page==='notifications')page='preferences'
    if(page==='achievements'||page==='analytics')page='home'
    const samePreferences=activePage==='preferences'&&((page==='preferences'&&preferenceSection==='general')||(page==='companion'&&preferenceSection==='general')||(page==='themes'&&preferenceSection==='general'))
    if(samePreferences||(page===activePage&&!['calendar','preferences'].includes(page))){setMenuOpen(false);return} settingsGuard.request(() => {
    if(page==='companion'){setPreferenceSection('general');page='preferences'}
    else if(page==='themes'){setPreferenceSection('general');page='preferences'}
    else if(page==='preferences')setPreferenceSection('general')
    // Legacy planner destinations resolve to the embedded planner without replacing drafts.
    if(page==='planner'){setPlannerTarget(null);setCalendarTarget({owner:auth.user.id,mode:'plan',token:crypto.randomUUID()});page='calendar'}
    else if(page==='calendar'){setPlannerTarget(null);setCalendarTarget({owner:auth.user.id,mode:'schedule',token:crypto.randomUUID()})}
    else setPlannerTarget(null)
    setActivePage(page);setMenuOpen(false)
  }) }
  const openPlanner=(id,date,windowOptions)=>settingsGuard.request(()=>{
    const token=crypto.randomUUID()
    setPlannerTarget({owner:auth.user.id,id,date,windowOptions,token})
    setCalendarTarget({owner:auth.user.id,mode:'plan',date,token});setActivePage('calendar');setMenuOpen(false)
  })
  const openPlanCalendar=plan=>{
    setPlannerTarget(null);setCalendarTarget({owner:auth.user.id,mode:'schedule',id:plan.id,date:plan.date,token:crypto.randomUUID()});setActivePage('calendar')
  }

  const requestLogout=()=>settingsGuard.request(()=>{const session=plannerView.read();if(session?.draft&&JSON.stringify(session.draft)!==session.savedSignature){auth.setAuthError('');setLogoutOpen(true)}else{void auth.handleLogout().catch(failure=>auth.setAuthError(failure.message))}})
  const create = (date) => setEditor({ task: null, date })
  const edit = (task) => setEditor({ task })
  const requestDelete = (task) => setConfirm({ title: 'Delete task?', message: t('“{title}” will be removed from your tasks and synchronized when online.',{title:task.title}), action: () => store.deleteTask(task.id) })
  const clear = () => setConfirm({ title: 'Clear completed tasks?', message: t('All completed tasks will be deleted. This action will synchronize across your devices.'), action: store.clearCompleted })
  return <LanguageProvider language={language}><main className={`app ms-app ${darkMode ? 'dark' : ''}`} style={{ ...themeStyle(theme, darkMode), '--workspace-background': background ? `url("${background}")` : 'none' }} data-page={activePage} data-sidebar={theme.sidebar} data-cards={theme.cards}>
    <a className="ms-skip-link" href="#main-content">{t("Skip to content")}</a>
    <PwaUpdateNotice/>
    <div className="workspace-layout">
      <Sidebar user={displayUser} activePage={activePage} onNavigate={navigate} menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((open) => !open)} pendingCount={store.pendingSyncCount} />
      <div className="workspace-content" id="main-content" tabIndex={-1}>
        <header className="ms-topbar"><div className="ms-topbar-leading"><button type="button" className="ms-topbar-search" aria-label={t("Open task search")} onClick={openSearch}><Icon name="search" size={18}/><span>{t("Search tasks, tags, projects…")}</span><kbd>Ctrl K</kbd></button><div className="ms-breadcrumb">{t("My workspace")}<Icon name="chevron" size={13} /><strong>{t({home: 'Overview', tasks: 'My Tasks', calendar: 'Smart Calendar', habits: 'Habits', focus: 'Focus Room', journal: 'Daily Journal', projects: 'Personal Workspace', planner: 'Smart Daily Planner', companion: 'My Companion', themes: 'Theme Studio', preferences: 'Preferences'}[activePage])}</strong></div></div><div className="ms-topbar-actions"><LanguagePicker value={language} disabled={preferences.loading||preferences.saving||Boolean(preferences.error)} onChange={async next=>{setPreferenceError('');try{await preferences.update({workspace:{...preferences.values.workspace,language:next}},preferences.revision)}catch(failure){setPreferenceError(failure.message)}}}/>
          <span data-state={store.loading||store.syncing?'working':!store.online||store.syncError||store.pendingSyncCount?'attention':'synced'} className={`ms-sync-status ${!store.online ? 'offline' : store.syncError ? 'attention' : ''}`} role="status"><span />{store.loading?t('Loading tasks…'):store.syncing?t('Tasks syncing…'):!store.online?t('Tasks offline')+(store.pendingSyncCount?' · '+t('{count} changes waiting',{count:store.pendingSyncCount}):''):store.pendingSyncCount?t('{count} task changes waiting',{count:store.pendingSyncCount}):store.syncError?t('Task sync needs attention'):t('Tasks synced')}</span>
          <button type="button" className="ms-icon-button theme-button" aria-label={darkMode?t("Light Mode"):t("Dark Mode")} title={(activePage==='preferences')?t("Use Appearance controls while previewing"):darkMode?t("Light Mode"):t("Dark Mode")} disabled={preferences.loading || preferences.saving || Boolean(preferences.error) || (activePage === 'preferences')} onClick={async () => { setPreferenceError(''); try { await preferences.update({ theme: { ...preferences.values.theme, mode: darkMode ? 'light' : 'dark' } }) } catch (failure) { setPreferenceError(failure.message) } }}><Icon name={darkMode ? 'sun' : 'moon'} /></button>
          <button type="button" className="ms-topbar-avatar" aria-label={t("Account preferences")} title={t("Account preferences")} onClick={()=>navigate("preferences")}>{name.slice(0,1).toUpperCase()}</button><button type="button" className="ms-icon-button" aria-label={t("Logout")} title={t("Logout")} onClick={requestLogout}><Icon name="logout" /></button>
        </div></header>
        {(store.error || auth.authError) && <div className="ms-notice ms-notice-error" role="alert">{store.error || auth.authError}</div>}
        {(preferences.error || preferenceError) && <div className="ms-notice ms-notice-error" role="alert"><span>{t("Personal settings: {value0}. Task sync and recovery remain separate.",{value0:t(preferences.error||preferenceError)})}</span><button type="button" className="ms-button" onClick={() => { setPreferenceError(''); void preferences.reload().catch((failure) => setPreferenceError(failure.message)) }}>{t("Reload preferences")}</button></div>}
        {store.syncError && <div className="sync-error ms-notice" role="alert"><Icon name="alert" /><span>{t(store.syncError)}</span>{store.conflict ? <div className="ms-inline-actions"><button type="button" className="ms-button" onClick={() => store.resolveConflict(false)}>{t("Use cloud version")}</button><button type="button" className="ms-button" onClick={() => store.resolveConflict(true)}>{t("Keep my version")}</button></div> : <button type="button" className="ms-button" onClick={store.sync} disabled={store.syncing || !store.online}>{t("Retry sync")}</button>}</div>}
        {store.conflict && <details className="ms-conflict-versions"><summary>{t("Compare saved versions")}</summary><p>{t("The versions are preserved before your choice. A pending deletion is shown as null.")}</p><strong>{t("Local version")}</strong><pre>{JSON.stringify(store.conflict.operation.task, null, 2)}</pre><strong>{t("Cloud version")}</strong><pre>{JSON.stringify(store.conflict.cloudTask, null, 2)}</pre></details>}
        {store.detailsEnabled === false && <div className="ms-storage-note"><Icon name="folder" size={14} /><span>{t("Extra task details are saved on this device. Cloud sync for details becomes available after the database upgrade.")}</span></div>}
        {activePage!=='focus' && ['running','paused'].includes(personal.focus?.status) && <div className="ms-focus-banner"><Icon name="clock" /><span>{personal.focus.status==='paused'?t("Session paused"):t("Session running")} · {formatFocus(personal.remaining)}</span><button className="ms-button" onClick={()=>navigate('focus')}>{t("Return to Focus Room")}</button></div>}
        <RenderBoundary key={`${auth.user.id}:${activePage}`} scope="page" language={language}>{activePage === 'home' ? <Dashboard key={auth.user.id} companion={preferences.values.companion} companionLoading={preferences.loading} companionError={preferences.error} onCustomizeCompanion={()=>navigate('companion')} onDraftState={settingsGuard.update} thought={greetingThought} user={displayUser} tasks={store.tasks} activity={store.activity} loading={store.loading} onViewTasks={() => navigate('tasks')} onCreate={create} onEdit={edit} onToggle={toggleTask} /> :
          activePage === 'habits' ? <HabitsPage key={auth.user.id} userId={auth.user.id} /> :
          activePage === 'calendar' ? <SmartCalendar key={auth.user.id} initialTarget={calendarTarget?.owner===auth.user.id?calendarTarget:null} viewSession={calendarView.snapshot} onViewChange={calendarView.remember} userId={auth.user.id} taskStore={taskStore} planning={planning} onOpenPlanner={openPlanner} renderPlanner={date=><DailyPlanner embedded key={auth.user.id} onCalendar={openPlanCalendar} selectedDate={date} onPlanSelectedDate={()=>openPlanner(null,date)} onTargetHandled={token=>setPlannerTarget(current=>current?.token===token?null:current)} viewSession={plannerView.read()} onViewChange={plannerView.remember} initialRequestToken={plannerTarget?.owner===auth.user.id?plannerTarget.token:null} initialPlanId={plannerTarget?.owner===auth.user.id?plannerTarget.id:null} initialDate={plannerTarget?.owner===auth.user.id?plannerTarget.date:!plannerView.read()?.options?date:null} initialWindow={plannerTarget?.owner===auth.user.id?plannerTarget.windowOptions:null} store={planning} onEditTask={edit} onOpenHabits={()=>navigate('habits')} />} onEditTask={edit} onCreateTask={create} onOpenHabits={()=>navigate('habits')} /> :
          activePage === 'focus' ? <FocusRoom userId={auth.user.id} tasks={store.tasks} onDraftState={settingsGuard.update} key={auth.user.id} store={personal} /> :
          activePage === 'journal' ? <JournalPage key={auth.user.id} store={personal} /> :
          activePage === 'projects' ? <WorkspacePage key={auth.user.id} userId={auth.user.id} tasks={store.tasks} onEditTask={edit} onManageTasks={()=>navigate('tasks')} /> :
          ['companion','themes','preferences'].includes(activePage) ? preferences.loading ? <p role="status">{t("Loading your personal settings\u2026")}</p> : preferences.error ? <p>{t("Your settings are preserved. Use Reload preferences above to try again.")}</p> :
            <PreferencesHub onPreview={previewTheme} onDraftState={settingsGuard.update} key={auth.user.id} preferences={preferences} user={auth.user} name={name} section={preferenceSection} onSection={section=>{if(section!==preferenceSection)settingsGuard.request(()=>setPreferenceSection(section))}} onHome={()=>navigate('home')}/> :
          <TaskManager key={activePage} store={taskStore} userId={auth.user.id} onCreate={create} onEdit={edit} onDelete={requestDelete} onClear={clear} search={search} setSearch={setSearch} initialView={activePage === 'calendar' ? 'calendar' : undefined} />}</RenderBoundary>
      </div>
    </div>
    {settingsGuard.pending && <Dialog title={t(activePage==='home'?'Leave dashboard layout?':'Leave settings?')} onClose={settingsGuard.cancel}>
      <p className="ms-dialog-copy" role="status">{t(activePage==='home'
        ? settingsGuard.busy?'Layout is still being saved. Wait before leaving.':settingsGuard.dirty?'You have unsaved dashboard changes. Keep editing or discard these changes before continuing.':'Your layout is saved. You can continue safely.'
        : settingsGuard.busy?'Settings are still being saved or prepared. Wait before leaving.':settingsGuard.dirty?'You have unsaved settings. Keep editing or discard these changes before continuing.':'Your settings are saved. You can continue safely.')}</p>
      <footer className="ms-dialog-footer"><button className="ms-button" onClick={settingsGuard.cancel}>{t(activePage==='home'?'Keep editing layout':'Keep editing settings')}</button><button className="ms-button ms-danger" disabled={settingsGuard.busy} onClick={settingsGuard.confirm}>{t(settingsGuard.dirty?(activePage==='home'?'Discard layout changes':'Discard settings changes'):'Continue')}</button></footer>
    </Dialog>}
    {!editor&&!logoutOpen&&<HabitReminderAlert key={auth.user.id} store={notifications} onOpen={route=>navigate(route)}/>}
    {logoutOpen&&<SignOutDialog key={auth.user.id} onClose={()=>setLogoutOpen(false)} onReview={()=>{setLogoutOpen(false);navigate('planner')}} onSignOut={auth.handleLogout} authError={auth.authError}/>}
    {editor && <TaskEditor task={editor.task} initialDate={editor.date} onClose={() => setEditor(null)} onSave={saveTask} cloudDetails={store.detailsEnabled} saveError={store.error} />}
    {confirm && <ConfirmDialog title={confirm.title} message={confirm.message} onClose={() => setConfirm(null)} onConfirm={confirm.action} />}
  </main></LanguageProvider>
}
