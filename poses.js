import * as T from 'three'
import { bone, boneName, pose } from './models.js'

const [data, clips] = await Promise.all(
  ['poses', 'clips'].map(async (key) => (await fetch('./library/' + key + '.json')).json()),
)
const Q = T.Quaternion,
  V = T.Vector3,
  rad = T.MathUtils.degToRad
const { POSES, SEAT_ARMS, POSTURES, GESTURES } = data
const both = (part, x, y = 0, z = 0) => [
  ['Left' + part, x, y, z],
  ['Right' + part, x, -y, -z],
]
const crouch = [...both('UpLeg', -40), ...both('Leg', 50), ['Spine', 18]]
const overhead = both('Arm', -12, 0, 144)
// Character beats specified as prose in body.json. Each recipe starts from a
// source gesture, posture or stance, then adds character-space rotations.
const special = {
  eye_roll: ['stand', ['Head', -10, 0, 6]],
  sigh: ['stand', ['Spine1', 4], ...both('Shoulder', 0, 0, -10)],
  head_desk: ['desk_neutral', ['Spine', 42], ['Spine1', 25], ['Neck', 20]],
  lean_in_conspiracy: ['desk_neutral', ['Spine', 20], ['Head', -10]],
  item_get: ['stand', ...overhead, ...both('ForeArm', -20)],
  chin_think: ['chin_in_hand'],
  cool_crack: ['arms_crossed', ['Head', -12]],
  lift_overhead: ['stand', ...both('Arm', 0, 0, 128), ...both('ForeArm', -18, 0, 30)],
  hmph_turn: ['arms_crossed', ['Spine', 0, 30], ['Head', 0, 20]],
  happy_hop: ['cute', ...both('Leg', 26)],
  text_beat: ['nod'],
  booyah: ['fist', ['RightArm', 0, 0, -65]],
  cmon: ['plead', ['Spine', 10]],
  superjump_land: ['stand', ...crouch, ['RightUpLeg', -35], ['LeftLeg', 65]],
  bleep_rant: ['angry_shake', ...both('Arm', 0, 0, 65)],
  sulk: ['gloom', ['Spine', 14]],
  long_point: ['point', ['Spine', 8]],
  orangstand: ['stand', ...overhead, ['Hips', 180], ...both('UpLeg', 0, 0, 16)],
  interrogate: ['point', ['Spine', 25]],
  hood_pull: ['stand', ...both('Arm', -75)],
  sunglasses_adjust: ['nervous_scratch', ['Head', 9]],
  hop: ['stand', ...crouch],
  box_startle: ['stand', ...both('Arm', 0, 0, 88)],
  die: ['stand', ['Hips', -89]],
  bad_at_games: ['gamepad', ['Spine', 0, 0, 15]],
  wrist_tap: ['gamepad', ['Head', 23], ['RightForeArm', 0, 20]],
  stare: ['stand', ['Head', 5]],
  ehehe: ['nervous_scratch'],
  bow_flourish: ['present', ['Spine', 22]],
  polite_bow: ['stand', ['Spine', 25], ['Neck', 8]],
  knuckle_crack: ['plead', ['Head', 10]],
  glasses_push: ['nervous_scratch', ['RightForeArm', 0, -10]],
  undercut: ['stand', ['Head', 0, 32]],
  grumble_shrug: ['shrug', ['Head', 0, 15]],
  place_sign: ['point', ...crouch, ['RightArm', 38]],
  head_shake: ['head_shake'],
  finger_guns: ['point', ['LeftArm', 0, -78, 72], ['LeftForeArm', 12, -8]],
  taunts: ['proud'],
  celebrate: ['stand', ...both('Arm', 0, 0, 120)],
  flinch: ['shock'],
  stunned: ['dazed'],
  knocked_out: ['stand', ['Hips', -90], ...both('Arm', 0, 0, 30)],
  wander_in_out: ['stand', ['LeftUpLeg', -18], ['RightUpLeg', 18]],
  sit_and_watch: ['sit', ...both('Leg', -88), ['Head', -8]],
  GB_wave: ['rest', ['body', 0, 0, 12], ['bow', 0, 0, 20]],
  GB_sit: ['rest', ['body', -16]],
  tough_flex: ['rest', ['body', -8], ['bow', 0, 0, -12]],
  tetris_dance: ['rest', ['body', 8, 15, -16]],
}
const robot = {
  reset: [0, 0, 0, 0],
  serve_coffee: [0.02, 1, 0, 6],
  gyro_spin: [0.015, 1, 34, 12],
  stack_up: [0.045, 1, -28, 0],
  carry_gb: [0.03, 0.8, 0, -6],
  zapper_party: [0.045, 1, 25, 5],
  a_winner_is_you: [0.045, 0, 0, -10],
  pinch: [0, 1, 0, 0],
  wave: [0.045, 1, 0, 0],
  head_shake: [0, 0, 17, 0],
  party: [0.045, 0, -34, 0],
  nod: [0, 0, 0, 10],
}
export function presets(it) {
  const key = it.settings.key,
    id = it.rig === 'fcr' ? 'fcr' : key
  if (it.info?.armed) return { 'Combat clips': it.clips.map(c => c.name) }
  const groups = {}
  const add = (group, names) => {
    if (names.length) groups[group] = names
  }
  if (it.info?.poses) return { 'Fly Leno': Object.keys(it.info.poses) }
  if (key === 'kybo_rin') return { 'Fly Leno': ['standby', 'brandish'] }
  add('Authored', Object.keys(data.local[id] || {}))
  add(
    'Character · adapted',
    (data.specials[id] || []).filter((n) => special[n] || robot[n]),
  )
  if (key === 'greyleno') add('Recorded', Object.keys(data.recorded))
  if (key === 'rob') add('Robot', ['pinch', 'wave', 'head_shake', 'party', 'nod'])
  if (bone(it, 'Hips')) {
    const remap = data.remap[key] || {}
    add('Stance', key === 'nick' ? ['stand'] : ['stand', 'cower'])
    if (key !== 'gondola') {
      add('Seated', Object.keys(SEAT_ARMS))
      add('Desk', Object.keys(POSTURES))
    }
    add(
      'Gesture',
      Object.keys(GESTURES).filter(
        (n) => !remap[n] && (key !== 'gondola' || ['nod', 'head_shake', 'head_tilt'].includes(n)),
      ),
    )
    if (!data.armOut[key] && key !== 'gondola') add('Clip midpoint', Object.keys(clips))
  }
  return groups
}

