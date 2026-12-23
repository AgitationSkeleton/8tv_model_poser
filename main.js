import { bindMerchant, merchantDetails } from './merchant.js'
import { createFilters } from './filters.js'
import {
  flyLabels,
  setupCast,
  dress,
  bindClips,
  applyClip,
  syncCard,
  migrate,
  credit,
} from './special-cast.js'
import { jointOverlay } from './joint-overlay.js'
import { rangeDrag } from './range.js'
import { deviceMarker, updateMarker, placeDevice, viewFrom, beam, updateBeam } from './rig.js'
import { named, drafts, writeSession, deleteSession } from './sessions.js'
import { menu } from './menu.js'
import { visualPicker, tile } from './previews.js'
import { presets, applyPreset } from './poses.js'
import { timeline, blend, mix, vector } from './timeline.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import {
  createElement,
  Cat,
  FilePlus2,
  FolderOpen,
  Save,
  Download,
  CircleHelp,
  Library,
  Layers,
  Search,
  Camera,
  Video,
  Undo2,
  Redo2,
  Grid3x3,
  Scan,
  Eye,
  EyeOff,
  Maximize,
  RotateCcw,
  SlidersHorizontal,
  UserRound,
  Map,
  Box,
  Lightbulb,
  MousePointer2,
  Move,
  Rotate3d,
  Scaling,
  Bone,
  Copy,
  Trash2,
  Sun,
  Flashlight,
  CloudSun,
  X,
} from 'lucide'
import {
  billboard,
  model,
  disposeTree,
  appearance,
  boneName,
  angles,
  rotate,
  pose,
  headwear,
  canWear,
  prepareRig,
  fit,
} from './models.js'
import { imageDialog } from './output.js'
const icons = {
  Cat,
  FilePlus2,
  FolderOpen,
  Save,
  Download,
  CircleHelp,
  Library,
  Layers,
  Search,
  Camera,
  Video,
  Undo2,
  Redo2,
  Grid3x3,
  Scan,
  Eye,
  EyeOff,
  Maximize,
  RotateCcw,
  SlidersHorizontal,
  UserRound,
  Map,
  Box,
  Lightbulb,
  MousePointer2,
  Move,
  Rotate3d,
  Scaling,
  Bone,
  Copy,
  Trash2,
  Sun,
  Flashlight,
  CloudSun,
  X,
}
const $ = (s) => document.getElementById(s)
const icon = (k) => createElement(icons[k]).outerHTML
document.querySelectorAll('[data-i]').forEach((i) => i.replaceWith(createElement(icons[i.dataset.i])))
const html = (id, text) => ($(id).innerHTML = text)
const click = (id, fn) => ($(id).onclick = fn)
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const title = (k) =>
  flyLabels[k] ||
  {
    camdroid: 'Camdroid',
    morshu: 'Morshu',
    morshu_shop: "Morshu's Shop",

    maxwell_bowl: 'Maxwell - Food bowl',
    maxwell_food_bag: 'Maxwell - Food bag',
    maxwell_kibble: 'Maxwell - Kibble',
    cialanky: 'Torston',
    nimpini: 'The Great Nimpini',
    cap_santa_trim: 'Santa cap trim + pom-pom',
    jasongrant: 'Jason Grant',
    anon_red: 'Anon',
    rob: 'R.O.B.',
    fcr: 'F.C.R.',
    gb: 'G.B.',
    greyleno: 'Grey Leno',
    gccx_work_jacket: 'GCCX jacket',
  }[k] ||
  k.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const options = (arr, sel) =>
  arr
    .map((x) => `<option value="${esc(x)}" ${x === sel ? 'selected' : ''}>${esc(title(x))}</option>`)
    .join('')
const img = (path) => (path ? `<img draggable="false" src="./library/${path}" alt="">` : '')
const deg = T.MathUtils.radToDeg,
  rad = T.MathUtils.degToRad,
  V = T.Vector3
const view = $('view'),
  modal = $('modal')
let timer
function toast(msg, ms = 2600) {
  clearTimeout(timer)
  $('toast').textContent = msg
  if (ms) timer = setTimeout(() => ($('toast').textContent = ''), ms)
}
function dialog(label, content) {
  modal.innerHTML = `<h2>${label}<button id="close" aria-label="Close">${icon('X')}</button></h2><article>${content}</article>`
  click('close', () => modal.close())
  if (!modal.open) modal.showModal()
}
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason)
  toast(e.reason.message || 'Operation failed', 6000)
})
const catalog = await fetch('./library/catalog.json').then((r) => {
  if (!r.ok) throw Error('Studio assets unavailable. Please reload.')
  return r.json()
})
await setupCast(catalog)
catalog.cameras = { camera: { symbol: 'Camera' } }
catalog.lights = {
  volumetric: { symbol: 'Flashlight' },
  point: { symbol: 'Lightbulb' },
  spot: { symbol: 'Flashlight' },
  sun: { symbol: 'Sun' },
  fill: { symbol: 'CloudSun' },
}
// Keep old file IDs readable in v1 browser saves. Alternate rigs share one cast entry.
const variants = {
  merc_blu: ['jasongrant', 'blue'],
  fcr: ['rob', 'fcr'],
  anon_green: ['anon_red', 'green'],
}
// The default outfit is the red uniform. Accept old explicit red saves.
delete catalog.actors.jasongrant.looks.red
const variantInfo = {}
for (const [legacy, [base, look]] of Object.entries(variants)) {
  const parent = catalog.actors[base]
  if (!parent.looks[look]) {
    variantInfo[legacy] = catalog.actors[legacy]
    parent.looks[look] = { rig: legacy }
  }
  delete catalog.actors[legacy]
}
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(39, 1, 0.015, 500)
const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
const canvas = renderer.domElement
view.append(canvas)
const orbit = new OrbitControls(camera, canvas)
orbit.maxDistance = 180
orbit.minDistance = 0.06
const transform = new TransformControls(camera, canvas)
transform.setSize(0.74)
const helper = transform.getHelper(),
  guides = new T.Group()
scene.add(guides)
guides.add(helper)
const grid = new T.GridHelper(40, 80, 0x53769e, 0x8b99be)
grid.position.y = 0.01
grid.visible = false
guides.add(grid)
const sky = new T.HemisphereLight(0xffffff, 0xffeded, 1.8)
const key = new T.DirectionalLight(0xfff4ec, 1.65)
key.position.set(3, 6, 5)
scene.add(sky, key)

let bg = '#bcc9ee',
  map,
  mapKey,
  items = [],
  active = null,
  joint = null,
  mode = 'select',
  tab = 'Look',
  category = 'actors',
  space = 'local',
  clean = false
let history = [],
  index = -1,
  busy = false,
  dirty = true
const pins = new T.Group()
guides.add(pins)
const layoutPins = jointOverlay(guides)
const marks = new T.Group()
guides.add(marks)
const ray = new T.Raycaster()
const redraw = () => (dirty = true)
const filters = createFilters(renderer, scene, camera, guides, sky, key, redraw, commit)
orbit.addEventListener('change', () => {
  remember()
  redraw()
})
let orbitBefore = null,
  orbitTimer
orbit.addEventListener('start', () => {
  if (!transform.dragging) orbitBefore = JSON.stringify(cameraState())
})
orbit.addEventListener('end', () => {
  if (orbitBefore && orbitBefore !== JSON.stringify(cameraState()) && !transform.dragging) {
    clearTimeout(orbitTimer)
    orbitTimer = setTimeout(() => {
      if (!busy && !looking && !transform.dragging && !pinDrag) commit()
    }, 180)
  }
  orbitBefore = null
})
transform.addEventListener('change', redraw)
transform.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !e.value
  if (!e.value) {
    commit()
    inspect()
  }
})
transform.addEventListener('objectChange', () => {
  if (transform.object === pivot) moveGroup()
  syncAxes()
  redraw()
})
function resize() {
  const w = Math.max(1, view.clientWidth),
    h = Math.max(1, view.clientHeight)
  renderer.setPixelRatio(Math.min(mobile() ? 1.5 : 2, devicePixelRatio))
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  $('size').textContent = w + ' × ' + h
  redraw()
}
new ResizeObserver(resize).observe(view)
// Run for exports as well as both editor cameras.
scene.onBeforeRender = (_, __, viewCamera) => {
  for (const card of map?.cards || []) {
    const eye = viewCamera.getWorldPosition(new V())
    eye.y = card.getWorldPosition(new V()).y
    card.lookAt(eye)
    card.updateMatrixWorld(true)
  }
  for (const it of items) {
    // Keep the cone upright relative to Nimpini while the crown follows his head.
    const hat = it.wizardHat
    if (hat && !it.card?.visible) {
      hat.quaternion.identity()
      for (let n = hat.parent; n && n !== it.root; n = n.parent) hat.quaternion.premultiply(n.quaternion)
      hat.quaternion.invert().normalize()
      hat.updateMatrixWorld(true)
    }
    if (!it.card?.visible) continue
    const m = viewCamera.matrixWorld.elements
    it.card.rotation.y = Math.atan2(m[8], m[10])
    it.card.updateMatrixWorld(true)
  }
}
function render() {
  scene.updateMatrixWorld(true)
  for (const outline of outlines.children) {
    const node = outline.userData.target
    outline.visible = node.visible
    if (node.visible) {
      outline.box.setFromObject(node, true)
      if (outline.box.isEmpty()) outline.box.setFromCenterAndSize(node.position, new V(0.2, 0.2, 0.2))
    }
  }
  layoutPins(pins.children, camera, canvas, mobile())
  for (const m of marks.children) {
    updateMarker(m, piloted(), camera.aspect)
    if (m.position.distanceTo(camera.position) < 0.2) m.visible = false
  }

  scene.background = new T.Color(bg)
  filters.draw()
}
const movement = new Set()
let exportingMovie = false
let lastTime = 0,
  fast = false,
  slow = false,
  peek = false,
  looking = null
