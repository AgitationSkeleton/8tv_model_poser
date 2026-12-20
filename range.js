// Keep clicks and native device/key dragging intact until a range drag begins.
export function rangeDrag(panel, vertical, enabled, begin) {
  let pending = false
  panel.addEventListener(
    'dragstart',
    (e) => {
      if (pending) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
  panel.addEventListener('pointerdown', (down) => {
    if (pending || !down.isPrimary || down.button !== 0 || !enabled(down)) return
    const rect = panel.getBoundingClientRect()
    if (vertical && down.clientX >= rect.left + panel.clientWidth) return
    const position = (e) => (vertical ? e.clientY - rect.top + panel.scrollTop : e.clientX - rect.left)
    const start = position(down)
    let action,
      tick,
      last = down
    pending = true
    const events = new AbortController()
    const listen = (type, fn) =>
      window.addEventListener(type, fn, { capture: true, signal: events.signal })
    function scroll() {
      const edge = last.clientY < rect.top + 14 ? -1 : last.clientY > rect.bottom - 14 ? 1 : 0
      if (edge) {
        panel.scrollTop += edge * 6
        action.preview(position(last))
      }
      tick = requestAnimationFrame(scroll)
    }
    listen('pointermove', (e) => {
      if (e.pointerId !== down.pointerId) return
      last = e
      if (!action) {
        if (Math.abs(position(e) - start) < 5) return
        action = begin(down, start)
        panel.setPointerCapture(e.pointerId)
        panel.classList.add('sweeping')
        if (vertical) tick = requestAnimationFrame(scroll)
      }
      action.preview(position(e))
    })
    function finish(e) {
      if (e.pointerId !== undefined && e.pointerId !== down.pointerId) return
      events.abort()
      pending = false
      if (!action) return
      cancelAnimationFrame(tick)
      panel.classList.remove('sweeping')
      if (panel.hasPointerCapture(down.pointerId)) panel.releasePointerCapture(down.pointerId)
      if (e.type === 'pointerup') action.preview(position(e))
      action.end(e.type === 'pointerup')
    }
    listen('pointerup', finish)
    listen('pointercancel', finish)
    listen('blur', (e) => {
      if (e.target === window) finish(e)
    })
  })
}
