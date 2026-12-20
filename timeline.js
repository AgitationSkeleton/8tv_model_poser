import { applyEdits } from './key-edit.js'
import { rangeDrag } from './range.js'
import { menu } from './menu.js'
import { Quaternion } from 'three'
const $ = (id) => document.getElementById(id)
export const fresh = () => ({ frame: 0, frames: 72, fps: 24, interpolate: true, loop: true, keys: {} })
export const mix = (a, b, t) => a + (b - a) * t
export const vector = (a, b, t) => a.map((n, i) => mix(n, b[i], t))
export function blend(node, a, b, t) {
  node.position.fromArray(a)
  node.scale.fromArray(a, 7)
  node.quaternion.fromArray(a, 3)
  if (t && b) {
    node.position.lerp(node.position.clone().fromArray(b), t)
    node.scale.lerp(node.scale.clone().fromArray(b, 7), t)
    node.quaternion.slerp(new Quaternion().fromArray(b, 3), t)
  }
}

export function timeline({
  capture,
  lock,
  rest,
  flushCamera,
  apply,
  refresh,
  commit,
  ready,
  exportMovie,
  toast,
  extendSelection,
}) {
  let state = fresh(),
    playing = false,
    loading = false,
    wanted = null,
    copy = null,
    request = 0,
    start = 0
  $('timeline').innerHTML = `<summary>Timeline <span id="timecode"></span></summary>
    <div class="transport">
      <button id="prev" title="Previous frame (←)">◀</button>
      <button id="play" title="Play or pause (Space)">Play</button>
      <button id="next" title="Next frame (→)">▶</button>
      <label>Frame <input id="frame" type="number" min="0" value="0"></label>
      <label>Total <input title="Total frames" id="frames" type="number" min="1" max="36000"></label>
      <select id="fps" aria-label="Frames per second">${[12, 24, 25, 30, 60].map((n) => `<option value="${n}">${n} fps</option>`).join('')}</select>
      <label><input type="checkbox" id="loop">Loop</label>
      <select id="keyMode" aria-label="Keyframe editing" title="Edits update selected keys first. Auto key creates keys at the playhead. Previous key edits the last key at or before it. Manual requires K.">
        <option value="auto">Auto key</option><option value="previous">Previous key</option><option value="manual">Manual</option>
      </select>
    </div>
    <div class="track"><div id="diamonds"></div><input id="scrub" type="range" aria-label="Playhead" min="0" step="1"></div>
    <div class="transport">
      <button id="addKey" title="Capture all poses, objects and the shot camera (K)">◆ Key</button>
      <button id="deleteKey">Delete</button>
      <button id="copyKey">Copy</button><button id="pasteKey">Paste</button>
      <label title="Off holds each pose until the next key"><input id="interpolate" type="checkbox">Interpolate</label>
      <button class="primary" id="movie">Export animation</button>
    </div>`
  const times = () => Object.keys(state.keys).map(Number)
  const marked = new Set()
  let anchor = null
  const keySelection = () =>
    marked.size ? [...marked].sort((a, b) => a - b) : state.keys[state.frame] ? [state.frame] : []
  let baseline
  function sync() {
    baseline = structuredClone(capture())
  }
  function record() {
    if (playing || loading) return
    const before = baseline
    sync()
    if (!before || state.keyMode === 'manual' || (!$('timeline').open && !times().length)) return
    // Deleting a scene item already removes it throughout the take.
    for (const id in before.items) if (!baseline.items[id]) delete before.items[id]
    if (JSON.stringify(before) === JSON.stringify(baseline)) return
    const targets = [...marked].filter((f) => state.keys[f])
    if (!targets.length) {
      const f = state.keyMode === 'previous' ? times().findLast((n) => n <= state.frame) : state.frame
      targets.push(f ?? state.frame)
    }
    const insert = targets.some((f) => !state.keys[f])
    for (const f of targets) {
      if (!state.keys[f]) {
        if (!times().length && f > 0) state.keys[0] = structuredClone(before)
        state.keys[f] = structuredClone(baseline)
      } else applyEdits(state.keys[f], before, baseline, targets.length > 1 && f !== state.frame, rest)
    }
    if (insert) rebuild()
    else draw()
  }
  $('keyMode').onchange = () => {
    pause()
    state.keyMode = $('keyMode').value
    draw()
    commit()
  }

  function focusTrack() {
    $('scrub').focus({ preventScroll: true })
  }
  function chooseMark(e, f) {
    const toggle = e.ctrlKey || e.metaKey || extendSelection()
    if (e.shiftKey && anchor !== null) {
      if (!toggle) marked.clear()
      for (const time of times())
        if (time >= Math.min(anchor, f) && time <= Math.max(anchor, f)) marked.add(time)
    } else {
      if (!toggle) marked.clear()
      if (toggle && marked.has(f)) marked.delete(f)
      else marked.add(f)
      anchor = f
    }
    seek(marked.has(f) ? f : ([...marked].at(-1) ?? f), false, false, true)
  }
  function draw() {
    const f = state.frame
    $('scrub').value = $('frame').value = f
    $('timecode').textContent =
      `${(f / state.fps).toFixed(2)} s / ${(state.frames / state.fps).toFixed(2)} s · ${times().length} ${times().length === 1 ? 'key' : 'keys'}`
    const target = marked.size
      ? marked.size === 1
        ? 'key ' + [...marked][0]
        : marked.size + ' selected'
      : 'key ' + (state.keyMode === 'previous' ? (times().findLast((n) => n <= f) ?? f) : f)
    if (!playing && state.keyMode !== 'manual' && times().length)
      $('timecode').textContent += ' · Editing ' + target
    $('play').textContent = playing ? 'Pause' : 'Play'
    $('addKey').textContent = state.keys[f]
      ? state.keyMode === 'manual'
        ? '◆ Update'
        : '◆ Key'
      : '◇ Key'
    $('deleteKey').disabled = $('copyKey').disabled = !keySelection().length
    $('pasteKey').disabled = !copy
    $('movie').disabled = !times().length
    for (const el of $('diamonds').querySelectorAll('button')) {
      el.classList.toggle('current', +el.dataset.frame === f)
      el.classList.toggle('marked', marked.has(+el.dataset.frame))
    }
  }
  function rebuild() {
    $('keyMode').value = state.keyMode || 'auto'
    $('frames').value = state.frames
    $('frame').max = $('scrub').max = state.frames - 1
    $('fps').value = state.fps
    $('loop').checked = state.loop
    $('interpolate').checked = state.interpolate
    // Keep existing buttons alive when a field blurs during a key click.
    const buttons = new Map()
    for (const button of $('diamonds').querySelectorAll('button')) {
      const f = +button.dataset.frame
      if (!state.keys[f]) button.remove()
      else buttons.set(f, button)
    }
    let previous = null
    for (const f of times()) {
      const left = (100 * f) / Math.max(1, state.frames - 1) + '%'
      if (buttons.has(f)) {
        previous = buttons.get(f)
        previous.style.left = left
        continue
      }
      const mark = document.createElement('button')
      mark.textContent = '◆'
      mark.dataset.frame = f
      mark.title = 'Frame ' + f + ' · drag to move, Shift-drag to select'
      mark.style.left = left
      mark.onclick = (e) => chooseMark(e, f)
      mark.draggable = true
      let touch = null
      mark.addEventListener(
        'touchstart',
        (e) => {
          touch = !extendSelection() && e.touches.length === 1 ? e.touches[0] : null
        },
        { passive: true },
      )
      mark.addEventListener(
        'touchmove',
        (e) => {
          if (!touch || e.touches.length !== 1) return
          e.preventDefault()
          const x = e.touches[0].clientX
          mark.style.transform = 'translateX(calc(-50% + ' + (x - touch.clientX) + 'px))'
          $('frame').value = frameAt(x)
        },
        { passive: false },
      )
      mark.addEventListener('touchcancel', () => {
        touch = null
        mark.style.transform = ''
        draw()
      })
      mark.addEventListener(
        'touchend',
        (e) => {
          if (!touch) return
          e.preventDefault()
          mark.style.transform = ''
          const x = e.changedTouches[0].clientX
          if (Math.abs(x - touch.clientX) < 5) chooseMark(e, f)
          else moveKeys(String(f), frameAt(x))
          touch = null
          draw()
        },
        { passive: false },
      )
      mark.ondragstart = (e) => e.dataTransfer.setData('application/x-frame', String(f))
      if (previous) previous.after(mark)
      else $('diamonds').prepend(mark)
      previous = mark
    }
    draw()
  }
  const track = $('diamonds')
  track.title =
    'Drag across empty space to select keys. Shift-drag starts on a key. Ctrl adds to selection.'
  rangeDrag(
    track,
    false,
    (e) =>
      ready() &&
      !loading &&
      (!e.target.closest('button') || e.shiftKey || e.ctrlKey || e.metaKey || extendSelection()),
    (e, start) => {
      pause()
      focusTrack()
      const previous = [...marked]
      const add = e.ctrlKey || e.metaKey || e.shiftKey || extendSelection()
      const width = track.getBoundingClientRect().width
      const band = document.createElement('span')
      band.className = 'selection-band'
      track.append(band)
      return {
        preview(x) {
          const left = Math.max(0, Math.min(start, x)),
            right = Math.min(width, Math.max(start, x))
          band.style.left = left + 'px'
          band.style.width = right - left + 'px'
          marked.clear()
          if (add) for (const f of previous) marked.add(f)
          for (const f of times()) {
            const at = (width * f) / Math.max(1, state.frames - 1)
            if (at >= left - 1 && at <= right + 1) marked.add(f)
          }
          draw()
        },
        end(ok) {
          band.remove()
          if (ok) {
            anchor = [...marked].at(-1) ?? null
            if (marked.size && !marked.has(state.frame)) seek(anchor, false, false, true)
          } else {
            marked.clear()
            for (const f of previous) marked.add(f)
          }
          draw()
        },
      }
    },
  )
  track.ondragover = (e) => e.preventDefault()
  track.ondrop = (e) => {
    e.preventDefault()
    moveKeys(e.dataTransfer.getData('application/x-frame'), frameAt(e.clientX))
  }
  function frameAt(x) {
    const r = track.getBoundingClientRect()
    return clamp(((state.frames - 1) * (x - r.left)) / r.width)
  }
  function moveKeys(src, dst) {
    if (!ready() || !src || !state.keys[src] || loading) return
    const frames = marked.has(+src) ? keySelection() : [+src],
      offset = dst - Number(src)
    if (
      frames.some(
        (f) =>
          f + offset < 0 ||
          f + offset >= state.frames ||
          (state.keys[f + offset] && !frames.includes(f + offset)),
      )
    )
      return toast('Move keys to empty frames within the timeline.')
    const moved = frames.map((f) => [f + offset, state.keys[f]])
    for (const f of frames) delete state.keys[f]
    marked.clear()
    for (const [f, value] of moved) {
      state.keys[f] = value
      marked.add(f)
    }
    anchor = dst
    rebuild()
    focusTrack()
    seek(dst, false, true, true)
  }
  const clamp = (n) => Math.max(0, Math.min(state.frames - 1, Math.round(n) || 0))
  async function sample(f) {
    const list = times()
    if (!list.length) return
    const a = list.findLast((n) => n <= f) ?? list[0],
      b = list.find((n) => n > f) ?? a
    const t = state.interpolate && b > a ? Math.max(0, (f - a) / (b - a)) : 0
    await apply(state.keys[a], state.keys[b], t)
  }
  function pause() {
    if (!playing) return
    cancelAnimationFrame(request)
    playing = false
    if (!loading) {
      sync()
      refresh()
    }
    draw()
  }
  async function seek(n, playback = false, save = false, keepSelection = false) {
    if (!playback) flushCamera()
    if (!keepSelection) {
      marked.clear()
      anchor = null
    }
    if (!playback) pause()
    if (!ready()) return
    wanted = clamp(n)
    if (loading) return
    loading = true
    try {
      while (wanted !== null) {
        state.frame = wanted
        wanted = null
        await sample(state.frame)
        if (!playing) sync()
        draw()
      }
      if (!playing) refresh()
      if (save) commit()
    } catch (err) {
      pause()
      toast(err.message)
    } finally {
      loading = false
    }
  }
  function tick(now) {
    if (!playing) return
    let f = Math.floor((Math.max(0, now - start) * state.fps) / 1000)
    if (f >= state.frames && !state.loop) {
      playing = false
      seek(state.frames - 1)
      return
    }
    f %= state.frames
    if (f !== state.frame && !loading) seek(f, true)
    request = requestAnimationFrame(tick)
  }
  function play() {
    if (playing) return pause()
    if (!ready() || loading) return
    $('timeline').open = true
    if (!times().length) return toast('Edit the scene or press K to set a key first.')
    flushCamera()
    playing = true
    start = performance.now() - ((state.frame === state.frames - 1 ? 0 : state.frame) * 1000) / state.fps
    seek(state.frame === state.frames - 1 ? 0 : state.frame, true)
    request = requestAnimationFrame(tick)
  }
  async function insertClip(it, clip, applyClip) {
    pause()
    if (loading || !ready()) return
    flushCamera()
    const start = state.frame
    const steps = Math.max(1, Math.round(clip.duration * state.fps))
    if (start + steps >= 36000) return toast('Move the playhead earlier to fit the animation.')
    const uid = it.settings.uid
    const frames = []
    const original = structuredClone(capture())
    loading = true
    lock(true)
    try {
      for (let i = 0; i <= steps; i++) {
        const f = start + i
        if (i) await sample(f)
        applyClip(clip, (clip.duration * i) / steps)
        const scene = structuredClone(capture())
        const actor = scene.items[uid]
        actor.settings.cardboard = false
        actor.visible = true
        const key = structuredClone(state.keys[f] || scene)
        key.items[uid] = actor
        frames.push(key)
      }
      state.frames = Math.max(state.frames, start + steps + 1)
      frames.forEach((key, i) => (state.keys[start + i] = key))
      marked.clear()
      anchor = null
      $('timeline').open = true
      rebuild()
    } catch (error) {
      await apply(original, original, 0)
      toast(error.message)
      return
    } finally {
      loading = false
      lock(false)
    }
    await seek(start, false, true)
    toast('Inserted ' + clip.name + ' · ' + frames.length + ' editable keys')
  }

  function key(value) {
    pause()
    if (loading || !ready()) return
    $('timeline').open = true
    marked.clear()
    anchor = null
    state.keys[state.frame] = structuredClone(value || capture())
    sync()
    rebuild()
    commit()
  }
  $('play').onclick = play
  $('prev').onclick = () => seek(state.frame - 1)
  $('next').onclick = () => seek(state.frame + 1)
  $('scrub').oninput = (e) => seek(+e.target.value)
  $('frame').onchange = (e) => seek(+e.target.value)
  $('addKey').onclick = () => key()
  $('copyKey').onclick = () => {
    const list = keySelection()
    if (!list.length) return
    copy = list.map((f) => [f - list[0], structuredClone(state.keys[f])])
    draw()
  }
  $('pasteKey').onclick = () => {
    if (!copy || loading || !ready()) return
    const last = state.frame + copy.at(-1)[0]
    if (last >= 36000) return toast('Paste would exceed the timeline limit.')
    state.frames = Math.max(state.frames, last + 1)
    marked.clear()
    anchor = state.frame
    for (const [offset, value] of copy) {
      state.keys[state.frame + offset] = structuredClone(value)
      marked.add(state.frame + offset)
    }
    rebuild()
    focusTrack()
    seek(state.frame, false, true, true)
  }
  $('deleteKey').onclick = () => {
    pause()
    for (const f of keySelection()) delete state.keys[f]
    marked.clear()
    anchor = null
    rebuild()
    focusTrack()
    seek(state.frame, false, true)
  }
  function clipAction(k) {
    pause()
    if (loading || !ready()) return
    focusTrack()
    if (k === 'v') return $('pasteKey').click()
    if (!keySelection().length) return
    if (k === 'x' || k === 'c') $('copyKey').click()
    if (k === 'x' || k === 'delete') $('deleteKey').click()
  }
  $('timeline').addEventListener('keydown', (e) => {
    if (e.target.matches('select,input[type=number]')) return
    const k = e.key.toLowerCase()
    if ((e.ctrlKey || e.metaKey) && k === 'a') {
      e.preventDefault()
      e.stopPropagation()
      for (const f of times()) marked.add(f)
      draw()
      return
    }
    if (((e.ctrlKey || e.metaKey) && ['x', 'v', 'c'].includes(k)) || k === 'delete') {
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) clipAction(k)
    }
  })
  $('timeline').oncontextmenu = async (e) => {
    if (e.target.matches('input[type=number],select')) return
    e.preventDefault()
    const mark = e.target.closest('[data-frame]')
    const r = $('scrub').getBoundingClientRect()
    const f = mark
      ? Number(mark.dataset.frame)
      : e.target.closest('.track')
        ? clamp(((e.clientX - r.left) * (state.frames - 1)) / r.width)
        : state.frame
    if (!ready() || loading) return
    if (f !== state.frame) await seek(f, false, false, marked.has(f))
    focusTrack()
    const present = !!state.keys[f]
    menu(e, marked.size > 1 ? marked.size + ' keyframes' : 'Frame ' + f, [
      [present ? 'Update key' : 'Add key', () => key(), 'K'],
      ['Copy key', present && (() => clipAction('c')), 'Ctrl+C'],
      ['Cut key', present && (() => clipAction('x')), 'Ctrl+X'],
      ['Paste key', copy && (() => clipAction('v')), 'Ctrl+V'],
      ['Delete key', present && (() => clipAction('delete')), 'Del'],
    ])
  }
  $('frames').onchange = (e) => {
    pause()
    const min = Math.max(1, (times().at(-1) ?? 0) + 1)
    if (+e.target.value < min) toast('Move or delete the last key before shortening past it.')
    state.frames = Math.max(min, Math.min(36000, Math.round(+e.target.value)))
    state.frame = clamp(state.frame)
    rebuild()
    seek(state.frame, false, true)
  }
  $('fps').onchange = (e) => {
    pause()
    state.fps = +e.target.value
    draw()
    commit()
  }
  $('loop').onchange = (e) => {
    state.loop = e.target.checked
    commit()
  }
  $('interpolate').onchange = (e) => {
    state.interpolate = e.target.checked
    seek(state.frame, false, true)
  }
  $('movie').onclick = () => {
    pause()
    if (!loading && ready()) exportMovie(state, sample)
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target.closest('#timeline')) flushCamera()
      if (!e.target.closest('#play')) pause()
    },
    true,
  )
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  rebuild()
  return {
    key,
    insertClip,
    record,
    sync,
    play,
    pause,
    seek,
    step: (d) => seek(state.frame + d),
    get state() {
      return state
    },
    load(s) {
      pause()
      marked.clear()
      anchor = null
      baseline = undefined
      state = s || fresh()
      if (!s) copy = null
      rebuild()
      if (times().length) $('timeline').open = true
    },
  }
}