function stopTravel() {
  if (movement.size) {
    movement.clear()
    commit()
  }
  fast = false
}
function travel(dt) {
  if (!movement.size) return
  if (modal.open || busy || transform.dragging || pinDrag || document.hidden) {
    stopTravel()
    return
  }
  const direction = new V(
    Number(movement.has('d')) - Number(movement.has('a')),
    0,
    Number(movement.has('s')) - Number(movement.has('w')),
  )
  direction.applyQuaternion(camera.quaternion)
  direction.y += Number(movement.has('z')) - Number(movement.has('x'))
  direction.normalize()
  const speed = T.MathUtils.clamp(orbit.target.distanceTo(camera.position) * 0.65, 0.25, 10)
  direction.multiplyScalar(dt * speed * (fast ? 3 : slow ? 0.2 : 1))
  camera.position.add(direction)
  orbit.target.add(direction)
  orbit.update()
  redraw()
}
renderer.setAnimationLoop((time) => {
  travel(Math.min((time - lastTime) / 1000, 0.05))
  lastTime = time
  if (dirty && !exportingMovie) {
    dirty = false
    render()
  }
})
function aim(pos, at, fov) {
  camera.position.fromArray(pos)
  orbit.target.fromArray(at)
  camera.fov = fov
  camera.updateProjectionMatrix()
  orbit.update()
  remember()
  $('fov').value = fov
  $('degrees').textContent = Math.round(fov) + '°'
  redraw()
}
function resetCam() {
  if (mapKey === 'newsroom_desk' || !map) aim([0, 1.22, 5.45], [0, 0.88, 2.2], 36)
  else if (mapKey === 'morshu_shop') aim([0, 1.55, 1.94], [0, 1.3, 0], 45)
  else if (map.cameras.length) useCam(0)
  else aim([3, 2.2, 5], [0, 1, 0], 48)
}
function useCam(i) {
  const c = map.cameras[i],
    p = c.getWorldPosition(new V()),
    look = c.getWorldDirection(new V()).multiplyScalar(4).add(p)
  aim(p.toArray(), look.toArray(), c.fov || 45)
}
function focus() {
  if (active && active === piloted()) switchView('work', false)
  if (!active) return
  const box = groupBounds()
  const target = joint
    ? joint.getWorldPosition(new V())
    : box.isEmpty()
      ? active.root.position.clone()
      : box.getCenter(new V())
  const dist = joint ? 0.92 : Math.max(0.35, box.getSize(new V()).length() * 1.45)
  const pos = camera.position.clone().sub(orbit.target).setLength(dist).add(target)
  aim(pos.toArray(), target.toArray(), 39)
}
$('views').onchange = (e) => {
  if (+e.target.value < 0) resetCam()
  else useCam(+e.target.value)
  commit()
}
let seasons = {}
function seasonControls() {
  const controls = $('seasons')
  controls.replaceChildren()
  const groups = new globalThis.Map()
  map?.traverse((n) => {
    if (!n.name.startsWith('SEASON_')) return
    const raw = n.userData.season_tag || n.name.split('_')[1]
    const tag = raw === 'xmas' ? 'christmas' : raw
    if (!groups.has(tag)) groups.set(tag, [])
    groups.get(tag).push(n)
  })
  for (const [tag, nodes] of groups) {
    const label = document.createElement('label')
    const check = document.createElement('input')
    check.type = 'checkbox'
    check.checked = seasons[mapKey]?.includes(tag) || false
    const apply = () => {
      for (const node of nodes) node.visible = check.checked
    }
    apply()
    check.onchange = () => {
      const tags = new Set(seasons[mapKey])
      if (check.checked) tags.add(tag)
      else tags.delete(tag)
      seasons[mapKey] = [...tags]
      apply()
      commit()
    }
    label.append(check, ' ' + title(tag) + ' decorations')
    controls.append(label)
  }
}
async function setMap(id, reset = true) {
  const next = id ? await model(catalog.maps[id].file) : null
  if (next) {
    next.cards = []
    for (const spec of catalog.maps[id].cards || []) {
      const marker = next.getObjectByName(spec.marker)
      if (!marker) throw Error('Missing map marker ' + spec.marker)
      const card = await billboard(spec)
      card.name = spec.marker + '_cutout'
      marker.add(card)
      next.cards.push(card)
    }
  }
  for (const card of map?.cards || []) card.geometry.dispose()
  if (map) disposeTree(map)
  map = next
  mapKey = id
  seasonControls()
  if (map) {
    map.cameras = []
    map.traverse((n) => {
      if (n.isPerspectiveCamera) map.cameras.push(n)
    })
    scene.add(map)
    map.updateMatrixWorld(true)
  }
  html(
    'views',
    '<option value="-1">' +
      (mapKey ? title(mapKey) : 'Empty studio') +
      '</option>' +
      (map?.cameras
        .map((c, i) => `<option value="${i}">${title(c.name.replace(/^CAM_/, ''))}</option>`)
        .join('') || ''),
  )
  if (reset) {
    work = false
    workView = null
    shotId = lightId = ''
    cameraLabel()
    resetCam()
  }
  redraw()
}

async function make(group, id, settings = {}) {
  if (group === 'actors' && variants[id]) {
    const [base, look] = variants[id]
    settings = { ...settings, key: base, look, label: title(base) }
    id = base
  }
  if (id === 'jasongrant' && ['red', 'merc_blu'].includes(settings.look))
    settings = { ...settings, look: settings.look === 'red' ? 'original' : 'blue' }
  const family = catalog[group][id]
  const rig = id === 'camdroid' && settings.combat ? 'camdroid_combat' : family.looks?.[settings.look]?.rig
  const alt = variantInfo[rig]
  const clover = rig === 'vivian_clover' ? family.clover : null
  const info = rig === 'camdroid_combat'
    ? { ...family, ...family.combat, armed: true }
    : clover
    ? { ...family, ...clover, thumb: clover.portraits.neutral || family.thumb }
    : alt
      ? { ...alt, looks: { ...family.looks, [settings.look]: alt.looks.original } }
      : family,
    root = new T.Group()
  const s = {
    uid: T.MathUtils.generateUUID(),
    group,
    key: id,
    label: deviceName(group, id),
    look: 'original',
    face: Object.keys(info.presets || {})[0] || '',
    cells: {},
    shirt: '',
    hair: '',
    hat: '',
    fit: [0, 0, 0, 1, 0],
    color: '#fff0d5',
    power: group === 'lights' && ['point', 'spot', 'volumetric'].includes(id) ? 14 : 1.2,
    ...(group === 'lights' || group === 'cameras' ? { fov: 45, focusDistance: 4, density: 0.65 } : {}),
    range: 12,
    cone: 32,
    ...(id === 'kybo_rin' ? { saberOn: true } : {}),
    ...(id === 'nimpini' ? { cardboard: !info.file } : {}),
    ...structuredClone(settings),
  }
  // Older sessions may contain Vivian's discontinued hair tint.
  if (s.key === 'vivian') s.hair = ''
  if (s.key === 'cialanky') s.label = title(s.key)
  const item = {
    root,
    settings: s,
    rig,
    info,
    bones: [],
    rest: new globalThis.Map(),
    initial: new globalThis.Map(),
  }
  if (group === 'lights' || group === 'cameras') {
    item.isCamera = group === 'cameras'
    if (!item.isCamera) {
      const light =
        id === 'point'
          ? new T.PointLight()
          : id === 'sun'
            ? new T.DirectionalLight()
            : id === 'spot' || id === 'volumetric'
              ? new T.SpotLight()
              : new T.HemisphereLight()
      item.light = light
      root.add(light)
      if (light.target) {
        root.add(light.target)
        light.target.position.set(0, 0, -1)
      }
      if (id === 'volumetric') {
        item.beam = beam()
        root.add(item.beam)
      }
      lightSettings(item)
    }
    item.marker = deviceMarker(item)
    marks.add(item.marker)
  } else if (info.sprite && !info.file) {
    item.object = item.card = await billboard({ ...info, height_m: 1.55 })
    root.add(item.object)
  } else {
    if (!info.file) throw Error('Missing model for ' + title(id))
    const obj = await model(info.file)
    item.object = obj
    root.add(obj)
    if (group === 'actors') {
      obj.scale.multiplyScalar(info.height_m / info.source_height_m)
      obj.traverse((n) => {
        if (n.isBone || info.rigid?.includes(n.name)) {
          item.bones.push(n)
          item.rest.set(n, n.quaternion.clone())
          item.initial.set(n, { p: n.position.clone(), s: n.scale.clone() })
        }
      })
      if (id === 'nimpini') {
        dress(item)
        item.card = await billboard({ ...info, height_m: 1.55 })
        root.add(item.card)
        syncCard(item)
      }
      if (id === 'maxwell') {
        const bounds = new T.Box3().setFromObject(obj, true)
        const scale = 0.1824 / bounds.getSize(new V()).y
        obj.scale.multiplyScalar(scale)
        obj.position.y -= bounds.min.y * scale
      }
      if (info.security) {
        bindClips(item)
        item.lastClip = info.armed ? 'Stand' : 'Idle'
        if (!info.armed) applyClip(item.clips.find(c => c.name === 'Idle'), 0)
      }
      prepareRig(item)
      if (id === 'morshu') bindMerchant(item)
      await appearance(item)
      mouth(item)
      if (s.hat || id === 'morshu') await headwear(item, catalog.props)
    } else {
      const b = new T.Box3().setFromObject(obj, true)
      if (!b.isEmpty()) obj.position.y -= b.min.y
    }
  }
  items.push(item)
  scene.add(root)
  return item
}
function lightSettings(item) {
  const { settings: s, light: l } = item
  l.color.set(s.color)
  l.intensity = s.power
  l.distance = s.range
  l.angle = rad(s.cone)
  l.penumbra = 0.4
  if (l.isSpotLight) s.fov = s.cone * 2
  if (item.beam) updateBeam(item)
  redraw()
}
function dropItem(it) {
  if (it.marker) {
    it.marker.removeFromParent()
    it.marker.traverse((n) => {
      n.geometry.dispose()
      n.material.dispose()
    })
    it.beam?.geometry.dispose()
    if (shotId === it.settings.uid) {
      shotId = ''
      if (!work) readView()
    }
    if (lightId === it.settings.uid) {
      lightId = ''
      work = false
      readView()
    }
  }
  it.token = it.hatToken = null
  it.card?.geometry.dispose()
  it.wizardHat?.traverse((n) => n.geometry?.dispose())
  disposeTree(it.root)
  items.splice(items.indexOf(it), 1)
}
function pack(n) {
  return [...n.position.toArray(), ...n.quaternion.toArray(), ...n.scale.toArray()]
}
function unpack(n, a) {
  n.position.fromArray(a)
  n.quaternion.fromArray(a, 3)
  n.scale.fromArray(a, 7)
}
function serialize(it) {
  const bones = {}
  for (const b of it.bones) {
    const d = it.initial.get(b)
    if (!it.rest.get(b).equals(b.quaternion) || !b.position.equals(d.p) || !b.scale.equals(d.s))
      bones[b.name] = pack(b)
  }
  return { settings: it.settings, transform: pack(it.root), visible: it.root.visible, bones }
}
async function spawn(spec) {
  const s = spec.settings,
    it = await make(s.group, s.key, s)
  unpack(it.root, spec.transform)
  it.root.visible = spec.visible
  for (const b of it.bones) if (spec.bones[b.name]) unpack(b, spec.bones[b.name])
  return it
}
let work = false,
  workView = null,
  defaultView = null,
  shotId = '',
  lightId = '',
  reading = false
function cameraState() {
  return [camera.position.toArray(), orbit.target.toArray(), camera.fov]
}
const byId = (id) => (id ? items.find((it) => it.settings.uid === id) : null)
const piloted = () => byId(work ? lightId : shotId)
function deviceName(group, id) {
  const base = title(id)
  if (group !== 'lights' && group !== 'cameras') return base
  const used = new Set(items.map((it) => it.settings.label))
  if (group === 'lights' && !used.has(base)) return base
  let i = 1
  while (used.has(base + ' ' + i)) i++
  return base + ' ' + i
}
function remember() {
  if (reading) return
  const it = piloted()
  if (it) {
    it.root.position.copy(camera.position)
    it.root.quaternion.copy(camera.quaternion)
    it.settings.focusDistance = camera.position.distanceTo(orbit.target)
    it.settings.fov = camera.fov
    if (it.light?.isSpotLight && it.settings.cone !== camera.fov / 2) {
      it.settings.cone = camera.fov / 2
      lightSettings(it)
    }
    if (active === it && !multi()) {
      syncAxes()
      const field = $('deviceFov')
      if (field && document.activeElement !== field)
        field.value = it.light?.isSpotLight ? it.settings.cone : camera.fov
    }
  } else if (work) workView = cameraState()
  else defaultView = cameraState()
}
function readView() {
  const it = piloted()
  const view = it ? viewFrom(it) : work ? workView : defaultView
  if (!view) return
  reading = true
  try {
    aim(...view)
    if (it) {
      camera.quaternion.copy(it.root.quaternion)
      camera.updateMatrixWorld()
    }
  } finally {
    reading = false
  }
}
function cameraLabel() {
  const box = $('perspective')
  const devices = items.filter((i) => i.isCamera || i.light)
  const signature = JSON.stringify(devices.map((i) => [i.settings.uid, i.settings.label]))
  if (box.dataset.signature !== signature) {
    box.dataset.signature = signature
    box.replaceChildren(new Option('Default camera', 'default'))
    for (const it of devices.filter((i) => i.isCamera))
      box.add(new Option(it.settings.label, it.settings.uid))
    box.add(new Option('New camera…', 'new'))
    box.add(new Option('Work camera', 'work'))
    const lights = document.createElement('optgroup')
    lights.label = 'Pilot light'
    for (const it of devices.filter((i) => i.light))
      lights.append(new Option(it.settings.label, it.settings.uid))
    if (lights.children.length) box.append(lights)
  }
  box.value = work ? lightId || 'work' : shotId || 'default'
  $('work').textContent = work ? 'Return to shot' : 'Work camera'
  $('work').classList.toggle('on', work)
}
function switchView(value, save = true) {
  $('views').value = '-1'
  const it = byId(value)
  if (value === 'work' && !workView) {
    workView = cameraState()
    if (piloted()) {
      workView[0] = new V(0.8, 0.55, 1.8)
        .applyQuaternion(camera.quaternion)
        .add(camera.position)
        .toArray()
      workView[1] = camera.position.toArray()
      workView[2] = 48
    }
  }
  work = value === 'work' || !!it?.light
  lightId = it?.light ? value : ''
  if (!work) shotId = it?.isCamera ? value : ''
  cameraLabel()
  readView()
  attach()
  layers()
  inspect()
  if (save) commit()
}
function swapCamera() {
  switchView(work ? shotId || 'default' : 'work')
}
click('work', swapCamera)
$('perspective').onchange = (e) => {
  animation.pause()
  const id = e.target.value
  if (id === 'new') {
    cameraLabel()
    insert('cameras', 'camera')
  } else switchView(id)
}
click('addCamera', () => insert('cameras', 'camera'))
$('addCamera').ondragstart = (e) => e.dataTransfer.setData('application/x-8tv-camera', 'camera')
function pilotDevice(it) {
  animation.pause()
  if (it === piloted()) return switchView(work ? shotId || 'default' : 'work')
  select(it)
  switchView(it.settings.uid)
}
function updateDeviceView() {
  const current = piloted()
  if (current && selected.has(current.settings.uid)) readView()
}

