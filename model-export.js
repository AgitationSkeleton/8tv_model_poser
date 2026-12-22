import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

// SkeletonUtils remaps each skin to cloned bones, retaining the inverse bind matrices.
function copyModel(entry, reference, world) {
  const { root, item, label } = entry
  const copy = clone(root)
  copy.visible = true
  copy.name = label
  if (item && !world) {
    copy.position.set(0, 0, 0)
    copy.quaternion.identity()
    copy.scale.setScalar(1)
    if (item.card) copy.children[item.root.children.indexOf(item.card)].rotation.set(0, 0, 0)
  }
  function prepare(src, dst) {
    if (reference && item?.rest.has(src)) {
      const initial = item.initial.get(src)
      dst.position.copy(initial.p)
      dst.scale.copy(initial.s)
      dst.quaternion.copy(item.rest.get(src))
    }
    if (dst.isCamera || dst.isLight) dst.visible = false
    src.children.forEach((child, i) => prepare(child, dst.children[i]))
  }
  prepare(root, copy)
  if (reference && item?.wizardHat) {
    const hat = copy.getObjectByName('WizardHat')
    hat.quaternion.identity()
    for (let n = hat.parent; n && n !== copy; n = n.parent) hat.quaternion.premultiply(n.quaternion)
    hat.quaternion.invert().normalize()
  }
  return copy
}

// OBJ and STL cannot carry skin weights. Evaluate morphs and bone matrices before
// dropping the hierarchy, including the head socket transforms on accessories.
function bake(scene) {
  const flat = new T.Scene()
  const point = new T.Vector3()
  scene.traverseVisible((n) => {
    if (!n.isMesh) return
    const g = n.geometry.clone()
    const count = g.attributes.position.count
    const position = new T.Float32BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; i++) {
      n.getVertexPosition(i, point)
      position.setXYZ(i, point.x, point.y, point.z)
    }
    g.setAttribute('position', position)
    g.morphAttributes = {}
    for (const attr of ['skinIndex', 'skinWeight', 'tangent']) g.deleteAttribute(attr)
    if (n.isSkinnedMesh || n.morphTargetInfluences?.length) {
      g.deleteAttribute('normal')
      g.computeVertexNormals()
    }
    g.applyMatrix4(n.matrixWorld)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, n.material)
    mesh.name = n.name
    flat.add(mesh)
  })
  return flat
}

export async function encode(entries, format, reference, world, rigged) {
  const scene = new T.Scene()
  for (const entry of entries) scene.add(copyModel(entry, reference, world))
  scene.updateMatrixWorld(true)
  let meshes = 0
  scene.traverseVisible((n) => {
    if (n.isMesh) meshes++
  })
  if (!meshes) throw Error('Choose a model with visible geometry.')
  if (format === 'obj') {
    const { OBJExporter } = await import('three/addons/exporters/OBJExporter.js')
    return new Blob([new OBJExporter().parse(bake(scene))], { type: 'text/plain' })
  }
  if (format === 'stl') {
    const { STLExporter } = await import('three/addons/exporters/STLExporter.js')
    return new Blob([new STLExporter().parse(bake(scene), { binary: true })], { type: 'model/stl' })
  }
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
  const binary = format === 'glb'
  const data = await new GLTFExporter().parseAsync(rigged ? scene : bake(scene), {
    binary,
    onlyVisible: true,
  })
  return new Blob([binary ? data : JSON.stringify(data)], {
    type: binary ? 'model/gltf-binary' : 'model/gltf+json',
  })
}

export function modelDialog({ dialog, map, mapName, items, active, name }) {
  const entries = items
    .filter((it) => !it.light && !it.isCamera)
    .map((item) => ({ item, root: item.root, label: item.settings.label }))
  if (map) entries.unshift({ root: map, label: mapName })
  dialog(
    'Export model',
    `<div class="model-options">
    <label>Source<select id="model-source"></select></label>
    <label>Format<select id="model-format">
      <option value="glb">GLB · binary glTF</option><option value="gltf">glTF · embedded JSON</option>
      <option value="obj">Wavefront OBJ · geometry and UVs</option><option value="stl">STL · binary geometry</option>
    </select></label>
    <label>Character pose<select id="model-pose"><option value="posed">Current pose</option><option value="ref">Reference / T-pose</option></select></label>
    <label><input type="checkbox" id="model-rig" checked> Keep rig and hierarchy</label>
    <label><input type="checkbox" id="model-world"> Keep scene placement and scale</label>
    <p id="model-note"></p>
    <div role="status" class="error" id="model-error"></div>
    <button class="primary" id="model-download">Download model</button></div>`,
  )
  const get = (id) => document.getElementById('model-' + id)
  const source = get('source'),
    format = get('format'),
    pose = get('pose'),
    rig = get('rig'),
    world = get('world'),
    button = get('download')
  entries.forEach(({ item, label }, i) => {
    const kind = !item ? 'Level' : item.settings.group === 'actors' ? 'Character' : 'Prop'
    source.add(new Option(`${kind} · ${label}`, String(i)))
  })
  source.add(new Option('Entire visible scene', 'scene'))
  const index = entries.findIndex((e) => e.item == active)
  source.value = index < 0 ? 'scene' : String(index)
  const selected = () =>
    source.value === 'scene' ? entries.filter((e) => e.root.visible) : [entries[Number(source.value)]]
  function update() {
    const list = selected()
    const all = source.value === 'scene'
    const supportsRig = ['glb', 'gltf'].includes(format.value)
    pose.disabled = !list.some((e) => e.item?.bones.length)
    rig.disabled = !supportsRig
    world.disabled = all || !list[0]?.item
    world.checked = world.disabled || world.dataset.preference === 'true'
    button.disabled = !list.length
    get('note').textContent = !list.length
      ? 'Add or show a model first.'
      : (supportsRig
          ? 'Textures are embedded. Uncheck Keep rig to freeze the mesh. '
          : 'Static geometry only. Textures and bones are omitted. ') +
        (!pose.disabled && pose.value === 'ref'
          ? 'Uses the original joint transforms. Each rig has its own rest stance. '
          : '') +
        (list.some((e) => e.item?.info.sprite) ? 'Nimpini exports as a flat plane. ' : '') +
        'Coordinates are in meters, Y up.'
    get('error').textContent = ''
  }
  source.onchange = format.onchange = pose.onchange = update
  world.onchange = () => (world.dataset.preference = String(world.checked))
  update()
  button.onclick = async () => {
    const list = selected(),
      ext = format.value,
      ref = !pose.disabled && pose.value === 'ref'
    const base = source.value === 'scene' ? name : list[0].label
    const filename =
      (base || '8tv').replace(/[^a-z0-9_.-]+/gi, '_') +
      (pose.disabled ? '' : ref ? '_ref' : '_posed') +
      '.' +
      ext
    const status = get('error')
    button.disabled = true
    button.textContent = 'Preparing model…'
    try {
      const blob = await encode(list, ext, ref, world.checked, rig.checked)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      if (button.isConnected) button.closest('dialog').close()
    } catch (error) {
      status.textContent = error.message || 'Model export failed.'
    } finally {
      button.disabled = false
      button.textContent = 'Download model'
    }
  }
}
