let current
export function closeMenu() {
  current?.remove()
  current = null
}
document.addEventListener(
  'pointerdown',
  (event) => {
    if (current && !current.contains(event.target)) closeMenu()
  },
  true,
)
window.addEventListener('blur', closeMenu)
window.addEventListener('resize', closeMenu)
document.addEventListener(
  'scroll',
  (event) => {
    if (!current?.contains(event.target)) closeMenu()
  },
  true,
)
export function menu(e, label, actions) {
  e.preventDefault()
  closeMenu()
  const popup = document.createElement('div')
  current = popup
  popup.id = 'contextMenu'
  popup.setAttribute('role', 'menu')
  popup.setAttribute('aria-label', label)
  const heading = document.createElement('strong')
  heading.textContent = label
  popup.append(heading)
  const buttons = []
  for (const action of actions) {
    if (!action) continue
    const [name, run, shortcut = ''] = action
    const button = document.createElement('button')
    button.setAttribute('role', 'menuitem')
    button.disabled = !run
    const hint = document.createElement('kbd')
    hint.textContent = shortcut
    button.append(name, hint)
    button.onclick = () => {
      closeMenu()
      run()
    }
    popup.append(button)
    if (run) buttons.push(button)
  }
  popup.oncontextmenu = (ev) => ev.preventDefault()
  popup.onkeydown = (ev) => {
    const i = buttons.indexOf(document.activeElement)
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      buttons[(i + (ev.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
    } else if (ev.key === 'Escape' || ev.key === 'Tab') closeMenu()
    else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.stopPropagation()
      return
    } else {
      closeMenu()
      return
    }
    ev.preventDefault()
    ev.stopPropagation()
  }
  document.body.append(popup)
  popup.style.left = Math.max(4, Math.min(innerWidth - popup.offsetWidth - 6, e.clientX)) + 'px'
  popup.style.top = Math.max(4, Math.min(innerHeight - popup.offsetHeight - 6, e.clientY)) + 'px'
  buttons[0]?.focus({ preventScroll: true })
}
