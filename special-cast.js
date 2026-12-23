import { canWear } from './models.js'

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
  actors.maxwell = {
    ...basics, static: true,
    file: 'actors/maxwell/model.glb', thumb: 'actors/maxwell/thumb.webp',
  }
  const n = actors.nimpini
  actors.nimpini = {
    ...basics, ...n, height_m: 1.4, source_height_m: 1.3,
    file: 'actors/nimpini/model.glb', thumb: 'actors/nimpini/thumb.webp',
  }
}
export function migrate(data) {
  const convert = (s) => {
    if (s.key === 'camdroid_combat' || s.key === 'camdroid_classic') {
      if (['Camdroid (Open Fortress)', 'Camdroid (Combat)', 'Camdroid Combat', 'Camdroid Classic'].includes(s.label)) s.label = 'Camdroid'
      s.key = 'camdroid'
      s.combat = true
    }
    if (s.key === 'merc_blu' || (s.key === 'jasongrant' && s.look === 'merc_blu')) {
      if (s.key === 'merc_blu') s.label = 'Jason Grant'
      s.key = 'jasongrant'
      s.look = 'blue'
    }
    if (s.key === 'jasongrant' && s.look === 'red') s.look = 'original'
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
  'Neck',
  'Head',
  'Head detail',
]
export function dress(it) {
  const obj = it.object
  it.wizardHat = obj.getObjectByName('WizardHat')
  for (const b of it.bones) b.userData.control = names[Number(b.name.slice(4))]
  bindClips(it)
}
export function bindClips(it) {
  const obj = it.object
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