function captureFrame() {
  return {
    items: Object.fromEntries(items.map((it) => [it.settings.uid, serialize(it)])),
    cam: defaultView || cameraState(),
    shotId,
    sky: sky.intensity,
    key: key.intensity,
    bg,
  }
}
async function applyFrame(a, b, t) {
  const shot = [vector(a.cam[0], b.cam[0], t), vector(a.cam[1], b.cam[1], t), mix(a.cam[2], b.cam[2], t)]
  defaultView = shot
  shotId = byId(a.shotId)?.isCamera ? a.shotId : ''

  sky.intensity = mix(a.sky, b.sky, t)
  key.intensity = mix(a.key, b.key, t)
  bg = a.bg
  for (let i = 0; i < items.length; i++) {
    let it = items[i]
    const id = it.settings.uid,
      left = a.items[id],
      right = b.items[id] || left
    if (!left) {
      if (right || Object.values(animation.state.keys).some((k) => k.items[id])) it.root.visible = false
      continue
    }
    const s = left.settings,
      end = right.settings
    if (s.group === 'actors' && (s.key === 'camdroid' && s.combat ? 'camdroid_combat' : catalog.actors[s.key].looks[s.look]?.rig) !== it.rig) {
      const next = await spawn(left)
      items.pop()
      if (active === it) {
        transform.detach()
        active = next
        joint = next.bones.find((b) => b.name === joint?.name) || null
        if (!joint && tab === 'Pose') tab = 'Look'
      }
      dropItem(it)
      items.splice(i, 0, next)
      it = next
    }
    const prev = it.settings
    const changed = (key) => JSON.stringify(prev[key]) !== JSON.stringify(s[key])
    const faceChanged = ['face', 'cells', 'look', 'shirt', 'hair', 'saberOn'].some(changed)
    const hatChanged = changed('hat') || changed('fit') || changed('featheredCap')
    // Keep the settings object used by inspector callbacks.
    Object.assign(prev, structuredClone(s))
    if (s.key === 'morshu') prev.featheredCap = s.featheredCap !== false
    if (prev.key === 'vivian') prev.hair = ''
    if (prev.key === 'cialanky') prev.label = title(prev.key)
    if (it.marker)
      for (const k of ['focusDistance', 'fov', 'density'])
        if (s[k] != null) prev[k] = mix(s[k], end[k] ?? s[k], t)
    if (it.light) {
      for (const k of ['power', 'range', 'cone']) prev[k] = mix(s[k], end[k], t)
      prev.color = '#' + new T.Color(s.color).lerp(new T.Color(end.color), t).getHexString()
      lightSettings(it)
    }
    syncCard(it)
    if (it.bones.length || it.settings.key === 'syobon') {
      if (faceChanged) await appearance(it)
      if (hatChanged) await headwear(it, catalog.props)
      if (s.mouth !== undefined || end.mouth !== undefined)
        prev.mouth = mix(s.mouth || 0, end.mouth || 0, t)
      else delete prev.mouth
      mouth(it)
    }
    it.root.visible = left.visible
    blend(it.root, left.transform, right.transform, t)
    for (const bone of it.bones) {
      const l = left.bones[bone.name],
        r = it.info.security && !!s.combat !== !!end.combat ? l : right.bones[bone.name]
      const init = it.initial.get(bone),
        q = it.rest.get(bone)
      if (!l && !r) {
        bone.position.copy(init.p)
        bone.scale.copy(init.s)
        bone.quaternion.copy(q)
      } else {
        const rest = [...init.p.toArray(), ...q.toArray(), ...init.s.toArray()]
        blend(bone, l || rest, r || rest, t)
      }
    }
  }
  if (active?.card?.visible && tab === 'Pose') {
    joint = null
    tab = 'Look'
  }
  readView()
  cameraLabel()
  redraw()
}
const animation = timeline({
  capture: captureFrame,
  lock(value) {
    busy = value
  },
  rest(id, name) {
    const it = byId(id)
    const bone = it?.bones.find((b) => b.name === name)
    if (!bone) return null
    const { p, s } = it.initial.get(bone)
    return [...p.toArray(), ...it.rest.get(bone).toArray(), ...s.toArray()]
  },
  flushCamera() {
    if (orbitTimer && !busy) commit()
  },
  apply: applyFrame,
  extendSelection: () => mobile() && extend,
  refresh() {
    attach()
    layers()
    inspect()
  },
  commit: () => commit(false),
  ready: () => !busy && !transform.dragging && !pinDrag,
  toast,
  async exportMovie(state, sample) {
    if (work) swapCamera()
    const { movieDialog } = await import('./movie.js')
    movieDialog({
      state,
      sample,
      dialog,
      renderer,
      draw: filters.draw,
      scene,
      camera,
      guides,
      resize,
      redraw,
      name: $('name').value,
      capture: () => structuredClone(captureFrame()),
      restore: async (frame) => {
        await applyFrame(frame, frame, 0)
        attach()
        layers()
        inspect()
      },
      background: () => new T.Color(bg),
      lock: (value) => {
        exportingMovie = busy = value
      },
    })
  },
})

function snapshot() {
  return JSON.stringify({
    v: 1,
    animation: animation.state,
    name: $('name').value,
    mapKey,
    filters: filters.state(),
    seasons,
    visible: map?.visible,
    items: items.map(serialize),
    active: items.indexOf(active),
    selection: [...selected],
    bone: joint?.name,
    cam: cameraState(),
    work,
    workView,
    defaultView,
    shotId,
    lightId,
    bg,
    sky: sky.intensity,
    key: key.intensity,
  })
}
function commit(record = true) {
  if (busy) return
  clearTimeout(orbitTimer)
  orbitTimer = null
  if (record !== false) animation.record()
  const data = snapshot()
  if (history[index] !== data) {
    history.splice(index + 1)
    history.push(data)
    if (history.length > 60) history.shift()
    index = history.length - 1
    if (initialized) autosave(data)
  }
  $('undo').disabled = index <= 0
  $('redo').disabled = index === history.length - 1
  redraw()
}
async function restore(json) {
  const s = JSON.parse(json)
  migrate(s)
  if (s.v !== 1) throw Error('Unsupported scene')
  busy = true
  try {
    transform.detach()
    for (const i of [...items]) dropItem(i)
    animation.load(s.animation)
    filters.load(s.filters)
    seasons = s.seasons || {}
    for (const [id, tags] of Object.entries(seasons)) {
      if (tags.includes('xmas'))
        seasons[id] = [...new Set(tags.map((t) => (t === 'xmas' ? 'christmas' : t)))]
    }
    await setMap(s.mapKey, false)
    if (map) map.visible = s.visible
    for (const spec of s.items) await spawn(spec)
    $('name').value = s.name
    sky.intensity = s.sky
    key.intensity = s.key
    bg = s.bg
    work = !!s.work
    workView = s.workView || (work ? s.cam : s.otherCamera)
    defaultView = s.defaultView || (work ? s.otherCamera : s.cam) || s.cam
    shotId = byId(s.shotId)?.isCamera ? s.shotId : ''
    lightId = work && byId(s.lightId)?.light ? s.lightId : ''
    cameraLabel()
    readView()

    const restored = items.filter((i) => s.selection?.includes(i.settings.uid))
    if (restored.length > 1) selectMany(restored, items[s.active] || restored.at(-1))
    else select(items[s.active] || null, s.bone)
    animation.sync()
    library()
  } finally {
    busy = false
  }
}
async function step(d) {
  if (busy || !history[index + d]) return
  animation.pause()
  clearTimeout(orbitTimer)
  await restore(history[index + d])
  index += d
  $('undo').disabled = index <= 0
  $('redo').disabled = index === history.length - 1
  autosave(history[index])
}
async function run(fn) {
  if (busy) return
  busy = true
  try {
    await fn()
  } finally {
    busy = false
    commit()
    redraw()
  }
}
function locationAt(x, y, onSurface) {
  scene.updateMatrixWorld(true)
  ray.setFromCamera(new T.Vector2(x, y), camera)
  const hit =
    onSurface &&
    map?.visible &&
    ray
      .intersectObject(map, true)
      .find(
        (h) =>
          h.distance > 0.2 && h.face?.normal.clone().transformDirection(h.object.matrixWorld).y > 0.4,
      )
  if (hit) return hit.point
  const p = ray.ray.intersectPlane(new T.Plane(new V(0, 1, 0), 0), new V())
  return p && p.distanceTo(orbit.target) < 15 ? p : orbit.target.clone().setY(0)
}
async function insert(group, id, where) {
  await run(async () => {
    if (group === 'maps') {
      await setMap(id)
      select(null)
      library()
      return
    }
    const it = await make(group, id)
    const p = where || locationAt(0, -0.7, false)
    if (!where && items.length > 1) p.x += (items.length % 2 ? -1 : 1) * 0.75
    if (it.isCamera) {
      if (where) placeDevice(it, p.clone().add(new V(0, 1.4, 2)), p.clone().add(new V(0, 0.7, 0)))
      else {
        placeDevice(it, camera.position, orbit.target)
        it.root.quaternion.copy(camera.quaternion)
        it.settings.fov = camera.fov
      }
    } else if (it.light) placeDevice(it, p.clone().add(new V(0, 1.8, 0.65)), p)
    else if (!where && id === 'morshu' && mapKey === 'morshu_shop') it.root.position.set(0, 0, 0)
    else it.root.position.copy(p)

    if (id === 'kybo_rin') applyPreset(it, 'Fly Leno', 'brandish')
    else if (it.bones.length && !it.clips && !it.info.rigid) pose(it, 'Relax')
    mode = 'translate'
    tab = group === 'actors' ? 'Look' : 'Transform'
    select(it)
    if (it.isCamera || (it.light && where)) switchView(it.settings.uid, false)
    toast('Added ' + it.settings.label)
  })
}

