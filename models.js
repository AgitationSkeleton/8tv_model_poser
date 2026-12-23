import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

const cache = new Map(),
  loader = new GLTFLoader(),
  images = new T.TextureLoader()
const base = './library/'
function cached(key, fn) {
  if (!cache.has(key))
    cache.set(
      key,
      fn().catch((e) => {
        cache.delete(key)
        throw e
      }),
    )
  return cache.get(key)
}
export const texture = (path) =>
  cached(path, async () => {
    const tex = await images.loadAsync(base + path)
    tex.flipY = false
    tex.colorSpace = T.SRGBColorSpace
    return tex
  })
export async function billboard(info) {
  const map = await texture(info.sprite)
  map.flipY = true
  map.magFilter = map.minFilter = T.NearestFilter
  const h = info.height_m
  const geometry = new T.PlaneGeometry((h * map.image.width) / map.image.height, h)
  geometry.translate(0, h / 2, 0)
  return new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      map,
      side: T.DoubleSide,
      alphaTest: 0.5,
      toneMapped: false,
    }),
  )
}
// The onboarded mesh combines the cap and trousers in one green primitive.
// Split it once in the loader cache, preserving all bind-space skin attributes.
function splitMerchantCap(root) {
  let green
  root.traverse(n => {
    if (!n.isSkinnedMesh) return
    if (n.material.name === '135728') green = n
    if (['78388c', 'b55bdf'].includes(n.material.name)) n.userData.merchantCap = true
  })
  if (!green) return
  const source = green.geometry
  const head = green.skeleton.bones.findIndex(b => b.name === 'mixamorigHead')
  const onHead = i => source.attributes.skinIndex.getX(i) === head
  const indices = Array.from(source.index.array)
  const cap = indices.filter(onHead), legs = indices.filter(i => !onHead(i))
  if (!cap.length || !legs.length) return
  function part(indices) {
    const geometry = new T.BufferGeometry()
    const vertices = [...new Set(indices)]
    const remap = new Map(vertices.map((v, i) => [v, i]))
    for (const [name, attr] of Object.entries(source.attributes)) {
      const size = attr.itemSize
      const data = new attr.array.constructor(vertices.length * size)
      vertices.forEach((v, i) => data.set(attr.array.subarray(v * size, (v + 1) * size), i * size))
      geometry.setAttribute(name, new T.BufferAttribute(data, size, attr.normalized))
    }
    geometry.setIndex(indices.map(i => remap.get(i)))
    return geometry
  }
  const hat = green.clone()
  hat.geometry = part(cap)
  hat.name = 'FeatheredCap'
  hat.userData.merchantCap = true
  green.geometry = part(legs)
  green.parent.add(hat)
}

