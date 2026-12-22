import { cloneElement, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../ui/LanguageProvider'
import { movableWidgets, moveWidget, stepWidget, widgetLabels } from '../../lib/dashboardLayout'

export default function DashboardWidgets({ editor, widgets }) {
  const { t } = useLanguage(), { layout, editing, busy } = editor
  const grid = useRef(null), gesture = useRef(null)
  const handlers = useRef(null)
  const [drag, setDrag] = useState(null), [announcement, setAnnouncement] = useState('')
  const clearDrag = () => { gesture.current = null; setDrag(null) }
  useEffect(() => {
    if (!editing || busy) clearDrag()
  }, [editing, busy])
  useEffect(() => {
    window.addEventListener('blur', clearDrag)
    const point = event => handlers.current.point(event), finish = event => handlers.current.finish(event)
    window.addEventListener('pointermove', point, { passive: true })
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', clearDrag)
    return () => {
      window.removeEventListener('blur', clearDrag)
      window.removeEventListener('pointermove', point)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', clearDrag)
      gesture.current = null
    }
  }, [])
  function locate(current) {
    const element = document.elementFromPoint(current.x, current.y)?.closest('[data-dashboard-widget]')
    const target = element?.dataset.dashboardWidget
    if (!target || !grid.current?.contains(element) || target === current.id || layout.locked[target] || !layout[target]) { current.target = null; setDrag({ id: current.id }); return }
    const box = element.getBoundingClientRect()
    current.target = target; current.placement = current.y < box.top + box.height / 2 ? 'before' : 'after'
    setDrag({ id: current.id, target, placement: current.placement })
  }
  // Functional edge scrolling only while a drag is active; ordinary card touch
  // gestures remain native scrolling. No document-wide touch interception.
  useEffect(() => {
    if (!drag) return
    let frame
    const scroll = () => {
      const current = gesture.current
      if (!current?.active) return
      const amount = current.y < 65 ? -12 : current.y > innerHeight - 65 ? 12 : 0
      if (amount) { window.scrollBy(0, amount); locate(current) }
      frame = requestAnimationFrame(scroll)
    }
    frame = requestAnimationFrame(scroll)
    return () => cancelAnimationFrame(frame)
  }, [Boolean(drag), layout])
  const announce = (next, id) => setAnnouncement(t('Moved {widget} to position {position}.', { widget: t(widgetLabels[id]), position: next.order.filter(key => next[key]).indexOf(id) + 1 }))
  const move = (id, direction) => { const next = stepWidget(layout, id, direction); if (next !== layout) { editor.change(next); announce(next, id) } }
  const moving = movableWidgets(layout)
  function start(event, id) {
    if (busy || layout.locked[id] || event.button !== 0 || event.isPrimary === false) return
    event.preventDefault(); event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = { id, handle: event.currentTarget, pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, active: false, layout }
  }
  function point(event) {
    const current = gesture.current
    if (!current || current.pointer !== event.pointerId) return
    current.x = event.clientX; current.y = event.clientY
    if (!current.active && Math.hypot(current.x - current.startX, current.y - current.startY) < 6) return
    current.active = true; locate(current)
  }
  function finish(event) {
    const current = gesture.current
    if (!current || current.pointer !== event.pointerId) return
    if (current.active && current.target && current.layout === layout && !busy && editing) {
      const next = moveWidget(layout, current.id, current.target, current.placement)
      editor.change(next); announce(next, current.id)
    }
    clearDrag()
    if (current.handle.hasPointerCapture(event.pointerId)) current.handle.releasePointerCapture(event.pointerId)
  }
  handlers.current = { point, finish }
  return <>
    <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>
    <div ref={grid} className="ms-dashboard-grid ms-customizable-grid" data-editing={editing} onKeyDownCapture={event => { if (event.key === 'Escape' && gesture.current) { event.preventDefault(); event.stopPropagation(); clearDrag(); setAnnouncement(t('Widget move cancelled.')) } }}>
      {layout.order.filter(id => layout[id]).map(id => {
        const label = t(widgetLabels[id]), locked = layout.locked[id], index = moving.indexOf(id)
        const controls = editing && <div className="ms-widget-edit-controls" key="editing">
          <button className="ms-widget-drag-handle ms-button" type="button" disabled={busy || locked} aria-label={t('Move {widget}', { widget: label })} title={t(locked ? 'Unlock this widget before moving it.' : 'Drag to move. Use arrow keys to move earlier or later.')} onPointerDown={event => start(event, id)} onKeyDown={event => {
            if (['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(event.key)) { event.preventDefault(); move(id, ['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 1) }
          }}><span aria-hidden="true">⠿</span>{t('Move')}</button>
          <button className="ms-button" type="button" disabled={busy} aria-pressed={locked} aria-label={t('{action} {widget}', { action: t(locked ? 'Unlock' : 'Lock'), widget: label })} title={t(locked ? 'Locked: this widget stays in its slot.' : 'Unlocked: this widget can be moved.')} onClick={() => editor.change({ ...layout, locked: { ...layout.locked, [id]: !locked } })}><span aria-hidden="true">{locked ? '🔒' : '🔓'}</span>{t(locked ? 'Locked' : 'Unlocked')}</button>
          <div className="ms-widget-move-buttons"><button className="ms-button" type="button" disabled={busy || locked || index <= 0} aria-label={t('Move {widget} earlier', { widget: label })} onClick={() => move(id, -1)}>↑</button><button className="ms-button" type="button" disabled={busy || locked || index === moving.length - 1} aria-label={t('Move {widget} later', { widget: label })} onClick={() => move(id, 1)}>↓</button></div>
        </div>
        const placeholder = editing && drag?.target === id && <div key="drop" className="ms-widget-drop-placeholder" data-placement={drag.placement} aria-hidden="true">{t('Place widget here')}</div>
        const widget = widgets[id]
        return cloneElement(widget, { key: id, 'data-dashboard-widget': id, 'data-locked': locked, 'data-moving': drag?.id === id, className: `${widget.props.className} ms-arrangeable-widget` }, placeholder, controls, widget.props.children)
      })}
    </div>
  </>
}