const symbols = {
  cameras: 'Camera',
  actors: 'UserRound',
  props: 'Box',
  maps: 'Map',
  lights: 'Lightbulb',
}
const categories = { actors: 'Cast', maps: 'Maps', props: 'Props', lights: 'Lights' }
const priority = [
  'vivian',
  'vio',
  'jasongrant',
  'inky',
  'nick',
  'lain',
  'alto',
  'teagan',
  '21',
  'anon_red',
  'gb',
  'rob',
]
function library() {
  html(
    'categories',
    Object.entries(categories)
      .map(
        ([k, v]) =>
          `<button data-group="${k}" class="${category === k ? 'on' : ''}">${icon(symbols[k])}${v}</button>`,
      )
      .join(''),
  )
  const query = $('search').value.toLowerCase().trim()
  const names = Object.keys(catalog[category]).filter((key) => key !== 'cap_santa_trim')
  if (category === 'actors')
    names.sort(
      (a, b) =>
        Number(!!flyLabels[a]) - Number(!!flyLabels[b]) ||
        (priority.indexOf(a) + 1 || 99) - (priority.indexOf(b) + 1 || 99),
    )
  if (category === 'maps') names.unshift('')
  const shown = names.filter((k) =>
    (
      title(k) +
      ' ' +
      k +
      ' ' +
      (category === 'actors'
        ? Object.keys(catalog.actors[k].looks).join(' ').replaceAll('_', ' ')
        : '') +
      (flyLabels[k] ? ' flyleno fly leno ' + flyLabels[k].replaceAll(' ', '') : '') +
      (!k ? 'empty studio' : '')
    )
      .toLowerCase()
      .includes(query),
  )
  $('total').textContent = shown.length
  $('assets').className = category === 'actors' ? '' : 'wide'
  $('search').placeholder = 'Search ' + (category === 'actors' ? 'characters' : category)
  html(
    'assets',
    shown
      .map((k, i) => {
        const info = catalog[category][k] || { thumb: 'maps/empty_studio.svg' }
        return (
          (info.fly && !flyLabels[shown[i - 1]]
            ? '<strong style="grid-column:1/-1;padding:8px 0 2px">Fly Leno</strong>'
            : '') +
          `<button class="card ${category === 'maps' && k === mapKey ? 'on' : ''}" draggable="true" data-key="${k}" title="${category === 'maps' ? 'Switch to' : 'Add'} ${title(k)}">${info.localThumb ? '<img alt="" src="' + esc(info.localThumb) + '">' : img(info.thumb) || icon(info.symbol || symbols[category])}<span>${title(k) || 'Empty studio'}</span></button>`
        )
      })
      .join('') || '<span>No matches</span>',
  )
}
$('search').oninput = library
$('categories').onclick = (e) => {
  const b = e.target.closest('button')
  if (b) {
    category = b.dataset.group
    $('search').value = ''
    library()
    $('assets').scrollTop = 0
  }
}
$('assets').onclick = (e) => {
  const b = e.target.closest('button')
  if (b) insert(category, b.dataset.key)
}
$('assets').ondragstart = (e) =>
  e.dataTransfer.setData('application/x-8tv', e.target.closest('button').dataset.key)
view.ondragover = (e) => e.preventDefault()
function pointer(e) {
  const b = canvas.getBoundingClientRect()
  return new T.Vector2(
    ((e.clientX - b.left) / b.width) * 2 - 1,
    1 - ((e.clientY - b.top) / b.height) * 2,
  )
}
view.ondrop = (e) => {
  e.preventDefault()
  const device = byId(e.dataTransfer.getData('application/x-8tv-pilot'))
  if (device?.marker) {
    select(device)
    return switchView(device.settings.uid)
  }
  if (e.dataTransfer.getData('application/x-8tv-camera')) {
    const pt = pointer(e)
    return insert('cameras', 'camera', locationAt(pt.x, pt.y, true))
  }
  const id = e.dataTransfer.getData('application/x-8tv'),
    p = pointer(e)
  if (Object.hasOwn(catalog[category], id)) insert(category, id, locationAt(p.x, p.y, true))
}
rangeDrag(
  $('layers'),
  true,
  (e) => {
    if (busy || e.target.closest('[data-eye]')) return false
    const row = e.target.closest('[data-index]')
    if (e.pointerType === 'touch' && !extend) return false
    return !row?.draggable || e.shiftKey || e.ctrlKey || e.metaKey || extend
  },
  (e, start) => {
    const panel = $('layers')
    const top = panel.getBoundingClientRect().top - panel.scrollTop
    const rows = [...panel.querySelectorAll('[data-index]')]
      .filter((b) => items[b.dataset.index])
      .map((b) => {
        const el = b.parentElement
        const box = el.getBoundingClientRect()
        return { el, it: items[b.dataset.index], y: box.top - top, bottom: box.bottom - top }
      })
    const base = e.ctrlKey || e.metaKey || e.shiftKey || extend ? members() : []
    let result, primary
    return {
      preview(y) {
        const span = rows
          .filter((r) => r.bottom > Math.min(start, y) && r.y < Math.max(start, y))
          .map((r) => r.it)
        result = new Set([...base, ...span])
        primary = y < start ? span[0] : span.at(-1)
        for (const r of rows) r.el.classList.toggle('active', result.has(r.it))
        $('count').textContent = result.size + ' selected'
      },
      end(ok) {
        if (ok) selectMany([...result], primary)
        else layers()
      },
    }
  },
)
$('layers').ondragstart = (e) => {
  const it = items[e.target.closest('[data-index]')?.dataset.index]
  if (it?.marker) e.dataTransfer.setData('application/x-8tv-pilot', it.settings.uid)
}
function layers() {
  cameraLabel()
  $('count').textContent = multi() ? selected.size + ' selected' : items.length + Number(!!map)
  html(
    'layers',
    [...(map ? [null] : []), ...items]
      .map(
        (it) =>
          `<div class="layer ${it === active || (it && selected.has(it.settings.uid)) ? 'active' : ''}"><button draggable="${!!it?.marker}" data-index="${items.indexOf(it)}">${icon(it ? symbols[it.settings.group] : 'Map')}${esc(it?.settings.label || title(mapKey))}</button><button title="Show or hide" data-eye="${items.indexOf(it)}">${icon((it?.root || map).visible ? 'Eye' : 'EyeOff')}</button></div>`,
      )
      .join(''),
  )
}
$('layers').onclick = (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if ('eye' in b.dataset) {
    const target = items[b.dataset.eye]
    if (target && multi() && selected.has(target.settings.uid))
      return setVisible(members(), !target.root.visible)
    const n = target?.root || map
    n.visible = !n.visible
    layers()
    attach()
    commit()
  } else choose(items[b.dataset.index] || null, e, true)
}
const pinGeo = new T.SphereGeometry(1, 12, 8)
const pinMat = [0xffdc6a, 0x52e5ff].map(
  (color) => new T.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false }),
)
const tools = {
  select: ['MousePointer2', 'Select', 'Q'],
  translate: ['Move', 'Move', 'G'],
  rotate: ['Rotate3d', 'Rotate', 'E'],
  scale: ['Scaling', 'Scale', 'R'],
}
function attach() {
  transform.detach()
  transform.axis = null
  pins.clear()
  resetGroup()
  guides.visible = !clean
  const visible = !members().includes(piloted()) && members().some((it) => it.root.visible)
  transform.enabled = !navigationOnly && !clean && visible && mode !== 'select'
  if (visible && !navigationOnly) {
    if (mode !== 'select') {
      transform.setMode(mode)
      transform.setSpace(mode === 'scale' ? 'local' : space)
      transform.attach(multi() ? pivot : joint || active.root)
    }
    if (!multi() && (tab === 'Pose' || peek) && active.bones.length && !active.card?.visible) {
      for (const b of active.bones) {
        if (b !== joint && /Thumb|Index|Ring|Pinky|Middle|_End/.test(b.name)) continue
        const pin = new T.Mesh(pinGeo, pinMat[Number(b === joint)])
        pin.userData.b = b
        pin.renderOrder = 99
        pins.add(pin)
      }
    }
  }
  html(
    'modes',
    Object.entries(tools)
      .map(
        ([k, [i, t, key]]) =>
          `<button data-mode="${k}" class="${k === mode ? 'on' : ''}" title="${t} (${key})">${icon(i)}<span>${t}</span></button>`,
      )
      .join('') +
      `<button title="Pose bones (B)" id="bones" class="${tab === 'Pose' ? 'on' : ''}" ${!multi() && active?.bones.length && !active.card?.visible ? '' : 'disabled'}>${icon('Bone')}<span>Pose</span></button>`,
  )
  $('clean').classList.toggle('on', clean)
  redraw()
}
const selected = new Set()
let anchor = null
const members = () => items.filter((it) => selected.has(it.settings.uid))
const multi = () => selected.size > 1
const pivot = new T.Group()
const outlines = new T.Group()
guides.add(outlines)
scene.add(pivot)
let originals = [],
  origin = new V()
function resetGroup() {
  for (const box of [...outlines.children]) {
    box.geometry.dispose()
    box.material.dispose()
    box.removeFromParent()
  }
  originals = []
  if (!multi()) return
  origin.set(0, 0, 0)
  for (const it of members()) {
    const n = it.root
    origin.add(n.position)
    originals.push({ n, p: n.position.clone(), q: n.quaternion.clone(), s: n.scale.clone() })
    const box = new T.Box3Helper(new T.Box3(), it === active ? 0xffc03b : 0x45d2fb)
    box.userData.target = n
    box.material.depthTest = false
    box.renderOrder = 12
    outlines.add(box)
  }
  origin.divideScalar(originals.length)
  pivot.position.copy(origin)
  pivot.quaternion.identity()
  pivot.scale.setScalar(1)
  pivot.updateMatrixWorld(true)
}
function moveGroup() {
  for (const { n, p, q, s } of originals) {
    n.position
      .copy(p)
      .sub(origin)
      .multiply(pivot.scale)
      .applyQuaternion(pivot.quaternion)
      .add(pivot.position)
    n.quaternion.copy(pivot.quaternion).multiply(q)
    n.scale.copy(s).multiply(pivot.scale)
  }
}
function groupBounds() {
  const box = new T.Box3()
  for (const it of members()) {
    if (it.marker) box.expandByPoint(it.root.position)
    else box.expandByObject(it.root, true)
  }
  return box
}
function selectMany(list, primary = list.at(-1), boneId, keepAnchor = false) {
  selected.clear()
  for (const it of list) selected.add(it.settings.uid)
  if (!keepAnchor) anchor = primary?.settings.uid
  active = primary || null
  joint = multi() ? null : active?.bones.find((b) => b.name === boneId) || null
  tab = joint
    ? 'Pose'
    : multi()
      ? 'Transform'
      : active?.settings.group === 'actors'
        ? 'Look'
        : active
          ? 'Transform'
          : 'Scene'
  if (joint && mode === 'select') mode = 'rotate'
  if (multi() && mode === 'select') mode = 'translate'
  attach()
  layers()
  inspect()
}
function choose(it, e, range = false) {
  const toggle = e.ctrlKey || e.metaKey || (mobile() && extend)
  if (!it || (!toggle && !e.shiftKey)) return select(it)
  const first = items.findIndex((i) => i.settings.uid === anchor)
  const at = items.indexOf(it)
  if (range && e.shiftKey && first >= 0) {
    const span = items.slice(Math.min(first, at), Math.max(first, at) + 1)
    return selectMany(toggle ? [...members(), ...span] : span, it, null, true)
  }
  const list = members()
  if (toggle && list.includes(it)) return selectMany(list.filter((i) => i !== it))
  if (!list.includes(it)) list.push(it)
  selectMany(list, it)
}
function selectAll() {
  if (items.length) selectMany(items)
}
function select(it, boneId) {
  selectMany(it ? [it] : [], it, boneId)
}

function showTab(t) {
  if (mobile() && navigationOnly) setNavigation(false)
  tab = t
  if (t === 'Pose' && (!active?.bones.length || active.card?.visible)) {
    tab = 'Look'
    joint = null
    attach()
    inspect()
    return
  }
  if (t === 'Pose') {
    joint = joint || active.bones.find((b) => boneName(b) === 'Head') || active.bones[0]
    mode = 'rotate'
    clean = false
  } else {
    joint = null
    if (t === 'Transform' && mode === 'select') mode = 'translate'
    if (t === 'Look') mode = 'select'
  }
  attach()
  inspect()
}
function tool(k) {
  if (mobile() && navigationOnly) setNavigation(false)
  mode = k
  clean = false
  if (joint && k === 'select') {
    joint = null
    tab = 'Transform'
  }
  if (active && k !== 'select' && !joint) tab = 'Transform'
  attach()
  inspect()
}
$('modes').onclick = (e) => {
  const b = e.target.closest('button')
  if (b?.dataset.mode) tool(b.dataset.mode)
  else if (b?.id === 'bones') {
    showTab(tab === 'Pose' ? 'Transform' : 'Pose')
    if (mobile()) panel('edit')
  }
}
// Resolve pins before OrbitControls and TransformControls consume the pointer.
// A short click selects a joint, while dragging it rotates in camera space.
let start,
  pinDrag = null
