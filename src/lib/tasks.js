import { cloudDetails, splitLocalTask, sameFields } from './taskPersistence.js'
export const priorities = ['High', 'Medium', 'Low']
export const statuses = ['pending', 'in_progress', 'completed']
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
export function validDate(value) {
  if (!value) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00`)
  return !Number.isNaN(date.getTime()) && localDate(date) === value
}
export function taskDetails(task) {
  const details = cloudDetails(task)
  return { ...details, status: task.completed ? 'completed' : details.status === 'in_progress' ? 'in_progress' : 'pending',
    tags: Array.isArray(details.tags) ? details.tags : [],
    subtasks: Array.isArray(details.subtasks) ? details.subtasks : [],
  }
}
export function validateTask(values) {
  if (!values.title?.trim()) throw new Error('Please enter a task name.')
  if (values.title.trim().length > 300) throw new Error('Task names must be 300 characters or fewer.')
  if (!priorities.includes(values.priority)) throw new Error('Choose a valid priority.')
  const details = taskDetails(values)
  const { meta } = splitLocalTask(values)
  if (!validDate(values.deadline) || !validDate(details.startDate)) throw new Error('Please enter a valid date.')
  if (values.deadline && details.startDate && values.deadline < details.startDate) throw new Error('Deadline must be on or after the start date.')
  if (!['none', 'daily', 'weekly', 'monthly'].includes(meta.recurrence)) throw new Error('Choose a valid repeat schedule.')
  return { ...values, title: values.title.trim(), deadline: values.deadline || null,
    completed: details.status === 'completed', localMeta: meta, details: { ...details,
      tags: [...new Set(details.tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 20),
      subtasks: details.subtasks.filter((item) => item.title.trim()).map((item) => ({ ...item, title: item.title.trim() })),
    } }
}
export function nextOccurrence(task, today = localDate()) {
  const details = taskDetails(task)
  const { meta } = splitLocalTask(task)
  if (meta.recurrence === 'none' || meta.nextOccurrenceCreated) return null
  const nextDate = (value) => {
    const date = new Date(`${value || today}T12:00:00`)
    if (meta.recurrence === 'monthly') {
      const day = date.getDate()
      date.setDate(1)
      date.setMonth(date.getMonth() + 1)
      const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
      date.setDate(Math.min(day, lastDay))
    } else date.setDate(date.getDate() + (meta.recurrence === 'weekly' ? 7 : 1))
    return localDate(date)
  }
  return { ...task, id: `local-${crypto.randomUUID()}`, completed: false, created_at: new Date().toISOString(),
    deadline: nextDate(task.deadline || details.startDate), localMeta: { ...meta, nextOccurrenceCreated: false, archived: false }, details: { ...details, status: 'pending',
      startDate: details.startDate ? nextDate(details.startDate) : '',
      completedAt: null,
      subtasks: details.subtasks.map((item) => ({ ...item, completed: false })),
    } }
}
export function filterTasks(tasks, options = {}) {
  const { search = '', status = 'All', priority = 'All', category = 'All', project = 'All', sort = 'newest' } = options
  const query = search.trim().toLowerCase()
  const today = localDate()
  const result = tasks.filter((task) => {
    const details = taskDetails(task)
    const matchesStatus = status === 'All' || (status === 'Pending' && !task.completed) ||
      (status === 'Completed' && task.completed) || (status === 'Today' && task.deadline === today) ||
      (status === 'Overdue' && !task.completed && task.deadline && task.deadline < today)
    return matchesStatus && (priority === 'All' || task.priority === priority) &&
      (category === 'All' || details.category === category) && (project === 'All' || details.project === project) &&
      [task.title, details.notes || '', details.project || '', details.category || '', ...details.tags].join(' ').toLowerCase().includes(query)
  })
  const rank = { High: 0, Medium: 1, Low: 2 }
  return result.sort((a, b) => {
    if (sort === 'priority') return rank[a.priority] - rank[b.priority] || (a.deadline || '9999').localeCompare(b.deadline || '9999')
    if (sort === 'deadline') return (a.deadline || '9999').localeCompare(b.deadline || '9999')
    if (sort === 'title') return a.title.localeCompare(b.title)
    return (b.created_at || '').localeCompare(a.created_at || '')
  })
}
export function sameCloudTask(a, b, includeDetails = false) {
  return sameFields(a, b, includeDetails)
}