export async function model(file) {
  const original = await cached(file, async () => {
    const loaded = await loader.loadAsync(/^(blob:|https?:|data:)/.test(file) ? file : base + file)
    if (file === 'actors/morshu/model.glb') splitMerchantCap(loaded.scene)
    loaded.scene.animations = loaded.animations
    return loaded.scene
  })
  const scene = clone(original)
  scene.animations = original.animations
  scene.traverse((o) => {
    if (o.isLight) o.visible = false
    if (!o.isMesh) return
    o.frustumCulled = false
    const make = (m) => {
      const mat = m.clone()
      if (mat.isMeshStandardMaterial) {
        mat.metalness = Math.min(0.25, mat.metalness)
        mat.roughness = Math.max(0.5, mat.roughness)
      }
      return mat
    }
    o.material = Array.isArray(o.material) ? o.material.map(make) : make(o.material)
  })
  return scene
}
export function disposeTree(tree) {
  tree.traverse((o) => {
    for (const m of [o.material].flat())
      if (m) {
        if (m.map?.userData.owned) m.map.dispose()
        m.dispose()
      }
    if (o.isSkinnedMesh) o.skeleton.dispose()
  })
  tree.removeFromParent()
}
const pixels = new WeakMap()
async function sample(path) {
  const { image } = await texture(path)
  if (!pixels.has(image)) {
    const cv = document.createElement('canvas')
    cv.width = image.width
    cv.height = image.height
    const ctx = cv.getContext('2d')
    ctx.drawImage(image, 0, 0)
    pixels.set(image, ctx.getImageData(0, 0, cv.width, cv.height))
  }
  return pixels.get(image)
}
function assign(mesh, tex) {
  if (mesh.material.map?.userData.owned) mesh.material.map.dispose()
  mesh.material.map = tex
  mesh.material.color.set(0xffffff)
  mesh.material.needsUpdate = true
}
// Keep the embedded maps for the regular Link looks and for switching back.
const basePaint = new WeakMap()
async function enamel(item, look, token) {
  const maps = new Map(await Promise.all(Object.entries(look.paint || {}).map(async ([name,path]) => [name,await texture(path)])))
  if (item.token !== token) return
  item.object.traverse(node => {
    if (!node.isMesh) return
    const mat = node.material
    if (!basePaint.has(mat)) basePaint.set(mat, mat.map)
    mat.map = maps.get(mat.name) || basePaint.get(mat)
    mat.needsUpdate = true
  })
}
const originalGloves = new WeakMap()
async function gloves(item,look,token) {
  const [shell,seams] = await Promise.all([look.mittens,look.seams].map(path=>path?texture(path):null))
  if(item.token!==token)return
  item.object.traverse(o=>{
    if(!o.isMesh)return
    const mat=o.material
    if(!['vio mitten shell','vio painted finger seams'].includes(mat.name))return
    if(!originalGloves.has(mat))originalGloves.set(mat,mat.map)
    const map=(mat.name==='vio mitten shell'?shell:seams)||originalGloves.get(mat)
    if(mat.map!==map)assign(o,map)
  })
}
export async function appearance(item) {
  const { info, object, settings: s } = item
  if (s.key === 'kybo_rin') {
    for (const name of ['Blade', 'Crossguard']) object.getObjectByName(name).visible = s.saberOn
    // glTF does not retain the builder's additive glow blending.
    object.traverse((n) => {
      if (n.material?.name !== 'Glow') return
      n.material.blending = T.AdditiveBlending
      n.material.depthWrite = false
    })
    return
  }
  const token = (item.token = Symbol())
  const look = info.looks[s.look] || info.looks.original
  if (info.security) return enamel(item, look, token)
  if(s.key==='vio'){
    await gloves(item,look,token)
    if(item.token!==token)return
  }
  const preset = { ...info.presets[s.face], ...s.cells }
  const masks = []
  for (const [name, p] of Object.entries(info.panels)) {
    const mesh = object.getObjectByName(p.node)
    if (!mesh?.isMesh) continue
    const index = preset[name] || 0
    mesh.visible = !!index || !p.hide_at_zero
    if (!mesh.visible) continue
    const src = look.panels?.[name] || p.texture
    if (!src) continue
    const tex = (await texture(src)).clone()
    if (item.token !== token) return
    tex.userData = { owned: true }
    tex.offset.x = index * p.uv_cell_width
    tex.needsUpdate = true
    assign(mesh, tex)
    Object.assign(mesh.material, {
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      alphaTest: 0.015,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    mesh.renderOrder = name.includes('brow') ? 4 : 3
    if (p.retouch && s.look !== 'shadow_black_red_eyes') masks.push(p.retouch)
  }
  if (s.key === 'fcr' || s.key === 'rob') {
    object.traverse((o) => {
      if (!o.isMesh || !/lens|GPT expression/i.test(o.material?.name) || !o.material.map) return
      const tex = o.material.map.clone()
      tex.userData = { owned: true }
      tex.offset.x = (preset.lens || 0) / 8
      tex.needsUpdate = true
      assign(o, tex)
    })
  }
  // R.O.B.'s lens plane is named Body. Its atlas must not be replaced by a body texture.
  const mesh = object.getObjectByName(info.body_node || 'Body')
  if(s.key==='rob' && /expression atlas/i.test(mesh?.material?.name))return
  if (!mesh?.isMesh || !look.body_color) return
  if (!s.hair && !s.shirt && (!masks.length || !look.body_clean)) {
    const tex = await texture(look.body_color)
    if (item.token === token) assign(mesh, tex)
    return
  }
  const src = await sample(look.body_color)
  const clean = look.body_clean ? await sample(look.body_clean) : null
  const layers = await Promise.all(
    masks.map(async (m) => [await sample(m.texture), 'rgba'.indexOf(m.channel)]),
  )
  const hair = info.hair && s.hair ? await sample(info.hair) : null
  if (item.token !== token) return
  const { width, height } = src
  const dst = new ImageData(new Uint8ClampedArray(src.data), width, height)
  const target = hair ? new T.Color(s.hair).convertLinearToSRGB().toArray() : null
  const colors =
    (s.look === 'original' || s.look === 'clover') &&
    info.hair &&
    {
      red: [
        [192, 58, 65],
        [115, 31, 53],
      ],
      blue: [
        [74, 148, 206],
        [44, 57, 122],
      ],
      green: [
        [61, 153, 100],
        [21, 76, 62],
      ],
      purple: [
        [155, 97, 200],
        [76, 42, 107],
      ],
      gray: [
        [147, 153, 165],
        [64, 68, 87],
      ],
    }[s.shirt]
  for (let i = 0; i < dst.data.length; i += 4) {
    if (colors) {
      const r = src.data[i],
        g = src.data[i + 1],
        b = src.data[i + 2]
      const lime = g > b + 13 && r > b + 5 && g > r * 0.98
      const purple = b > g + 12 && r > g + 4 && b > r * 0.92
      if (lime || purple) {
        const rgb = colors[Number(purple)]
        const level = lime ? g / 153 : b / 145
        for (let c = 0; c < 3; c++) dst.data[i + c] = rgb[c] * level
      }
    }
    let a = 0
    for (const [mask, channel] of layers) {
      const ix =
        mask.width === width
          ? i
          : 4 *
            (Math.floor((((i / 4) % width) * mask.width) / width) +
              mask.width * Math.floor((Math.floor(i / 4 / width) * mask.height) / height))
      a = Math.max(a, mask.data[ix + channel] / 255)
    }
    if (clean && a)
      for (let c = 0; c < 3; c++) dst.data[i + c] += a * (clean.data[i + c] - src.data[i + c])
    if (hair && hair.data[i]) {
      const light = (dst.data[i] * 0.5 + dst.data[i + 1] * 0.4 + dst.data[i + 2] * 0.1) / 120
      for (let c = 0; c < 3; c++)
        dst.data[i + c] += ((target[c] * 225 * light - dst.data[i + c]) * hair.data[i]) / 255
    }
  }
  const cv = document.createElement('canvas')
  cv.width = width
  cv.height = height
  cv.getContext('2d').putImageData(dst, 0, 0)
  const tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  tex.flipY = false
  tex.userData.owned = true
  assign(mesh, tex)
}

export const boneName = (b) => b.name.replace(/^mixamorig[:_]?/i, '')
export function bone(item, name) {
  return item.bones.find((b) => boneName(b) === name)
}
export function angles(item, b) {
  const q = item.rest.get(b).clone().invert().multiply(b.quaternion)
  return new T.Euler().setFromQuaternion(q).toArray().slice(0, 3)
}
export function rotate(item, b, values) {
  b.quaternion.copy(item.rest.get(b)).multiply(new T.Quaternion().setFromEuler(new T.Euler(...values)))
}
export function pose(item, name) {
  for (const b of item.bones) b.quaternion.copy(item.rest.get(b))
  if (name === 'Rest') return
  const set = (id, x, y, z) => {
    const b = bone(item, id)
    if (b) rotate(item, b, [x, y, z].map(T.MathUtils.degToRad))
  }
  function aim(from, to, vector) {
    const a = bone(item, from),
      b = bone(item, to)
    if (!a || !b) return
    const source = b
      .getWorldPosition(new T.Vector3())
      .sub(a.getWorldPosition(new T.Vector3()))
      .normalize()
    const target = new T.Vector3(...vector).normalize().transformDirection(item.root.matrixWorld)
    const parent = a.parent.getWorldQuaternion(new T.Quaternion())
    const q = new T.Quaternion().setFromUnitVectors(source, target)
    a.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent))
  }
  for (const side of ['Left', 'Right']) {
    const sign = side === 'Left' ? 1 : -1
    aim(side + 'Arm', side + 'ForeArm', [sign * 0.36, -1, 0.08])
    aim(side + 'ForeArm', side + 'Hand', [sign * 0.12, -1, 0.38])
    if (name === 'Sit') {
      aim(side + 'UpLeg', side + 'Leg', [sign * 0.07, 0, 1])
      aim(side + 'Leg', side + 'Foot', [0, -1, 0.04])
    }
  }
  if (name === 'Wave') {
    aim('RightArm', 'RightForeArm', [-1, -0.2, 0.35])
    aim('RightForeArm', 'RightHand', [-0.36, 1, 0.12])
    set('Head', 0, 0, -7)
  }
  if (name === 'Reach') {
    for (const side of ['Left', 'Right']) {
      aim(side + 'Arm', side + 'ForeArm', [0, -0.16, 1])
      aim(side + 'ForeArm', side + 'Hand', [0, 0.04, 1])
    }
  }
}
// Rest-space crown measurements in metres for the shipped meshes. Each row is
// width, depth, centre X/Z and top Y. Ignore protruding ears, bows and long hair.
const crowns = {
  morshu: [0.435, 0.425, 0, 0.068, 1.624],
  camdroid: [.245,.245,0,.012,1.62],
  camdroid_combat: [.245,.245,0,-.023,1.714],

  21: [0.321, 0.367, 0, 0, 1.62],
  alto: [0.451, 0.501, 0, 0.045, 1.62],
  anon_green: [0.237, 0.293, 0, 0, 1.62],
  anon_red: [0.237, 0.293, 0, 0, 1.62],
  cialanky: [0.444, 0.505, 0, -0.015, 1.62],
  fcr: [0.32, 0.35, 0, 0.026, 0.7],
  gb: [0.157, 0.106, 0, 0, 0.221],
  gondola: [0.55, 0.518, 0, -0.025, 1.62],
  greyleno: [0.25, 0.303, 0.008, -0.002, 1.793],
  inky: [0.62, 0.615, 0, -0.025, 1.62],
  janitor: [0.21, 0.269, 0, 0.002, 1.603],
  jasongrant: [0.235, 0.275, 0, 0.012, 1.62],
  lain: [0.378, 0.423, 0, 0.009, 1.62],
  merc_blu: [0.235, 0.275, 0, 0.012, 1.62],
  nick: [0.593, 0.495, 0, 0, 1.323],
  rad_dude: [0.445, 0.465, -0.004, 0.011, 1.7],
  rattatewi: [0.324, 0.29, 0, 0.014, 1.568],
  rob: [0.32, 0.35, 0, 0.026, 0.7],
  teagan: [0.474, 0.454, -0.019, 0.023, 1.62],
  vio: [0.446, 0.521, 0, 0.033, 1.62],
  helena: [0.30, 0.30, 0, 0.01, 1.63],
  vivian: [0.46, 0.493, 0.013, 0.055, 1.62],
}
// Opening diameters from the source meshes, plus depth of the band below
// the crown as a fraction of head width. Decorative hats sit above the band.
const bindings = {
  cap_patient: [0.27, 0.3024, 0.385, -9],
  leprechaun_hat: [0.194, 0.194, 0.29, 0],
  pilgrim_hat: [0.194, 0.194, 0.29, 0],
  paper_turkey_hat: [0.194, 0.194, 0.32, 0],
  pirate_hat: [0.196, 0.196, 0.285, -3],
  propeller_beanie: [0.194, 0.194, 0.365, -4],
  santa_hat: [0.19, 0.19, 0.3, -3],
  tinfoil_hat: [0.194, 0.194, 0.22, 0],
  uncle_sam_hat: [0.194, 0.194, 0.28, 0],
  witch_hat: [0.196, 0.196, 0.24, -3],
  bunny_ears: [0.192, 0.192, 0.56, 0],
  party_hat: [0.21, 0.21, 0.073, 0],
  tiny_witch_hat: [0.205, 0.205, 0.065, 0],
}
export function prepareRig(item) {
  let mittens = false
  item.object.traverse((n) => {
    if (/mitten/i.test(n.name)) mittens = true
  })
  if (mittens) {
    item.bones = item.bones.filter((b) => {
      if (!/Hand(Thumb|Index|Middle|Ring|Pinky)/i.test(b.name)) return true
      item.initial.delete(b)
      item.rest.delete(b)
      return false
    })
  }
  // Cache before any saved pose or actor transform is applied. A bone's
  // local Y axis is not necessarily the character's up direction.
  if (item.settings.key === 'syobon') {
    item.head = item.object.getObjectByName('head_top')
    item.headInverse = new T.Matrix4()
    return
  }
  const head =
    item.bones.find((b) => /^(Head|rob_head|bip_head)$/i.test(boneName(b))) ||
    item.bones.find((b) => b.name === 'body') ||
    item.object
  item.root.updateMatrixWorld(true)
  item.head = head
  item.headInverse = head.matrixWorld.clone().invert().multiply(item.root.matrixWorld)
  if (item.info.armed) {
    // The Mercenary skeleton starts crouched. Mount hats in the source bind space.
    item.object.traverse(node => {
      if (!node.isSkinnedMesh) return
      const index = node.skeleton.bones.indexOf(head)
      if (index >= 0) item.headInverse.copy(node.skeleton.boneInverses[index])
        .multiply(new T.Matrix4().makeScale(1/1.62,1/1.62,1/1.62))
    })
  }
  // The Link trim is authored in the unposed Body mesh's coordinates.
  if (item.settings.key === 'vio') {
    const body = item.object.getObjectByName('Body')
    item.capMount = head.matrixWorld.clone().invert().multiply(body.matrixWorld)
  }
}
export function canWear(key, hat) {
  return hat !== 'cap_santa_trim' || key === 'vio'
}
export async function headwear(item, props) {
  const s = item.settings
  if (!canWear(s.key, s.hat)) s.hat = ''
  const id = (item.hatToken = Symbol())
  if (item.hat) {
    disposeTree(item.hat)
    item.hat = null
  }
  // The N and the bow occupy the head socket on these two props.
  if (s.key === 'nick' || s.key === 'gb')
    item.object.traverse((n) => {
      if (n.isMesh && ['NBox_N', 'GB_bow'].includes(n.material?.name)) n.visible = !s.hat
    })
  if (s.key === 'morshu') {
    item.object.traverse(n => {
      if (n.userData.merchantCap) n.visible = !s.hat && s.featheredCap !== false
    })
  }
  if (!s.hat) return
  const fits = props[s.hat].fits
  item.wearFit = fits?.[s.look] || fits?.[s.key] || item.info.hatFit
  const hat = await model(props[s.hat].file)
  if (id !== item.hatToken) {
    disposeTree(hat)
    return
  }
  const socket = hat.getObjectByName('head')
  if (!socket) throw Error('Missing head socket on ' + s.hat)
  hat.updateMatrixWorld(true)
  const align = new T.Group()
  align.matrixAutoUpdate = false
  align.matrix.copy(socket.matrixWorld).invert()
  align.add(hat)
  const mount = (item.hat = new T.Group())
  mount.matrixAutoUpdate = false
  mount.matrix.copy(s.hat === 'cap_santa_trim' ? item.capMount : item.headInverse)
  item.pivot = new T.Group()
  mount.add(item.pivot)
  item.pivot.add(align)
  item.head.add(mount)
  fit(item)
}
export function fit(item) {
  if (!item.hat) return
  const s = item.settings
  const [dx, dy, dz, k, tilt, turn = 0, roll = 0] = s.fit
  if (s.key === 'syobon' || s.hat === 'cap_santa_trim') {
    item.pivot.position.set(dx, dy, dz)
    item.pivot.rotation.set(...[tilt, turn, roll].map(T.MathUtils.degToRad), 'YXZ')
    item.pivot.scale.setScalar((s.key === 'syobon' ? 1.15 : 1) * k)
    item.root.updateMatrixWorld(true)
    return
  }
  const [w, d, x, z, top] = crowns[item.info.armed ? 'camdroid_combat' : s.key]
  const [diameter, depth, seat, pitch] = bindings[s.hat]
  const sx = w / diameter,
    sz = d / depth
  const height = (sx + sz) / 2
  const robot = s.key === 'rob'
  const flat = s.key === 'gb' || s.key === 'nick'
  const band = flat ? Math.min(seat, 0.045) : robot ? Math.min(seat, 0.135) : seat
  const ears = s.hat === 'bunny_ears'
  const offset = ears ? (flat ? 0.41 : robot ? 0.38 : seat) : band

  const pivot = item.pivot
  // Keep the band above Morshu's raised eyebrows.
  const lift = s.key === 'morshu' ? Math.min(ears ? 0.01 : 0.045, Math.max(0, (offset - 0.14) * 0.16)) : 0
  pivot.position.set(x + dx, top - w * offset + dy + lift, z + dz)
  if (item.wearFit) {
    pivot.position.y = top - item.wearFit.sink + dy
    pivot.scale.setScalar(item.wearFit.scale * k)
    pivot.rotation.set(...[tilt, turn, roll].map(T.MathUtils.degToRad), 'YXZ')
    item.root.updateMatrixWorld(true)
    return
  }
  pivot.rotation.set(...[(flat ? 0 : pitch) + tilt, turn, roll].map(T.MathUtils.degToRad), 'YXZ')
  pivot.scale
    .set(sx, ears && flat ? sx * 0.69 : ears && robot ? sx * 0.65 : height, sz)
    .multiplyScalar(k)
  item.root.updateMatrixWorld(true)
}