function revealBones(value) {
  if (peek === value) return
  peek = value
  if (!multi() && active?.bones.length && !transform.dragging && !pinDrag) attach()
}
const compact = matchMedia('(max-width: 960px), (pointer: coarse) and (max-width: 1366px)')
const mobile = () => compact.matches
let navigationOnly = false,
  extend = false,
  desktopTimeline = false
function panel(name) {
  document.body.dataset.panel = name
  for (const b of $('dock').querySelectorAll('button'))
    b.setAttribute('aria-pressed', String(b.dataset.panel === name))
  if (name === 'keys') $('timeline').open = true
}
function layout() {
  const on = mobile()
  document.body.classList.toggle('compact', on)
  document.body.classList.remove('large')
  if (on) {
    desktopTimeline = $('timeline').open
    document.querySelector('main').append($('timeline'))
    panel('view')
  } else {
    $('workspace').append($('timeline'))
    $('timeline').open = desktopTimeline || !!Object.keys(animation.state.keys).length
    setNavigation(false)
    setExtend(false)
  }
  transform.setSize(on ? 1.02 : 0.74)
  resize()
}
function setNavigation(value) {
  navigationOnly = value
  $('touchCamera').setAttribute('aria-pressed', String(value))
  if (value) setExtend(false)
  attach()
}
function setExtend(value) {
  extend = value
  document.body.classList.toggle('range-touch', value)
  $('extend').setAttribute('aria-pressed', String(value))
  if (value && navigationOnly) setNavigation(false)
}
$('dock').onclick = (e) => {
  const b = e.target.closest('button')
  if (b) panel(b.dataset.panel)
}
click('touchCamera', () => setNavigation(!navigationOnly))
click('extend', () => setExtend(!extend))
function atButton(id) {
  const r = $(id).getBoundingClientRect()
  return { clientX: r.left, clientY: r.bottom, preventDefault() {} }
}
click('actions', () => sceneMenu(atButton('actions'), active))
click('more', () =>
  menu(atButton('more'), 'Studio', [
    ['New scene', () => $('new').click()],
    ['Open sessions', open],
    ['Export image', () => $('export').click()],
    ['Export model', () => $('models').click()],
    ['Shot / work camera', swapCamera],
    ['Reset view', () => $('resetcam').click()],
    [
      'Lighting and backdrop',
      () => {
        select(null)
        panel('edit')
      },
    ],
    ['Toggle floor grid', () => $('grid').click()],
    ['Toggle guides', () => $('clean').click()],
    ['Controls and help', () => $('help').click()],
  ]),
)
compact.addEventListener('change', layout)
const contacts = new Set()
let gesture = false
canvas.addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType !== 'touch') return
    contacts.add(e.pointerId)
    gesture = contacts.size > 1
    if (gesture) start = null
  },
  true,
)
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(
    type,
    (e) => {
      if (e.pointerType === 'touch') contacts.delete(e.pointerId)
    },
    true,
  )
}

