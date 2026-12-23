// Bone transforms are serialized by the poser. Keep the matching face, grip and ruby
// sample in settings so a restored key doesn't overwrite hand-edited bone transforms.
export function bindMerchant(it) {
  const actor = it.object
  it.clips = actor.animations.map(({ name, duration, tracks }) => {
    const pose = [], details = []
    for (const track of tracks) {
      const [target, field] = track.name.split('.')
      const obj = actor.getObjectByName(target)
      const curve = track.createInterpolant()
      const list = obj.isBone ? pose : details
      list.push(t => {
        const values = curve.evaluate(t)
        if (field === 'morphTargetInfluences') values.forEach((v, i) => { obj[field][i] = v })
        else obj[field].fromArray(values)
      })
    }
    return { name, duration, details, tracks: [...pose, t => {
      Object.assign(it.settings, { performance: name, sampleTime: t, face: '' })
      merchantDetails(it)
    }] }
  })
  const s = it.settings
  if (!s.performance) {
    const clip = it.clips.find(c => c.name === 'Wait')
    clip.tracks.forEach(run => run(0))
  }
  merchantDetails(it)
}

export function merchantDetails(it) {
  const s = it.settings
  const clip = it.clips.find(c => c.name === s.performance)
  it.lastClip = clip.name
  it.lastTime = Math.round(1000 * s.sampleTime / clip.duration)
  for (const run of clip.details) run(s.sampleTime)
  const preset = it.info.presets[s.face]
  if (!preset) return
  it.object.traverse(obj => {
    const keys = obj.morphTargetDictionary
    if (keys?.Smile == null) return
    for (const [name, i] of Object.entries(keys)) obj.morphTargetInfluences[i] = preset[name] || 0
  })
}
