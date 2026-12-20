import { Quaternion } from 'three'

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// Apply only edited channels to another key. Relative transforms keep the
// spacing and rotations of the other poses in a multi-key selection.
function transform(out, a, b, offset) {
  for (const i of [0, 1, 2, 7, 8, 9]) {
    if (a[i] === b[i]) continue
    if (!offset) out[i] = b[i]
    else if (i >= 7 && a[i] !== 0) out[i] *= b[i] / a[i]
    else out[i] += b[i] - a[i]
  }
  if (!same(a.slice(3, 7), b.slice(3, 7))) {
    const q = new Quaternion().fromArray(b, 3)
    if (offset)
      q.multiply(new Quaternion().fromArray(a, 3).invert())
        .multiply(new Quaternion().fromArray(out, 3))
        .normalize()
    q.toArray(out, 3)
  }
}
function fields(out, a, b) {
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (same(a[k], b[k])) continue
    if (!(k in b)) delete out[k]
    else if (
      a[k] &&
      b[k] &&
      out[k] &&
      typeof b[k] === 'object' &&
      typeof a[k] === 'object' &&
      typeof out[k] === 'object' &&
      !Array.isArray(b[k])
    )
      fields(out[k], a[k], b[k])
    else out[k] = structuredClone(b[k])
  }
}
export function applyEdits(key, before, after, offset, rest) {
  for (const k of ['shotId', 'sky', 'key', 'bg']) if (before[k] !== after[k]) key[k] = after[k]
  for (const i of [0, 1]) {
    for (let j = 0; j < 3; j++) {
      const delta = after.cam[i][j] - before.cam[i][j]
      if (delta) key.cam[i][j] = offset ? key.cam[i][j] + delta : after.cam[i][j]
    }
  }
  if (before.cam[2] !== after.cam[2]) key.cam[2] = after.cam[2]
  for (const [id, to] of Object.entries(after.items)) {
    const from = before.items[id],
      dst = key.items[id]
    if (same(from, to)) continue
    if (!from || !dst) {
      key.items[id] = structuredClone(to)
      continue
    }
    if (to.visible !== from.visible) dst.visible = to.visible
    fields(dst.settings, from.settings, to.settings)
    transform(dst.transform, from.transform, to.transform, offset)
    for (const name of new Set([...Object.keys(from.bones), ...Object.keys(to.bones)])) {
      if (same(from.bones[name], to.bones[name])) continue
      const neutral = rest(id, name)
      if (!neutral) continue
      const value = dst.bones[name] ?? neutral.slice()
      transform(value, from.bones[name] ?? neutral, to.bones[name] ?? neutral, offset)
      if (same(value, neutral)) delete dst.bones[name]
      else dst.bones[name] = value
    }
  }
}