function nearestPin(e) {
  if (navigationOnly) return
  if (multi() || clean || (!peek && tab !== 'Pose') || !active?.root.visible) return
  if (dirty) {
    scene.updateMatrixWorld(true)
    layoutPins(pins.children, camera, canvas, mobile())
  }
  const mouse = pointer(e),
    rect = canvas.getBoundingClientRect()
  let nearest,
    dist = e.pointerType === 'touch' ? 23 : 12
  for (const pin of pins.children) {
    if (!pin.visible) continue
    const pt = pin.position.clone().project(camera)
    if (pt.z < -1 || pt.z > 1) continue
    const d = Math.hypot(((mouse.x - pt.x) * rect.width) / 2, ((mouse.y - pt.y) * rect.height) / 2)
    if (d < dist) {
      dist = d
      nearest = pin.userData.b
    }
  }
  return nearest
}
canvas.addEventListener(
  'pointerdown',
  (e) => {
    if (e.button !== 0 || busy || pinDrag || transform.dragging) return
    if (e.pointerType === 'touch' && (gesture || navigationOnly)) return
    const target = nearestPin(e)
    if (!e.altKey && (e.shiftKey || e.ctrlKey || e.metaKey || (mobile() && extend))) {
      const it = pickObject(e)
      if (
        it &&
        (!target || it !== active || e.shiftKey || (mobile() && extend) || (mode === 'select' && !peek))
      ) {
        e.preventDefault()
        e.stopImmediatePropagation()
        start = null
        document.activeElement?.blur()
        choose(it, e)
        return
      }
    }
    if (e.altKey || !target || (target === joint && mode !== 'rotate' && transform.axis)) return
    e.preventDefault()
    e.stopImmediatePropagation()
    document.activeElement?.blur()
    start = null
    orbit.enabled = false
    joint = target
    tab = 'Pose'
    mode = 'rotate'
    attach()
    inspect()
    canvas.setPointerCapture(e.pointerId)
    const basis = joint.parent
      .getWorldQuaternion(new T.Quaternion())
      .invert()
      .multiply(camera.quaternion)
    pinDrag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      base: joint.quaternion.clone(),
      basis,
      target,
      moved: false,
    }
  },
  true,
)
canvas.addEventListener(
  'pointermove',
  (e) => {
    if (!pinDrag) {
      if (!e.buttons) {
        const hit = nearestPin(e)
        canvas.style.cursor = hit ? 'pointer' : ''
        canvas.title = hit ? pretty(hit) : ''
      }
      return
    }
    if (pinDrag.id !== e.pointerId) return
    e.stopImmediatePropagation()
    const { x, y, basis, base, target } = pinDrag,
      dx = e.clientX - x,
      dy = e.clientY - y
    if (!pinDrag.moved && Math.hypot(dx, dy) < 3) return
    pinDrag.moved = true
    const angle = (v) => rad(e.shiftKey ? Math.round(v / 30) * 15 : v * 0.5)
    const q = new T.Quaternion().setFromEuler(new T.Euler(angle(dy), angle(dx), 0, 'YXZ'))
    target.quaternion.copy(basis).multiply(q).multiply(basis.clone().invert()).multiply(base)
    syncAxes()
    redraw()
  },
  true,
)
function endPin(e) {
  if (!pinDrag || pinDrag.id !== e.pointerId) return
  e.stopImmediatePropagation?.()
  const { target, base, moved } = pinDrag
  pinDrag = null
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
  orbit.enabled = true
  if (e.type === 'pointercancel') target.quaternion.copy(base)
  else if (moved) commit()
  syncAxes()
  redraw()
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  canvas.addEventListener(type, endPin, true)
// SFM-style freelook. Alt leaves the drag to OrbitControls.
canvas.addEventListener(
  'pointerdown',
  (e) => {
    if (e.button || e.altKey || e.pointerType === 'touch' || busy || pinDrag || looking) return
    if (transform.enabled) {
      const p = pointer(e)
      transform.pointerHover({ x: p.x, y: p.y, button: -1 })
      if (transform.axis) return
    }
    document.activeElement?.blur()
    e.stopImmediatePropagation()
    start = [e.clientX, e.clientY, false]
    looking = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      dist: camera.position.distanceTo(orbit.target),
      rotation: new T.Euler().setFromQuaternion(camera.quaternion, 'YXZ'),
      moved: false,
    }
    canvas.setPointerCapture(e.pointerId)
    orbit.enabled = false
  },
  true,
)
canvas.addEventListener(
  'pointermove',
  (e) => {
    if (!looking || looking.id !== e.pointerId) return
    e.stopImmediatePropagation()
    const dx = e.clientX - looking.x,
      dy = e.clientY - looking.y
    if (!looking.moved && Math.hypot(dx, dy) < 4) return
    looking.moved = true
    const rot = looking.rotation.clone()
    rot.y -= dx * 0.003
    rot.x = T.MathUtils.clamp(rot.x - dy * 0.003, -1.56, 1.56)
    camera.quaternion.setFromEuler(rot)
    orbit.target
      .copy(camera.getWorldDirection(new V()))
      .multiplyScalar(looking.dist)
      .add(camera.position)
    remember()
    redraw()
  },
  true,
)
canvas.addEventListener(
  'wheel',
  (e) => {
    if (!looking) return
    e.stopImmediatePropagation()
    e.preventDefault()
    $('fov').value = camera.fov + Math.sign(e.deltaY) * 2
    $('fov').oninput({ target: $('fov') })
    looking.moved = true
  },
  { capture: true, passive: false },
)
function stopLook(e) {
  if (!looking || looking.id !== e.pointerId) return
  const moved = looking.moved
  looking = null
  orbit.enabled = true
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
  if (moved) {
    start = null
    orbit.update()
    commit()
  }
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  canvas.addEventListener(type, stopLook, true)
canvas.addEventListener('pointerdown', (e) => {
  start = [e.clientX, e.clientY, !!transform.axis]
})
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch' && (gesture || navigationOnly)) return
  if (!start || start[2] || e.button || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4)
    return
  const it = pickObject(e)
  if ((!joint || (it && it !== active)) && (multi() || it !== active)) choose(it, e)
})
function pickObject(e) {
  scene.updateMatrixWorld(true)
  ray.setFromCamera(pointer(e), camera)
  const hit = ray
    .intersectObjects(
      [
        ...items.filter((it) => it.root.visible).map((it) => it.root),
        ...(!clean ? marks.children.filter((n) => n.visible) : []),
      ],
      true,
    )
    .find((h) => h.object.visible)
  let o = hit?.object
  while (o && o.parent !== scene && !o.userData.item) o = o.parent
  return o?.userData.item || items.find((i) => i.root === o) || null
}
function sceneMenu(e, it, point) {
  e.preventDefault()
  if (busy || transform.dragging || pinDrag) return
  animation.pause()
  if (it && !selected.has(it.settings.uid)) select(it)
  const list = members()
  const any = list.length > 0
  const visible = list.some((i) => i.root.visible)
  menu(e, multi() ? list.length + ' selected' : active?.settings.label || 'Scene', [
    active?.marker && [
      active === piloted() ? 'Stop piloting' : 'Pilot ' + active.settings.label,
      () => pilotDevice(active),
    ],
    any && ['Copy', () => copySelection(), 'Ctrl+C'],
    any && ['Cut', () => copySelection(true), 'Ctrl+X'],
    ['Paste', clipboard && (() => paste()), 'Ctrl+V'],
    point && ['Paste here', clipboard && (() => paste(point))],
    any && ['Duplicate', duplicate, 'Ctrl+D'],
    any && [
      'Frame selection',
      () => {
        focus()
        commit()
      },
      'F',
    ],
    any && [visible ? 'Hide selection' : 'Show selection', () => setVisible(list, !visible)],
    any && ['Delete', remove, 'Del'],
    ['Select all', items.length ? selectAll : null, 'Ctrl+A'],
    any && ['Deselect', () => select(null), 'Esc'],
  ])
}
$('layers').oncontextmenu = (e) => {
  const row = e.target.closest('.layer')
  const it = items[row?.querySelector('[data-index]').dataset.index]
  if (row && !it) {
    select(null)
    return menu(e, title(mapKey), [
      ['Studio lighting', () => select(null)],
      [
        map.visible ? 'Hide map' : 'Show map',
        () => {
          map.visible = !map.visible
          layers()
          commit()
        },
      ],
      ['Reset view', () => $('resetcam').click()],
      ['Paste', clipboard && (() => paste()), 'Ctrl+V'],
    ])
  }
  sceneMenu(e, it)
}
$('assets').oncontextmenu = (e) => {
  const card = e.target.closest('[data-key]')
  if (!card) return
  const id = card.dataset.key,
    group = category
  menu(e, title(id || 'Empty studio'), [
    [group === 'maps' ? 'Load map' : 'Add to scene', () => insert(group, id)],
    group !== 'maps' && ['Add at view center', () => insert(group, id, locationAt(0, 0, true))],
  ])
}
$('subject').oncontextmenu = (e) => sceneMenu(e, active)
let panStart
canvas.addEventListener('contextmenu', (e) => e.preventDefault())
canvas.addEventListener(
  'pointerdown',
  (e) => {
    if (e.button === 2) panStart = { x: e.clientX, y: e.clientY, moved: false }
  },
  true,
)
canvas.addEventListener(
  'pointermove',
  (e) => {
    if (panStart && Math.hypot(e.clientX - panStart.x, e.clientY - panStart.y) > 4) panStart.moved = true
  },
  true,
)
canvas.addEventListener('pointercancel', () => (panStart = null))
canvas.addEventListener('pointerup', (e) => {
  if (e.button !== 2 || !panStart) return
  const down = panStart
  panStart = null
  if (down.moved || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return
  const p = pointer(e)
  sceneMenu(e, pickObject(e), locationAt(p.x, p.y, true))
})

const el = (tag, markup, parent = $('inspector'), cls = '') => {
  const n = document.createElement(tag)
  n.className = cls
  n.innerHTML = markup
  parent.append(n)
  return n
}
const heading = (t) => el('h3', t)
const row = () => el('div', '', $('inspector'), 'row')
const button = (parent, t, fn, on = false) => {
  const b = el('button', t, parent, on ? 'on' : '')
  b.onclick = fn
  return b
}
function pick(arr, current, fn, parent = $('inspector')) {
  const box = el('select', options(arr, current), parent)
  let revision = 0
  box.onchange = () => {
    const change = ++revision
    if (busy) {
      // Native key repeat can outrun asynchronous texture and rig loading.
      const value = box.value
      const key = active?.settings.key
      const flush = () => {
        if (change !== revision) return
        if (busy) return requestAnimationFrame(flush)
        const current = box.id ? $(box.id) : box
        if (
          active?.settings.key !== key ||
          !current?.isConnected ||
          (current.value === value && current !== box)
        )
          return
        current.value = value
        if (current.value === value) current.onchange()
      }
      requestAnimationFrame(flush)
      return
    }
    fn(box.value)
  }
  return box
}
function field(t, val, fn, step = 0.1, min = -100, max = 100) {
  const r = row()
  el('label', t, r)
  const n = el('input', '', r)
  n.type = typeof val === 'string' ? 'color' : 'number'
  if (n.type === 'number') {
    n.min = min
    n.max = max
    n.step = step
  }
  n.value = val
  n.oninput = () => {
    if (n.value !== '') {
      fn(n.type === 'color' ? n.value : T.MathUtils.clamp(+n.value, min, max))
      redraw()
    }
  }
  n.onchange = () => {
    commit()
    inspect()
  }
  return n
}
let clipboard = null
function bundle() {
  return members().map((it) => ({
    spec: structuredClone(serialize(it)),
    keys: Object.entries(animation.state.keys).flatMap(([frame, key]) => {
      const spec = key.items[it.settings.uid]
      return spec ? [[frame, structuredClone(spec)]] : []
    }),
  }))
}
function copySelection(cut = false) {
  if (!active || busy) return
  animation.pause()
  clipboard = { data: bundle(), offset: cut ? 0 : 1 }
  if (cut) remove()
  toast((cut ? 'Cut ' : 'Copied ') + clipboard.data.length + ' item(s)')
}
function remove() {
  if (!active || busy) return
  animation.pause()
  transform.detach()
  for (const it of members()) {
    for (const frame of Object.values(animation.state.keys)) delete frame.items[it.settings.uid]
    dropItem(it)
  }
  select(null)
  commit()
}
function placeBundle(data, delta) {
  return run(async () => {
    const added = []
    const tracks = []
    try {
      for (const entry of data) {
        const { spec, keys } = structuredClone(entry)
        const uid = T.MathUtils.generateUUID()

        function offset(frame) {
          frame.settings.uid = uid
          if (['cameras', 'lights'].includes(spec.settings.group))
            frame.settings.label =
              frame === spec ? deviceName(spec.settings.group, spec.settings.key) : spec.settings.label
          for (let j = 0; j < 3; j++) frame.transform[j] += delta.getComponent(j)
        }
        offset(spec)
        added.push(await spawn(spec))
        for (const [f, key] of keys) {
          offset(key)
          if (animation.state.keys[f]) tracks.push([f, uid, key])
        }
      }
    } catch (error) {
      for (const it of added) dropItem(it)
      throw error
    }
    for (const [f, uid, key] of tracks) animation.state.keys[f].items[uid] = key
    selectMany(added)
    toast('Placed ' + added.length + ' item(s)')
  })
}
function paste(where) {
  if (!clipboard || busy) return
  animation.pause()
  const delta = new V()
  if (where) {
    for (const { spec } of clipboard.data) delta.add(new V().fromArray(spec.transform))
    delta.divideScalar(-clipboard.data.length).add(where)
  } else delta.x = 0.45 * clipboard.offset++
  return placeBundle(clipboard.data, delta)
}
function duplicate() {
  if (!active || busy) return
  animation.pause()
  return placeBundle(bundle(), new V(0.7, 0, 0))
}
function setVisible(list, visible) {
  for (const it of list) it.root.visible = visible
  layers()
  attach()
  commit()
}

const pretty = (b) =>
  b.userData.control ||
  boneName(b)
    .replace('Hips', 'Pelvis')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
let syncAxes = () => {}
function axes(it) {
  const node = multi() ? pivot : joint || it.root
  const r = row()
  for (const k of ['translate', 'rotate', 'scale']) button(r, tools[k][1], () => tool(k), mode === k)
  const sp = row()
  for (const k of ['local', 'world'])
    button(
      sp,
      title(k),
      () => {
        space = k
        attach()
        inspect()
      },
      (mode === 'scale' ? 'local' : space) === k,
    ).disabled = mode === 'scale'
  const inputs = []
  const get = (k) =>
    k === 1
      ? (joint ? angles(it, joint) : node.rotation.toArray().slice(0, 3)).map(deg)
      : k === 0
        ? node.position.toArray()
        : node.scale.toArray()
  for (const [k, label] of ['Position', 'Rotation (°)', 'Scale'].entries()) {
    heading(label + (joint && k < 2 ? ' · local' : ''))
    const axis = row()
    inputs[k] = ['X', 'Y', 'Z'].map((a, i) => {
      const wrap = el('label', a, axis, 'axis')
      const n = el('input', '', wrap)
      n.type = 'number'
      n.step = k === 1 ? 1 : k === 0 ? 0.01 : 0.05
      n.title = label + ' ' + a
      n.oninput = () => {
        if (n.value === '') return
        const values = get(k)
        values[i] = Number(n.value)
        if (k === 1) {
          if (joint) rotate(it, joint, values.map(rad))
          else node.rotation.set(...values.map(rad))
        } else if (k === 0) node.position.fromArray(values)
        else node.scale.fromArray(values.map((v) => Math.max(0.001, v)))
        if (node === pivot) moveGroup()
        updateDeviceView()
        redraw()
      }
      n.onchange = () => {
        syncAxes()
        commit()
      }
      return n
    })
  }
  syncAxes = () => inputs.forEach((rr, k) => rr.forEach((n, i) => (n.value = +get(k)[i].toFixed(4))))
  syncAxes()
  if (joint) {
    const children = joint.children.filter(
      (b) => it.initial.has(b) && it.initial.get(b).p.length() > 0.00001,
    )
    if (children.length) {
      const ratio = children[0].position.length() / it.initial.get(children[0]).p.length()
      field(
        'Length (%)',
        Math.round(ratio * 100),
        (v) => {
          for (const b of children) b.position.copy(it.initial.get(b).p).multiplyScalar(v / 100)
        },
        1,
        1,
        1000,
      )
    }
    button(row(), 'Reset bone', () => {
      const init = it.initial.get(node)
      node.position.copy(init.p)
      node.scale.copy(init.s)
      node.quaternion.copy(it.rest.get(node))
      for (const b of children) b.position.copy(it.initial.get(b).p)
      inspect()
      commit()
    })
  } else {
    const r = row()
    button(r, 'Ground', () => {
      const b = groupBounds()
      if (!b.isEmpty()) node.position.y -= b.min.y
      if (node === pivot) moveGroup()
      inspect()
      commit()
    })
    button(r, 'Frame', () => {
      focus()
      commit()
    })
  }
}
function specialLook(it) {
  const id = it.settings.key
  if (id === 'maxwell') return el('p', credit, $('inspector'))
  heading('The Great Nimpini')
  const label = el('label', 'Cardboard cutout', row())
  const toggle = el('input', '', label)
  toggle.type = 'checkbox'
  toggle.id = 'cardboard'
  toggle.checked = it.settings.cardboard
  toggle.onchange = () => {
    it.settings.cardboard = toggle.checked
    syncCard(it)
    attach()
    inspect()
    commit()
  }
  if (!toggle.checked) clipControls(it)
}
function clipControls(it) {
  heading(it.settings.key === 'morshu' ? 'Morshu animations' : it.info.security ? 'Camdroid animations' : 'Nimpini animations')
  const box = pick(
    it.clips.map((c) => c.name),
    it.lastClip || (it.info.security ? it.clips[0].name : 'rest'),
    (name) => {
      it.lastClip = name
      slider.value = 0
      preview()
      commit()
    },
  )
  box.id = 'clipName'
  const slider = el('input', '', row())
  slider.id = 'clipTime'
  slider.type = 'range'
  slider.min = 0
  slider.max = 1000
  slider.value = it.lastTime || 0
  slider.setAttribute('aria-label', 'Sample animation pose')
  const clip = () => it.clips.find((c) => c.name === box.value)
  function preview() {
    it.lastTime = Number(slider.value)
    applyClip(clip(), (clip().duration * it.lastTime) / 1000)
    syncAxes()
    redraw()
  }
  slider.oninput = preview
  slider.onchange = commit
  button(row(), 'Insert clip at playhead', () => animation.insertClip(it, clip(), applyClip))
  el(
    'small',
    'Scrub to pick one pose, or insert a cycle as editable bone keys. This replaces this character’s pose keys over the clip duration.',
    $('inspector'),
  )
}

function looks(it) {
  const { settings: s, info: d } = it
  const update = () =>
    run(async () => {
      await appearance(it)
      inspect()
    })
  if (s.key === 'maxwell' || s.key === 'nimpini') return specialLook(it)
  if (d.security) {
    heading('Camdroid model')
    const modelChoice = pick(['standard', 'combat'], s.combat ? 'combat' : 'standard', value => {
      const combat = value === 'combat'
      if (combat === !!s.combat) return
      run(async () => {
        const spec = serialize(it)
        // The two skeletons have different joints. Keep a separate pose for each.
        spec.settings = { ...s, combat, otherPose: spec.bones }
        spec.bones = s.otherPose || {}
        const replacement = await spawn(spec)
        const slot = items.indexOf(it)
        items.pop()
        transform.detach()
        dropItem(it)
        items.splice(slot, 0, replacement)
        select(replacement)
      })
    })
    modelChoice.id = 'camdroidModel'
    visualPicker(modelChoice, it, 'model', 'Camdroid model')
  }
  if (s.key === 'kybo_rin') {
    heading('Fly Leno')
    const label = el('label', 'Ignite crossguard saber', row())
    const toggle = el('input', '', label)
    toggle.type = 'checkbox'
    toggle.id = 'saberOn'
    toggle.checked = s.saberOn
    toggle.onchange = () => {
      s.saberOn = toggle.checked
      update()
    }
    return
  }
  if (d.fly) {
    heading('Fly Leno')
    el('p', 'Open Pose to choose a preset or select a joint in the scene.', row())
    return
  }
  const faces = Object.keys(d.presets)
  if (faces.length) {
    heading('Expression')
    const stack = el('div', '', $('inspector'), 'stack')
    for (const face of faces) {
      const pic =
        d.portraits[face.toLowerCase()] ||
        d.portraits[{ Alert: 'surprised', Smile: 'happy' }[face]] ||
        d.thumb
      const b = button(
        stack,
        img(pic) + '<span>' + esc(face) + '</span>',
        () => {
          s.face = face
          if (s.key === 'morshu') merchantDetails(it)
          s.cells = {}
          if (d.mouth_morph) {
            s.mouth = d.presets[face][d.mouth_morph]
            mouth(it)
          }
          update()
        },
        s.face === face,
      )
      b.classList.add('card')
    }
  }
  if (Object.keys(d.panels).length) {
    const details = el('details', '<summary>Fine-tune features</summary>')
    for (const [name, p] of Object.entries(d.panels)) {
      if (!p.choices) continue
      el('small', title(name), details)
      pick(
        p.choices,
        p.choices[s.cells[name] ?? d.presets[s.face]?.[name] ?? 0],
        (v) => {
          s.cells[name] = p.choices.indexOf(v)
          run(() => appearance(it))
        },
        details,
      )
    }
  }
  if (Object.keys(d.looks).length > 1) {
    heading('Color & outfit')
    const menu = pick(Object.keys(d.looks), s.look, (v) => {
      const rig = d.security ? it.rig : catalog.actors[s.key].looks[v]?.rig
      if (rig !== it.rig) {
        run(async () => {
          const spec = serialize(it)
          spec.settings = { ...s, look: v }
          const replacement = await spawn(spec)
          const slot = items.indexOf(it)
          items.pop()
          transform.detach()
          dropItem(it)
          items.splice(slot, 0, replacement)
          select(replacement)
        })
      } else {
        s.look = v
        update()
      }
    })
    menu.id = 'look'
    menu.options[0].textContent =
      { anon_red: 'Red', rob: 'R.O.B.', jasongrant: 'Red', vio: 'Vio' }[s.key] || 'Original'
    if (d.security) menu.options[0].textContent = 'Red'
    if (s.key === 'vivian') {
      const labels = {
        original: '8 - Sweater',
        gccx_work_jacket: '8 - GCCX work jacket',
        clover: 'Clover - Sweater',
        clover_gccx_work_jacket: 'Clover - GCCX work jacket',
      }
      for (const option of menu.options) option.textContent = labels[option.value] || option.textContent
    }
    visualPicker(menu, it, 'look', 'Color & outfit')
  }
  if (d.hair) {
    if (s.look === 'original' || s.look === 'clover') {
      heading('Sweater colors')
      const palettes = {
        original: '#889842',
        blue: '#477db8',
        red: '#b64248',
        green: '#32845d',
        purple: '#8954be',
        gray: '#888999',
      }
      const palette = row()
      palette.classList.add('swatches')
      for (const [name, color] of Object.entries(palettes)) {
        const value = name === 'original' ? '' : name
        const b = button(
          palette,
          value ? '' : '↺',
          () => {
            s.shirt = value
            update()
          },
          (s.shirt || '') === value,
        )
        b.title = 'Sweater ' + name
        b.style.setProperty('--sw', color)
      }
    }
  }
  if (d.hair && s.key !== 'vivian') {
    heading('Hair color')
    const r = row()
    r.classList.add('swatches')
    for (const color of [
      '',
      '#492d26',
      '#eeb951',
      '#5d9c65',
      '#4976bf',
      '#8655b7',
      '#df6886',
      '#e7e9f3',
    ]) {
      const b = button(
        r,
        color ? '' : '↺',
        () => {
          s.hair = color
          update()
        },
        s.hair === color,
      )
      b.title = color || 'Original'
      b.style.setProperty('--sw', color || '#fff')
    }
    const custom = el('input', '', r)
    custom.type = 'color'
    custom.value = s.hair || '#bc4428'
    custom.title = 'Custom color'
    custom.onchange = () => {
      s.hair = custom.value
      update()
    }
  }
  heading('Headwear')
  if (s.key === 'morshu') {
    const label = el('label', 'Feathered cap', row())
    const toggle = el('input', '', label)
    toggle.type = 'checkbox'
    toggle.id = 'featheredCap'
    toggle.checked = !s.hat && s.featheredCap !== false
    toggle.onchange = () => run(async () => {
      s.featheredCap = toggle.checked
      if (toggle.checked) s.hat = ''
      await headwear(it, catalog.props)
      inspect()
    })
  }
  pick(
    ['none', ...Object.keys(catalog.props).filter((k) => catalog.props[k].hat && canWear(s.key, k))],
    s.hat || 'none',
    (v) =>
      run(async () => {
        s.hat = v === 'none' ? '' : v
        s.fit = [0, 0, 0, 1, 0]
        await headwear(it, catalog.props)
        inspect()
      }),
  ).id = 'headwear'
  visualPicker($('headwear'), it, 'hat', 'Headwear')
  if (s.hat)
    ['Horizontal', 'Height', 'Depth', 'Size', 'Tilt (°)', 'Turn (°)', 'Roll (°)'].forEach((label, k) =>
      field(
        label,
        s.fit[k] ?? 0,
        (v) => {
          s.fit[k] = v
          fit(it)
        },
        k >= 4 ? 1 : 0.01,
        k === 3 ? 0.01 : -180,
        180,
      ),
    )
  if (s.hat)
    button(row(), 'Reset hat fit', () => {
      s.fit = [0, 0, 0, 1, 0]
      fit(it)
      inspect()
      commit()
    })
  if (d.mouth_morph) {
    field(
      'Mouth',
      s.mouth || 0,
      (v) => {
        s.mouth = v
        mouth(it)
      },
      0.05,
      0,
      1,
    )
  }
}
function mouth(it) {
  if (it.settings.key === 'morshu') return merchantDetails(it)
  it.object.traverse((n) => {
    const i = n.morphTargetDictionary?.[it.info.mouth_morph]
    if (i != null) n.morphTargetInfluences[i] = it.settings.mouth || 0
  })
}
const lastPreset = new WeakMap()
function presetPicker(it) {
  heading('8TV pose presets')
  const box = el('select', '<option value="">Choose a pose…</option>', $('inspector'))
  box.id = 'presetPose'
  box.setAttribute('aria-label', '8TV pose presets')
  for (const [group, names] of Object.entries(presets(it))) {
    const section = document.createElement('optgroup')
    section.label = group
    for (const name of names) section.append(new Option(title(name), group + '|' + name))
    box.append(section)
  }
  box.value = lastPreset.get(it) || ''
  visualPicker(box, it, 'pose', '8TV pose presets')
  box.onchange = () => {
    lastPreset.set(it, box.value)
    if (!box.value) return
    applyPreset(it, ...box.value.split('|'))
    commit()
    inspect()
  }
  box.onkeydown = (e) => {
    if (e.key === 'Enter' && box.value) {
      e.preventDefault()
      box.onchange()
    }
  }
}
function inspect() {
  const focused = document.activeElement.matches('#inspector select') ? document.activeElement.id : ''
  const previous = $('inspector').scrollTop
  html('inspector', '')
  syncAxes = () => {}
  const it = active,
    s = it?.settings
  if (!it) {
    html('subject', icon('Map') + '<strong>' + title(mapKey || 'empty studio') + '</strong>')
    heading('Studio lighting')
    field('Ambient', sky.intensity, (v) => (sky.intensity = v), 0.1, 0, 10)
    field('Key light', key.intensity, (v) => (key.intensity = v), 0.1, 0, 10)
    field('Backdrop', bg, (v) => (bg = v))
    button(row(), 'Add a light', () => {
      category = 'lights'
      $('search').value = ''
      library()
    })
    heading('Placement')
    el(
      'p',
      'Click an asset to add it near the camera target, or drag it onto a surface in the viewport.',
    )
    return
  }
  html(
    'subject',
    img(it.info.thumb) +
      `<div class="grow"><strong>${esc(s.label)}</strong><small>${it.bones.length ? it.bones.length + ' bones' : categories[s.group] || 'Camera'}</small></div><button id="copy" title="Duplicate">${icon('Copy')}</button><button id="delete" title="Remove">${icon('Trash2')}</button>`,
  )
  click('copy', duplicate)
  click('delete', remove)
  if (multi()) {
    $('subject').querySelector('strong').textContent = selected.size + ' selected'
    $('subject').querySelector('small').textContent = 'Group transform'
    axes(it)
    return
  }
  if (it.card?.visible) heading('Camera-facing cutout')
  if (it.settings.group === 'actors') {
    const nav = el('nav', '')
    for (const t of it.bones.length && !it.card?.visible
      ? ['Look', 'Pose', 'Transform']
      : ['Look', 'Transform'])
      button(
        nav,
        t,
        () => {
          showTab(t)
          $('inspector').scrollTop = 0
        },
        tab === t,
      )
  }
  if (tab === 'Look') {
    looks(it)
  } else {
    if (tab === 'Pose') {
      if (it.clips) clipControls(it)
      if (it.info.security && !it.info.armed) presetPicker(it)
      else if (!it.clips) presetPicker(it)
      heading('Bone')
      const list = it.bones
        .slice()
        .sort(
          (a, b) =>
            Number(/Thumb|Pinky|Index|Middle|Ring/.test(a.name)) -
              Number(/Thumb|Pinky|Index|Middle|Ring/.test(b.name)) || pretty(a).localeCompare(pretty(b)),
        )
      const sel = pick(
        list.map((b) => b.name),
        joint.name,
        (id) => {
          joint = list.find((b) => b.name === id)
          attach()
          inspect()
        },
      )
      list.forEach((b, i) => (sel.options[i].textContent = pretty(b)))
      sel.id = 'joint'
    }
    if (it.marker)
      button(row(), it === piloted() ? 'Stop piloting' : 'Pilot ' + s.label, () => pilotDevice(it))
    if (it.isCamera)
      field(
        'FOV',
        s.fov,
        (v) => {
          s.fov = v
          updateDeviceView()
        },
        1,
        10,
        170,
      ).id = 'deviceFov'
    if (it.beam)
      field(
        'Density',
        s.density,
        (v) => {
          s.density = v
          lightSettings(it)
        },
        0.05,
        0,
        5,
      )
    if (it.light) {
      heading(title(s.key) + ' light')
      field('Color', s.color, (v) => {
        s.color = v
        lightSettings(it)
      })
      field(
        'Power',
        s.power,
        (v) => {
          s.power = v
          lightSettings(it)
        },
        0.1,
        0,
        5000,
      )
      if (['point', 'spot', 'volumetric'].includes(s.key))
        field(
          'Range',
          s.range,
          (v) => {
            s.range = v
            lightSettings(it)
          },
          0.5,
          0,
          500,
        )
      if (it.light.isSpotLight)
        field(
          'Cone (°)',
          s.cone,
          (v) => {
            s.cone = v
            lightSettings(it)
            updateDeviceView()
          },
          1,
          5,
          85,
        ).id = 'deviceFov'
    }
    axes(it)
    if (tab === 'Pose') {
      heading('Full pose')
      const r = el('div', '', $('inspector'), 'stack')
      for (const label of it.bones.some((b) => boneName(b) === 'Hips')
        ? ['Rest', 'Relax', 'Wave', 'Sit', 'Reach']
        : ['Rest']) {
        const quick = button(r, label, () => {
          for (const [b, d] of it.initial) {
            b.position.copy(d.p)
            b.scale.copy(d.s)
          }
          lastPreset.delete(it)
          pose(it, label)
          commit()
          inspect()
        })
        const t = tile(it.rig || it.settings.key, 'quick|' + label)
        if (t) quick.prepend(t)
      }
    }
  }
  if (focused) $(focused)?.focus({ preventScroll: true })
  $('inspector').scrollTop = previous
}

let recoveryId = 'auto:' + T.MathUtils.generateUUID(),
  revision = 0,
  initialized = false,
  lastDraft = ''
const status = (msg) => ($('state').textContent = msg)
function storageError() {
  status('Not saved')
  toast('Browser storage is full or unavailable. Free space or allow site data.', 6500)
}
function autosave(data = snapshot()) {
  if (!initialized || busy || lastDraft === data) return
  const tag = ++revision
  lastDraft = data
  status('Saving…')
  writeSession(recoveryId, $('name').value.trim() || 'Untitled', data)
    .then(() => {
      if (tag === revision) status('Autosaved')
    })
    .catch(() => {
      if (tag === revision) {
        lastDraft = ''
        storageError()
      }
    })
}
async function save() {
  if (busy) return toast('Wait for the current operation to finish.')
  animation.pause()
  const name = $('name').value.trim() || 'Untitled'
  $('name').value = name
  animation.record()
  const data = snapshot()
  autosave(data)
  const tag = ++revision
  status('Saving…')
  try {
    await writeSession('save:' + name, name, data)
    if (tag === revision) status('Saved in this browser')
    toast('Saved ' + name)
  } catch {
    lastDraft = ''
    storageError()
  }
}
function newDraft() {
  recoveryId = 'auto:' + T.MathUtils.generateUUID()
  lastDraft = ''
  revision++
}
async function open() {
  if (busy) return
  animation.pause()
  try {
    const [saves, recent] = await Promise.all([named(), drafts()])
    dialog(
      'Open scene',
      saves.length || recent.length ? '' : '<p>No scenes saved in this browser yet.</p>',
    )
    const box = modal.querySelector('article')
    for (const [label, rows] of [
      ['Saved sessions', saves],
      ['Recent autosaves', recent],
    ]) {
      if (rows.length) el('h3', label, box)
      for (const item of rows) {
        const r = el('div', '', box, 'row session-row')
        const load = button(r, esc(item.name), async () => {
          modal.close()
          const previous = snapshot()
          try {
            await restore(item.data)
            newDraft()
            if (item.id.startsWith('auto:')) recoveryId = item.id
            commit()
            autosave()
            toast('Opened ' + item.name)
          } catch {
            await restore(previous)
            toast('Could not open this session. Your scene was kept.')
          }
        })
        if (item.modified) el('small', esc(new Date(item.modified).toLocaleString()), load)
        const trash = button(r, icon('Trash2'), async () => {
          if (
            confirm('Delete this ' + (item.id.startsWith('auto:') ? 'autosave' : 'named session') + '?')
          ) {
            try {
              await deleteSession(item)
              await open()
            } catch {
              storageError()
            }
          }
        })
        trash.title = 'Delete ' + item.name
      }
    }
  } catch {
    storageError()
  }
}
async function setupNewsroom() {
  transform.detach()
  animation.load()
  filters.load()
  for (const item of [...items]) dropItem(item)
  seasons = {}
  sky.intensity = 1.8
  key.intensity = 1.65
  bg = '#bcc9ee'
  mode = 'select'
  space = 'local'
  clean = grid.visible = false
  $('grid').classList.remove('on')
  $('timeline').open = desktopTimeline = false
  category = 'actors'
  $('search').value = ''
  await setMap('newsroom_desk')
  const first = await make('actors', 'vivian', { face: 'Smile' })
  first.root.position.set(0, 0, 2.2)
  pose(first, 'Wave')
  select(first)
  library()
  $('assets').scrollTop = 0
}

async function startSession() {
  let latest,
    unavailable = false
  try {
    latest = (await drafts())[0]
  } catch {
    unavailable = true
  }
  if (latest) {
    try {
      await restore(latest.data)
      recoveryId = latest.id
      lastDraft = snapshot()
      status('Restored autosave')
      toast('Resumed ' + latest.name)
    } catch {
      latest = null
      toast('Could not resume the last scene. Check Open for earlier saves.', 6000)
    }
  }
  if (!latest) {
    await setupNewsroom()
    if ($('toast').textContent === 'Preparing the studio…') toast('')
  }
  commit()
  initialized = true
  if (!lastDraft) lastDraft = snapshot()
  if (latest) status('Restored autosave')
  else status(unavailable ? 'Storage unavailable' : 'Local workspace')
}

function flushDraft() {
  if (!initialized || busy || exportingMovie) return
  animation.pause()
  animation.record()
  autosave()
}
window.addEventListener('pagehide', flushDraft)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushDraft()
})
click('save', save)
click('open', open)
click('new', () =>
  run(async () => {
    newDraft()
    const base = $('name').defaultValue
    const taken = new Set((await named().catch(() => [])).map((save) => save.name))
    let name = base
    for (let i = 2; taken.has(name); i++) name = base.replace(/ 01$/, '') + ' ' + String(i).padStart(2, '0')
    $('name').value = name
    await setupNewsroom()
    layout()
  }),
)
click('undo', () => step(-1))
click('redo', () => step(1))
click('focus', () => {
  focus()
  commit()
})
click('resetcam', () => {
  resetCam()
  $('views').value = '-1'
  commit()
})
click('environment', () => select(null))
click('grid', () => {
  grid.visible = !grid.visible
  $('grid').classList.toggle('on', grid.visible)
  clean = false
  attach()
})
click('clean', () => {
  clean = !clean
  attach()
})
click('expand', () => document.body.classList.toggle('large'))
$('fov').oninput = (e) => {
  camera.fov = +e.target.value
  camera.updateProjectionMatrix()
  remember()
  $('degrees').textContent = camera.fov + '°'
  redraw()
}
$('fov').onchange = commit
$('name').onchange = commit
click('models', async () => {
  if (busy) return toast('Wait for the scene to finish loading.')
  const { modelDialog } = await import('./model-export.js')
  modelDialog({ dialog, map, mapName: title(mapKey || ''), items, active, name: $('name').value })
})
click('export', () => {
  if (work) swapCamera()
  imageDialog({ draw: filters.draw, dialog, scene, camera, renderer, guides, redraw, resize, bg, name: $('name').value })
})
click('help', () =>
  dialog(
    'Controls',
    `<p><b>Touch</b> Tap to select. Drag to orbit, pinch to zoom or slide two fingers to pan. Camera locks out editing while you navigate. Multi toggles selection. Tap Actions for clipboard and selection tools. Tap Edit for the inspector.</p><p>Drag a library card onto a surface, or click to add near the camera. Click a model or a scene row to select it. Select the map to edit ambient and key lighting.</p>
<p>Drag down Scene rows or across empty space in the key lane to select a range. Shift-drag from a diamond, camera or light. Ctrl-drag adds to the selection. On touch, enable Multi to select rows.</p><p><b>Shift-click</b> adds objects in the viewport or selects a range of layers or keys. <b>Ctrl-click</b> toggles one. Right-click for actions. Ctrl+A selects all. Ctrl+C, Ctrl+X and Ctrl+V copy, cut and paste objects or focused timeline keys. Esc clears the object selection.</p>
<p><b>B</b> opens Pose. Pick a gold joint or choose a bone. Drag a point to rotate directly. <b>G</b> moves, <b>E</b> rotates and <b>R</b> scales. Drag a colored axis or ring. Scale is local. Length changes the distance to child joints without widening the limb. Numeric values are local, with bone rotations relative to rest.</p>
<p><b>Q</b> selects the whole object. <b>F</b> frames it. <b>H</b> hides the guides. Use Shift while dragging to snap. Left-drag looks around. WASD flies, Z goes up and X goes down. Shift speeds up and Ctrl slows travel during mouse look. Alt-drag orbits, right-drag pans and the wheel dollies. Hold left mouse while scrolling to change FOV. Hold Ctrl to reveal bone points on the selected actor. V switches between Work and Shot cameras. Image export returns to Shot.</p>
<p><b>Cameras</b> Use + Camera to copy your view or drag it onto the set. Drag a light from Lights to aim it. Drop an existing camera or light from Scene onto the viewport to pilot it. V returns from a light. Pick a camera beside FOV to cut to that view with Auto key.</p><p>Open Timeline to start Auto key. Edits update selected keys or create a key at the playhead. Previous key edits the last key at or before the playhead. Manual records only with K or Key. Use Work to inspect a shot without keying camera moves. Interpolate blends keys or holds each pose when off. Left/right arrows step frames. Space plays or pauses from the viewport.</p><p>Ctrl+S saves a named browser session. Autosave keeps five recent sessions in Open and resumes the latest on startup. Change the title to save a copy. Ctrl+D duplicates, Delete removes, Ctrl+Z undoes and Ctrl+Y redoes. Saves stay in this browser on this address.</p>`,
  ),
)
function snap(on) {
  transform.setTranslationSnap(on ? 0.05 : null)
  transform.setRotationSnap(on ? rad(15) : null)
  transform.setScaleSnap(on ? 0.1 : null)
}
window.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') {
    snap(false)
    fast = false
  }
  if (e.key === 'Control') {
    slow = false
    revealBones(false)
  }
  if (movement.delete(e.key.toLowerCase()) && !movement.size) commit()
})
window.addEventListener('blur', () => {
  stopTravel()
  slow = false
  revealBones(false)
  if (looking) stopLook({ pointerId: looking.id })
  if (pinDrag) endPin({ pointerId: pinDrag.id })
})
document.addEventListener('visibilitychange', stopTravel)
document.addEventListener('focusin', (e) => {
  if (e.target.matches('input,select,textarea')) stopTravel()
})
window.addEventListener('blur', () => snap(false))
window.addEventListener('keydown', (e) => {
  const shortcut = e.key.toLowerCase()
  if ((e.ctrlKey || e.metaKey) && !e.altKey && ['s', 'y', 'z'].includes(shortcut)) {
    const text = e.target.matches('textarea,input:not([type=range],[type=checkbox]),[contenteditable]')
    if (shortcut !== 's' && (text || document.querySelector('dialog[open]'))) return
    e.preventDefault()
    if (e.repeat || document.querySelector('dialog[open]') || busy || transform.dragging || pinDrag)
      return
    if (shortcut === 's') {
      if (text) e.target.blur()
      save()
    } else step(shortcut === 'y' || e.shiftKey ? 1 : -1)
    return
  }
  if (
    !modal.open &&
    !busy &&
    e.target.closest('#timeline') &&
    !e.target.matches('input[type=number],select')
  ) {
    if (e.key.toLowerCase() === 'k' || (e.key === ' ' && !e.target.matches('input[type=checkbox]'))) {
      e.preventDefault()
      if (!e.repeat) e.key === ' ' ? animation.play() : animation.key()
      return
    }
  }
  if (
    (e.ctrlKey || e.metaKey) &&
    ['a', 'c', 'x', 'v', 'd'].includes(e.key.toLowerCase()) &&
    !modal.open &&
    !busy &&
    !pinDrag &&
    !transform.dragging &&
    !e.target.matches('input:not([type=range],[type=checkbox]),textarea,[contenteditable]')
  ) {
    e.preventDefault()
    if (!e.repeat)
      ({
        a: selectAll,
        c: () => copySelection(),
        x: () => copySelection(true),
        v: () => paste(),
        d: duplicate,
      })[e.key.toLowerCase()]()
    return
  }
  if (e.key === 'Shift' && (pinDrag || transform.dragging)) snap(true)
  if (
    modal.open ||
    /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) ||
    busy ||
    pinDrag ||
    transform.dragging
  )
    return
  const k = e.key.toLowerCase()
  if (k === 'shift') snap(true)
  const cmd = e.ctrlKey || e.metaKey
  fast = e.shiftKey
  if (k === 'control') {
    slow = true
    if (!looking && !movement.size) revealBones(true)
  }
  if ((!cmd || (looking && !e.metaKey)) && !e.altKey && ['w', 'a', 's', 'd', 'z', 'x'].includes(k)) {
    movement.add(k)
    e.preventDefault()
    return
  }
  const action = cmd
    ? { o: open }[k]
    : {
        k: () => animation.key(),
        ' ': () => {
          if (!e.repeat) animation.play()
        },
        arrowleft: () => animation.step(-1),
        arrowright: () => animation.step(1),
        v: swapCamera,
        b: () => $('bones').click(),
        f: () => $('focus').click(),
        h: () => $('clean').click(),
        delete: remove,
        q: () => tool('select'),
        g: () => tool('translate'),
        e: () => tool('rotate'),
        r: () => tool('scale'),
        escape: () => (active ? select(null) : document.body.classList.remove('large')),
      }[k]
  if (action) {
    e.preventDefault()
    if (cmd && e.repeat) return
    action()
  }
})
library()
await startSession()
layout()
