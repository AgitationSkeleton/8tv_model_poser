// Pre-rendered sheets share one request per rig. The native select remains
// the authoritative value, including type-ahead and closed-menu arrow keys.
const sheets = await fetch('./library/previews/index.json').then((r) => (r.ok ? r.json() : {}))
export function tile(rig, key) {
  const keys = sheets[rig],
    i = keys?.indexOf(key) ?? -1
  if (i < 0) return null
  const rows = Math.ceil(keys.length / 10)
  const thumb = document.createElement('span')
  thumb.className = 'model-tile'
  thumb.ariaHidden = 'true'
  thumb.style.backgroundImage = `url("./library/previews/${rig}.webp")`
  thumb.style.backgroundSize = `1000% ${100 * rows}%`
  thumb.style.backgroundPosition = `${((i % 10) / 9) * 100}% ${(Math.floor(i / 10) / Math.max(1, rows - 1)) * 100}%`
  return thumb
}
export function visualPicker(box, it, category, title) {
  const rig = it.rig || it.settings.key
  const preview = (value) => {
    if (category === 'model' && it.info.security)
      return tile(value === 'combat' ? 'camdroid_combat' : 'camdroid', 'look|' + it.settings.look)
    if (category === 'look' && it.info.security) return tile(rig, 'look|' + value)
    const source =
      category === 'look'
        ? value === it.settings.look
          ? rig
          : it.info.looks[value]?.rig || it.settings.key
        : rig
    return tile(source, category === 'pose' ? value || 'quick|Rest' : category + '|' + value)
  }
  const current = preview(box.value)
  if (!current) return
  box.setAttribute('aria-label', title)
  box.classList.add('visual-select')
  current.classList.add('current-tile')
  box.before(current)
  function open(touch = false) {
    if (document.querySelector('.visual-menu')) return
    const popup = document.createElement('dialog')
    popup.className = 'visual-menu'
    popup.setAttribute('aria-label', title)
    popup.innerHTML = `<h2><span></span><button aria-label="Close">×</button></h2>
      <input type="search" aria-label="Filter previews" placeholder="Filter…">
      <div class="choices"></div>`
    popup.querySelector('h2 span').textContent = title
    const search = popup.querySelector('input'),
      grid = popup.querySelector('.choices')
    const all = Array.from(box.options).filter((o) => o.value)
    const cols = 3
    let buttons = []
    function close() {
      popup.close()
      popup.remove()
      box.focus({ preventScroll: true })
    }
    function choose(option) {
      close()
      box.value = option.value
      box.dispatchEvent(new Event('change', { bubbles: true }))
    }
    function paint() {
      grid.replaceChildren()
      buttons = []
      const query = search.value.trim().toLowerCase()
      let group = ''
      for (const option of all) {
        const section = option.parentElement.label || ''
        if (!(section + ' ' + option.textContent).toLowerCase().includes(query)) continue
        if (section !== group) {
          group = section
          const heading = document.createElement('strong')
          heading.textContent = section
          grid.append(heading)
        }
        const b = document.createElement('button')
        b.dataset.value = option.value
        b.className = 'preview-option'
        b.setAttribute('aria-pressed', String(option.selected))
        const t = preview(option.value)
        if (t) b.append(t)
        b.append(option.textContent)
        b.onclick = () => choose(option)
        buttons.push(b)
        grid.append(b)
      }
      if (!buttons.length) grid.textContent = 'No matches'
      grid.scrollTop = 0
    }
    popup.querySelector('button').onclick = close
    search.oninput = paint
    search.hidden = all.length < 9
    popup.oncancel = (e) => {
      e.preventDefault()
      close()
    }
    popup.onpointerdown = (e) => {
      const r = popup.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        e.preventDefault()
        close()
      }
    }
    popup.onkeydown = (e) => {
      e.stopPropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      if (!buttons.length) return
      const index = buttons.indexOf(e.target)
      if (e.target === search && e.key === 'Enter') {
        e.preventDefault()
        buttons[0].click()
        return
      }
      const offset = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]
      if (!offset || (index < 0 && e.key !== 'ArrowDown')) return
      e.preventDefault()
      buttons[Math.max(0, Math.min(buttons.length - 1, index < 0 ? 0 : index + offset))].focus()
    }
    paint()
    document.body.append(popup)
    if (touch) popup.querySelector('button').autofocus = true
    popup.showModal()
    const active = buttons.find((b) => b.dataset.value === box.value)
    if (touch) popup.querySelector('button').focus({ preventScroll: true })
    else if (!search.hidden) search.focus()
    else (active || buttons[0])?.focus()
    active?.scrollIntoView({ block: 'nearest' })
  }
  // Wait for touch release so the tap cannot also select a tile underneath it.
  let touchStart = null
  box.addEventListener(
    'touchstart',
    (e) => {
      touchStart = e.touches.length === 1 ? e.touches[0] : null
    },
    { passive: true },
  )
  box.addEventListener(
    'touchend',
    (e) => {
      if (!touchStart) return
      const p = e.changedTouches[0]
      e.preventDefault()
      if (Math.hypot(p.clientX - touchStart.clientX, p.clientY - touchStart.clientY) < 10) open(true)
      touchStart = null
    },
    { passive: false },
  )
  box.onpointerdown = (e) => {
    if (e.pointerType === 'touch') return
    if (e.button !== 0) return
    e.preventDefault()
    open()
  }
  box.addEventListener('keydown', (e) => {
    if (
      e.key === ' ' ||
      e.key === 'F4' ||
      (e.key === 'ArrowDown' && e.altKey) ||
      (e.key === 'Enter' && !box.value)
    ) {
      e.preventDefault()
      open()
    }
  })
}
