import { useLanguage } from '../ui/LanguageProvider'
import { useEffect,useRef,useState } from 'react'
import { useHabits } from '../../hooks/useHabits'
import { useCalendarEvents } from '../../hooks/useCalendarEvents'
import { localDate } from '../../lib/tasks'
import { calendarDays, calendarEntries, calendarShift, moveCalendar } from '../../lib/calendar'
import { filterScheduleItems } from '../../lib/scheduleFilters'
import Icon from '../ui/Icon'
import { Dialog } from '../ui/Dialog'
import CalendarGrid from './CalendarGrid'
import CalendarAgenda from './CalendarAgenda'
import EventEditor from './EventEditor'
import CalendarDailyPlan from './CalendarDailyPlan'
import CalendarDaySummary from './CalendarDaySummary'
import CalendarAvailability from './CalendarAvailability'
import './SmartCalendar.css'

export default function SmartCalendar({ userId, taskStore, planning, onOpenPlanner, renderPlanner, onEditTask, onCreateTask, onOpenHabits,viewSession,onViewChange,initialTarget }) {
  const {t,locale}=useLanguage()

  const habits=useHabits(userId),events=useCalendarEvents(userId)
  const today=habits.today
  const [anchor,setAnchor]=useState(()=>viewSession?.anchor||localDate()),[selected,setSelected]=useState(()=>viewSession?.selected||localDate()),[view,setView]=useState(()=>viewSession?.view||'month')
  const [mode,setMode]=useState(()=>initialTarget?.mode||viewSession?.mode||'schedule')
  const previousMode=useRef(mode)
  useEffect(()=>{
    const returning=previousMode.current==='plan'&&mode==='schedule'
    previousMode.current=mode
    if(returning){void events.reload().catch(()=>{});void habits.reloadHabits().catch(()=>{})}
  },[mode,events.reload,habits.reloadHabits])
  const [filtersOpen,setFiltersOpen]=useState(()=>Boolean(viewSession?.filtersOpen))
  const [planningOpen,setPlanningOpen]=useState(()=>Boolean(viewSession?.planningOpen))
  const openedTarget=useRef(null)
  useEffect(()=>{
    if(!initialTarget||openedTarget.current===initialTarget.token)return
    openedTarget.current=initialTarget.token
    if(initialTarget.mode)setMode(initialTarget.mode)
    if(initialTarget.date){setAnchor(initialTarget.date);setSelected(initialTarget.date);setView('day')}
  },[initialTarget])
  const [filters,setFilters]=useState(()=>viewSession?.filters||{task:true,habit:true,event:true}),[editor,setEditor]=useState(null),[confirm,setConfirm]=useState(null)
  const [query,setQuery]=useState(()=>viewSession?.query||''),[hideCompleted,setHideCompleted]=useState(()=>viewSession?.hideCompleted||false)
  const [availability,setAvailability]=useState(()=>viewSession?.availability||{start:'09:00',end:'17:00',respectAllDay:false})
  useEffect(()=>{onViewChange?.({mode,anchor,selected,view,filters,query,hideCompleted,availability,filtersOpen,planningOpen})},[mode,anchor,selected,view,filters,query,hideCompleted,availability,filtersOpen,planningOpen,onViewChange])
  const [working,setWorking]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
  const busy=working || events.saving,days=calendarDays(anchor,view)
  const entriesFor=date=>filterScheduleItems(calendarEntries(date,filters.task?taskStore.tasks:[],filters.habit?habits.habits:[],habits.completions,filters.event?events.events:[]),{query,hideCompleted})
  const matchingEvents=filterScheduleItems(events.events,{query})
  const filtered=Boolean(query.trim())||hideCompleted||Object.values(filters).some(value=>!value)
  const choose=date=>{setAnchor(date);setSelected(date)}
  const browse=date=>{choose(date);setView('day')}
  const canCreate=!busy&&!events.loading&&!events.error
  const createEvent=date=>{choose(date);setMode('schedule');if(canCreate)setEditor({event:null,date})}
  const navigate=delta=>{const date=moveCalendar(anchor,view,delta);choose(date)}
  async function run(action,text){setWorking(true);setError('');setMessage('');try{const result=await action();setMessage(text);return result}catch(failure){setError(failure.message);throw failure}finally{setWorking(false)}}
  const reschedule=(task,date)=>{void run(async()=>{const current=taskStore.tasks.find(row=>String(row.id)===String(task.id));if(!current)throw new Error('Task is no longer available.');if(!await taskStore.saveTask({...current,deadline:date},current.id))throw new Error('Task deadline was not saved. Review the task error above.');},'Task deadline saved. Task sync follows your current connection.').catch(()=>{})}
  const open=(entry,date)=>{if(entry.kind==='task')onEditTask(entry.task);else if(entry.kind==='event')setEditor({event:entry.event,date});else browse(date)}
  const upcoming=Array.from({length:7},(_,index)=>calendarShift(today,index)).flatMap(date=>entriesFor(date).filter(entry=>!entry.completed).map(entry=>({...entry,date})))
  const title=view==='month'?new Date(`${anchor}T12:00:00`).toLocaleDateString(locale,{month:'long',year:'numeric'}):view==='day'?new Date(`${anchor}T12:00:00`).toLocaleDateString(locale,{weekday:'long',month:'short',day:'numeric',year:'numeric'}):`${days[0]} – ${days[6]}`
  return <section className="ms-smart-calendar" aria-label={t("Smart Calendar")}>
    <header className="ms-page-heading"><div><span className="ms-eyebrow">{t("MAKE SPACE FOR YOUR DAY")}</span><h1>{t("Smart Calendar")}</h1><p>{t('Tasks and events for your day.')}</p></div><div className="ms-heading-actions"><button type="button" className="ms-button ms-primary" disabled={!canCreate} onClick={()=>createEvent(selected)}><Icon name="plus" size={16}/>{t('New event')}</button></div></header>
    <div className="ms-calendar-mode" role="group" aria-label={t('Calendar workspace')}><button type="button" className="ms-button" disabled={planning?.saving} aria-pressed={mode==='schedule'} onClick={()=>setMode('schedule')}><Icon name="calendar" size={16}/>{t('Schedule')}</button><button type="button" className="ms-button" disabled={planning?.saving} aria-pressed={mode==='plan'} onClick={()=>setMode('plan')}><Icon name="clock" size={16}/>{t('Plan My Day')}</button></div>
    {mode==='plan'?<>{renderPlanner?.(selected)}
      <details className="ms-calendar-planning-tools" open={planningOpen} onToggle={event=>setPlanningOpen(event.currentTarget.open)}><summary><Icon name="clock" size={15}/>{t('Planning tools')}</summary><div className="ms-calendar-planning-body"><label className="ms-field">{t("Planning tools date")}<input type="date" value={selected} required onChange={event=>{if(event.target.value)choose(event.target.value)}}/></label>
      <CalendarDaySummary date={selected} events={events.events} loading={events.loading} detailsOnly />
      <CalendarAvailability onChooseWindow={windowOptions=>onOpenPlanner(null,selected,windowOptions)} date={selected} events={events.events} options={availability} onChange={setAvailability} loading={events.loading} error={events.error}/>
      <CalendarDailyPlan calendarError={events.error} requestedPlanId={initialTarget?.id} requestToken={initialTarget?.token} date={selected} planning={planning} source={planning?.source&&!habits.loading&&!events.loading&&!taskStore.loading?{...planning.source,tasks:taskStore.tasks,habits:habits.habits,completions:habits.completions,events:events.events}:null} onOpenPlanner={onOpenPlanner} />
      </div></details>
    </>:<>
    {(error || events.error || habits.error) && <div className="ms-notice ms-notice-error" role="alert"><span>{t(error||events.error||habits.error)}</span><button className="ms-button" disabled={busy} onClick={()=>{void run(()=>Promise.all([events.reload(),habits.reloadHabits()]),'Schedule reloaded.').catch(()=>{})}}>{t("Reload calendar")}</button></div>}
    {message && <p role="status" className="ms-hint">{t(message)}</p>}
    {Object.keys(habits.habitIssues).length>0 && <p className="ms-notice">{t("Some saved habit records need review. They remain preserved.")}<button className="ms-button" onClick={onOpenHabits}>{t("Review Habits")}</button></p>}
    {(events.loading || habits.loading || taskStore.loading) && <p role="status">{t("Loading your schedule\u2026")}</p>}
    <div className="ms-smart-controls"><div className="ms-view-switch" role="group" aria-label={t("Calendar view")}>{['month','week','day'].map(value=><button key={value} type="button" aria-pressed={view===value} onClick={()=>{setView(value);setAnchor(selected)}}>{t(value[0].toUpperCase()+value.slice(1))}</button>)}</div><label className="ms-field">{t("Go to date")}<input type="date" value={selected} required onChange={e=>{if(e.target.value)choose(e.target.value)}} /></label></div>
    <details className="ms-calendar-filters" open={filtersOpen} onToggle={event=>setFiltersOpen(event.currentTarget.open)}><summary><Icon name="search" size={14}/>{t('Calendar filters')}{filtered&&<span className="ms-count">{t('Active')}</span>}</summary><div className="ms-calendar-filter-body"><div className="ms-inline-actions" role="group" aria-label={t("Calendar sources")}>{[['task','Tasks'],['habit','Habits'],['event','Events']].map(([kind,label])=><label className={`ms-calendar-source ${kind}`} key={kind}><input type="checkbox" checked={filters[kind]} onChange={()=>setFilters(old=>({...old,[kind]:!old[kind]}))} />{t(label)}</label>)}</div><div className="ms-calendar-search"><label className="ms-field">{t("Search schedule titles")}<input type="search" maxLength={200} value={query} onChange={event=>setQuery(event.target.value)} placeholder={t("Find tasks, habits or events\u2026")}/></label><label className="ms-calendar-source"><input type="checkbox" checked={hideCompleted} onChange={event=>setHideCompleted(event.target.checked)}/>{t("Hide completed tasks and habits")}</label><button className="ms-button" disabled={!filtered} onClick={()=>{setQuery('');setHideCompleted(false);setFilters({task:true,habit:true,event:true})}}>{t("Reset calendar filters")}</button></div></div></details>
    <section className="ms-smart-surface"><header className="ms-section-heading"><h2>{title}</h2><div className="ms-inline-actions"><button className="ms-icon-button" aria-label={t("Previous calendar {value0}",{value0:t(view)})} onClick={()=>navigate(-1)}><Icon name="chevron" style={{transform:'rotate(180deg)'}} /></button><button className="ms-button" onClick={()=>choose(today)}>{t("Today")}</button><button className="ms-icon-button" aria-label={t("Next calendar {value0}",{value0:t(view)})} onClick={()=>navigate(1)}><Icon name="chevron" /></button></div></header>
      <CalendarGrid days={days} view={view} anchor={anchor} selected={selected} today={today} entriesFor={entriesFor} busy={busy} canCreate={canCreate} onCreate={createEvent} onSelect={browse} onOpen={open} onDrop={(id,date)=>{const task=taskStore.tasks.find(row=>String(row.id)===id);if(task){choose(date);reschedule(task,date)}}} />
      <CalendarAgenda filtered={filtered} date={selected} entries={entriesFor(selected)} today={today} busy={busy} onOpen={open} onReschedule={reschedule} onCreateTask={onCreateTask} onCreateEvent={date=>setEditor({event:null,date})} onOpenHabits={onOpenHabits} />
      <CalendarDaySummary date={selected} events={events.events} loading={events.loading} compact />
      {(planning?.data?.plans||[]).some(row=>row.date===selected)&&<CalendarDailyPlan calendarError={events.error} requestedPlanId={initialTarget?.id} requestToken={initialTarget?.token} date={selected} planning={planning} source={planning?.source&&!habits.loading&&!events.loading&&!taskStore.loading?{...planning.source,tasks:taskStore.tasks,habits:habits.habits,completions:habits.completions,events:events.events}:null} onOpenPlanner={onOpenPlanner}/>}


    </section>
    <details className="ms-calendar-upcoming"><summary><span>{t("Next 7 days")}</span><span className="ms-hint">{today} – {calendarShift(today,6)}</span></summary>{!upcoming.length?<p className="ms-hint">{filtered?t("No matching unfinished items in this range."):t("No unfinished tasks, habits or events in this range.")}</p>:<ul>{upcoming.slice(0,12).map(entry=><li key={`${entry.date}:${entry.key}`}><span>{entry.date}</span><button className="ms-calendar-entry-title" onClick={()=>choose(entry.date)}>{entry.title}</button><span className={`ms-calendar-kind ${entry.kind}`}>{t(entry.kind)}</span></li>)}</ul>}{upcoming.length>12 && <p className="ms-hint">{t("Showing 12 of {value0} occurrences. Select a date to see its full schedule.",{value0:upcoming.length})}</p>}</details>
    </>}
    {editor && <EventEditor event={editor.event} date={editor.date} existingEvents={events.events} eventsLoading={events.loading} eventsError={events.error} onSave={(draft,revision)=>run(()=>events.save(draft,revision),'Event saved on this device.')} onDelete={event=>{setEditor(null);setConfirm(event)}} onClose={()=>setEditor(null)} />}
    {confirm && <Dialog title={t("Delete calendar event?")} onClose={()=>{if(!busy)setConfirm(null)}}><p className="ms-dialog-copy">{t("Remove \u201C{value0}\u201D from your calendar? The saved event is archived and a pre-change checkpoint is retained.",{value0:confirm.title})}</p>{error && <p role="alert" className="ms-dialog-copy">{t(error)}</p>}<footer className="ms-dialog-footer"><button className="ms-button" disabled={busy} onClick={()=>setConfirm(null)}>{t("Cancel")}</button><button className="ms-button ms-danger" disabled={busy} onClick={async()=>{try{await run(()=>events.remove(confirm),'Event removed. Its checkpoint is preserved.');setConfirm(null)}catch{ /* Keep the dialog open for review. */ }}}>{t("Delete event")}</button></footer></Dialog>}
  </section>
}
