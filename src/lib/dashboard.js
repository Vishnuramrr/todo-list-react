export function getTaskOverview(tasks, now = new Date()) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const pending = tasks.filter((task) => !task.completed)
  const completed = tasks.length - pending.length
  const todayTasks = tasks.filter((task) => task.deadline === today)
  const todayCompleted = todayTasks.filter((task) => task.completed).length
  return {
    completed,
    pending: pending.length,
    overdue: pending.filter((task) => task.deadline && task.deadline < today).length,
    dueToday: pending.filter((task) => task.deadline === today),
    todayTasks,
    todayCompleted,
    dailyProgress: todayTasks.length ? Math.round(todayCompleted / todayTasks.length * 100) : 0,
    upcoming: pending.filter((task) => task.deadline && task.deadline > today)
      .sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 5),
    progress: tasks.length ? Math.round(completed / tasks.length * 100) : 0,
  }
}
