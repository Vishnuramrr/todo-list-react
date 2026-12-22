export const widgetIds = ['today', 'progress', 'upcoming', 'activity', 'companion']
export const widgetLabels = { today: 'Today’s tasks', progress: 'Daily progress', upcoming: 'Upcoming deadlines', activity: 'Recent activity', companion:'My Companion' }
export function defaultDashboardLayout() {
  return { today: true, upcoming: true, progress: true, activity: true, companion:false, layoutVersion: 1, order: [...widgetIds], locked: Object.fromEntries(widgetIds.map(id => [id, false])) }
}
export function decodeDashboardLayout(object) {
  const value = defaultDashboardLayout()
  let valid = true
  for (const id of widgetIds) {
    if (Object.hasOwn(object, id)) {
      if (typeof object[id] === 'boolean') value[id] = object[id]
      else valid = false
    }
  }
  if (Object.hasOwn(object, 'layoutVersion') && object.layoutVersion !== 1) valid = false
  if (Object.hasOwn(object, 'order')) {
    const legacy=widgetIds.filter(id=>id!=='companion')
    if (Array.isArray(object.order) && new Set(object.order).size === object.order.length && (object.order.length===widgetIds.length&&object.order.every(id=>widgetIds.includes(id)) || object.order.length===legacy.length&&object.order.every(id=>legacy.includes(id)))) value.order = [...object.order,...widgetIds.filter(id=>!object.order.includes(id))]
    else valid = false
  }
  if (Object.hasOwn(object, 'locked')) {
    if (!object.locked || typeof object.locked !== 'object' || Array.isArray(object.locked) || Object.keys(object.locked).some(id => !widgetIds.includes(id) || typeof object.locked[id] !== 'boolean')) valid = false
    else value.locked = { ...value.locked, ...object.locked }
  }
  // A future layout format must not be interpreted as this format's positions.
  if (Object.hasOwn(object, 'layoutVersion') && object.layoutVersion !== 1) {
    value.order = [...widgetIds]; value.locked = defaultDashboardLayout().locked
  }
  return { value, valid }
}
export const sameLayout = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export function movableWidgets(layout) {
  return layout.order.filter(id => layout[id] && !layout.locked[id])
}
export function moveWidget(layout, id, target, placement = 'before') {
  const moving = movableWidgets(layout)
  if (id === target || !moving.includes(id) || !moving.includes(target) || !['before', 'after'].includes(placement)) return layout
  const next = moving.filter(key => key !== id)
  next.splice(next.indexOf(target) + (placement === 'after' ? 1 : 0), 0, id)
  let offset = 0
  return { ...layout, order: layout.order.map(key => moving.includes(key) ? next[offset++] : key) }
}
export function stepWidget(layout, id, direction) {
  const moving = movableWidgets(layout), index = moving.indexOf(id), target = moving[index + direction]
  return index >= 0 && target && [-1, 1].includes(direction) ? moveWidget(layout, id, target, direction < 0 ? 'before' : 'after') : layout
}
