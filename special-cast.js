import { canWear } from './models.js'

const cacheName = 'poser-local-cast-v1'
const cacheKey = (id) => new URL('./local-cast/' + id + '.glb', location.href).href
export const credit =
  '<a href="https://sketchfab.com/3d-models/maxwell-the-cat-dingus-2ca7f3c1957847d6a145fc35de9046b0" target="_blank" rel="noopener noreferrer">Maxwell the cat (Dingus)</a> by bean (alwayshasbean) · CC Attribution · VotV conversion, rescaled.'
export const flyLabels = {}
const basics = { looks: { original: {} }, panels: {}, presets: {}, height_m: 1, source_height_m: 1 }
export async function setupCast(catalog) {
  const { actors, props } = catalog
  const cast = await (await fetch('./library/actors/flyleno.json')).json()
  for (const [id, meta] of Object.entries(cast)) {
    actors[id] = { ...basics, ...meta, fly: true }
    flyLabels[id] = meta.label
    delete props[id]
  }
  delete props.flyleno_orig_crowd
  const pillow = props.syobon_pillow
  actors.syobon = { ...basics, ...pillow, height_m: 0.29, source_height_m: 0.29, static: true }
  delete props.syobon_pillow
  delete props.syobon_pillow_santa
  actors.maxwell = { ...basics, static: true, thumb: 'actors/maxwell/thumb.webp' }
  const n = actors.nimpini
  actors.nimpini = {
    ...basics, ...n, height_m: 1.4, source_height_m: 1.3,
    file: 'actors/nimpini/model.glb', thumb: 'actors/nimpini/thumb.webp',
  }
  for (const id of ['maxwell']) {
    if (window.caches) {
      try {
        const hit = await (await caches.open(cacheName)).match(cacheKey(id))
        if (hit) actors[id].file = URL.createObjectURL(await hit.blob())
      } catch {
        /* A restricted browser may have no persistent storage. */
      }
    }
  }
}
export async function chooseModel(info, id) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.glb'
  const file = await new Promise((resolve) => {
    input.onchange = () => resolve(input.files[0])
    input.oncancel = () => resolve()
    input.click()
  })
  if (!file) return false
  if (file.size > 16000000) throw Error('Choose a GLB under 16 MB.')
  const bytes = await file.arrayBuffer()
  const header = new DataView(bytes)
  if (header.getUint32(0, true) !== 0x46546c67) throw Error('Choose a binary glTF model.')
  const data = JSON.parse(
    new TextDecoder().decode(new Uint8Array(bytes, 20, header.getUint32(12, true))),
  )
  if ([...data.buffers, ...(data.images || [])].some((x) => x.uri))
    throw Error('Choose a self-contained GLB.')
  if (id === 'maxwell' && data.skins?.length) throw Error('Choose the static Maxwell model.')
  const url = URL.createObjectURL(file)
  info.file = url
  try {
    await (await caches.open(cacheName)).put(cacheKey(id), new Response(file))
  } catch {
    /* Session-only import. */
  }
  return true
}
export function migrate(data) {
  const convert = (s) => {
    if (!canWear(s.key, s.hat)) s.hat = ''
    if (s.key === 'flyleno_orig_crowd') s.key = 'flyleno_orig_audience'
    if (s.group === 'props' && flyLabels[s.key]) {
      s.group = 'actors'
      s.look = 'original'
      s.label = flyLabels[s.key]
    }
    if (s.key === 'syobon_pillow' || s.key === 'syobon_pillow_santa') {
      if (s.key.endsWith('_santa')) s.hat = 'santa_hat'
      Object.assign(s, { group: 'actors', key: 'syobon', label: 'Syobon' })
    }
    if (s.key === 'nimpini') s.cardboard ??= true
  }
  for (const it of data.items) convert(it.settings)
  for (const key of Object.values(data.animation?.keys || {}))
    for (const it of Object.values(key.items)) convert(it.settings)
}
const names = [
  'Pelvis',
  'Left thigh',
  'Left shin',
  'Left foot',
  'Right thigh',
  'Right shin',
  'Right foot',
  'Torso',
  'Left shoulder',
  'Left elbow',
  'Left hand',
  'Right shoulder',
  'Right elbow',
  'Right hand',
  'Head',
  'Head detail 1',
  'Head detail 2',
]
export function dress(it) {
  const obj = it.object
  for (const b of it.bones) b.userData.control = names[Number(b.name.slice(4))]
  it.clips = obj.animations.map((clip) => ({
    name: clip.name,
    duration: clip.duration,
    tracks: clip.tracks.map((track) => {
      const [name, field] = track.name.split('.')
      const bone = obj.getObjectByName(name)
      const sample = track.createInterpolant()
      return (t) => bone[field].fromArray(sample.evaluate(t))
    }),
  }))
}
export function applyClip(clip, seconds) {
  for (const fn of clip.tracks) fn(seconds)
}
export function syncCard(it) {
  if (!it.card) return
  it.card.visible = !!it.settings.cardboard || !it.info.file || it.card === it.object
  if (it.object !== it.card) it.object.visible = !it.card.visible
}