function reset(it) {
  for (const [b, initial] of it.initial) {
    b.position.copy(initial.p)
    b.scale.copy(initial.s)
  }
  pose(it, 'Rest')
}
function robotPose(it, [lift, pinch, spin, tilt]) {
  const turn = (name, axis, degrees) =>
    bone(it, name).quaternion.premultiply(new Q().setFromAxisAngle(axis, rad(degrees)))
  const up = new V(0, 1, 0)
  bone(it, 'rob_lift').position.y += lift
  turn('rob_spin', up, spin)
  turn('rob_head', new V(1, 0, 0), -tilt)
  for (const [side, sign] of [
    ['L', -1],
    ['R', 1],
  ]) {
    const arm = bone(it, 'rob_arm_' + side)
    turn(
      'rob_hand_' + side,
      up.clone().applyQuaternion(arm.quaternion.clone().invert()),
      sign * 6 * pinch,
    )
    turn(arm.name, up, sign * (25 + 23 * pinch))
  }
}
function rotations(group, name) {
  if (group === 'Seated') return [...POSES.sit, ...SEAT_ARMS[name]]
  if (group === 'Desk') return [...POSES.sit, ...POSTURES[name]]
  if (group === 'Gesture') {
    const { pose, osc = [] } = GESTURES[name]
    const actions = pose.length ? pose : osc
    return [...POSES.stand.filter(([b]) => !actions.some((a) => a[0] === b)), ...actions]
  }
  return POSES[name] || []
}
export function applyPreset(it, group, name) {
  reset(it)
  if (group === 'Combat clips') {
    const clip = it.clips.find(c => c.name === name)
    for (const sample of clip.tracks) sample(clip.duration * .5)
    return
  }
  const key = it.settings.key
  if (it.info?.poses) {
    for (const [id, angles] of Object.entries(it.info.poses[name] || {}))
      bone(it, id).quaternion.multiply(new Q().setFromEuler(new T.Euler(...angles)))
    return
  }
  if (key === 'kybo_rin') {
    // Fly Leno's KyboRin.brandish at its two endpoints.
    const k = name === 'brandish' ? 1 : 0
    bone(it, 'RightArm').rotation.set(-2.1 * k, 0, -0.3 * k)
    bone(it, 'LeftArm').rotation.set(-0.6 * k, 0, 0.4 * k)
    bone(it, 'Saber').rotation.x = Math.PI - 1.2 + 0.9 * k
    return
  }
  if (key === 'rob') return robotPose(it, robot[name])
  if (group === 'Authored') {
    for (const [id, [w, x, y, z]] of Object.entries(data.local[key][name])) {
      bone(it, id.replace('mixamorig:', ''))?.quaternion.multiply(new Q(x, y, z, w).normalize())
    }
    return
  }
  if (group === 'Recorded') {
    for (const [id, q] of Object.entries(data.recorded[name]))
      bone(it, id)?.quaternion.fromArray(q).normalize()
    return
  }
  const deltas = new Map()
  const add = (id, axis, degrees) => {
    if (data.armOut[key] && /^(Left|Right)Arm$/.test(id) && !axis[2]) return
    const q = new Q().setFromAxisAngle(new V(...axis).normalize(), rad(degrees))
    deltas.set(id, q.multiply(deltas.get(id) || new Q()))
  }
  if (group === 'Clip midpoint') {
    for (const [id, q] of Object.entries(clips[name])) deltas.set(id, new Q().fromArray(q).normalize())
  } else {
    let extra = []
    if (group === 'Character · adapted') {
      ;[name, ...extra] = special[name]
      group = POSTURES[name] && name !== 'gamepad' ? 'Desk' : GESTURES[name] ? 'Gesture' : 'Stance'
    }
    for (const e of name === 'gamepad' && group === 'Stance' ? POSTURES.gamepad : rotations(group, name))
      add(...e)
    for (const [id, x = 0, y = 0, z = 0] of extra) {
      if (x) add(id, [1, 0, 0], x)
      if (y) add(id, [0, 1, 0], y)
      if (z) add(id, [0, 0, 1], z)
    }
    if (data.armOut[key]) {
      add('LeftArm', [0, 0, 1], data.armOut[key])
      add('RightArm', [0, 0, 1], -data.armOut[key])
    }
  }
  // Work in character coordinates. The root transform is deliberately excluded.
  function visit(node, parentRest, parentPose) {
    const rest = parentRest.clone().multiply(node.quaternion)
    const posed = parentPose.clone().multiply(node.quaternion)
    const delta = node.isBone && it.rest.has(node) && deltas.get(boneName(node))
    if (delta) {
      if (group === 'Clip midpoint') posed.copy(rest)
      posed.premultiply(delta)
      node.quaternion.copy(parentPose).invert().multiply(posed).normalize()
    }
    for (const child of node.children) visit(child, rest, posed)
  }
  visit(it.object, new Q(), new Q())
}
