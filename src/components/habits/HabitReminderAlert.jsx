import { useState } from 'react'
import { useLanguage } from '../ui/LanguageProvider'
import Icon from '../ui/Icon'

export default function HabitReminderAlert({store,onOpen}) {
  const {t}=useLanguage()
  const [error,setError]=useState('')
  const row=store.data?.eligible?.find(item=>item.habitReminder||item.eventReminder)
  if(!row)return null
  return <aside className="ms-habit-reminder-alert" role="status">
    <Icon name="bell"/>
    <div><strong>{t(row.eventReminder?'Event reminder':'Habit reminder')}</strong><p>{row.title}</p>{store.data?.deliveries?.some(item=>item.id===row.id&&item.status==='failed')&&<p>{t('Device notification unavailable. This reminder is still available here.')}</p>}{error&&<p role="alert">{t(error)}</p>}
      <button className="ms-text-button" onClick={()=>onOpen(row.route)}>{t(row.eventReminder?'Open calendar':'Open habits')}</button>
    </div>
    <button className="ms-icon-button" disabled={store.saving} aria-label={t('Dismiss reminder')} onClick={()=>{setError('');void store.mark(row,'dismissed').catch(failure=>setError(failure.message))}}><Icon name="close"/></button>
  </aside>
}
