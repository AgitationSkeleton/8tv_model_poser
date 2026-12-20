import * as T from 'three'

// Project in CSS pixels. Only the handles move apart, never the bones.
export function jointOverlay(group) {
  const geometry = new T.BufferGeometry()
  const lines = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color: 0xffda67,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
    }),
  )
  lines.frustumCulled = false
  lines.renderOrder = 98
  group.add(lines)
  const world = new T.Vector3()
  const point = new T.Vector3()
  return (pins, camera, canvas, compact) => {
    lines.visible = false
    if (!pins.length) return
    camera.updateMatrixWorld()
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const gap = compact ? 22 : 15
    const occupied = []
    let attr = geometry.getAttribute('position')
    if (!attr || attr.count < pins.length * 2) {
      geometry.dispose()
      attr = new T.Float32BufferAttribute(new Float32Array(Math.max(128, pins.length) * 6), 3)
      geometry.setAttribute('position', attr)
    }
    let count = 0
    for (const pin of pins) {
      world.setFromMatrixPosition(pin.userData.b.matrixWorld)
      point.copy(world).project(camera)
      const { x, y, z } = point
      pin.visible = z >= -1 && z <= 1 && Math.abs(x) <= 1 && Math.abs(y) <= 1
      if (!pin.visible) continue
      const ox = ((1 + x) * w) / 2,
        oy = ((1 - y) * h) / 2
      let px = ox,
        py = oy
      // Use a deterministic search so changing the selected bone doesn't
      // rearrange the handles. Connect displaced handles to the real pivot.
      for (let i = 1; i <= 256; i++) {
        if (
          px >= 6 &&
          py >= 6 &&
          px <= w - 6 &&
          py <= h - 6 &&
          !occupied.some((p) => (p.x - px) ** 2 + (p.y - py) ** 2 < gap * gap)
        )
          break
        const radius = gap * Math.sqrt(i / 5)
        px = ox + Math.cos(i * 2.399963) * radius
        py = oy + Math.sin(i * 2.399963) * radius
      }
      occupied.push({ x: px, y: py })
      pin.position.set((2 * px) / w - 1, 1 - (2 * py) / h, z).unproject(camera)
      const depth = -point.copy(world).applyMatrix4(camera.matrixWorldInverse).z
      pin.scale.setScalar(((compact ? 7 : 5) * 2 * depth) / (h * camera.projectionMatrix.elements[5]))
      if (px !== ox || py !== oy) {
        attr.setXYZ(count++, world.x, world.y, world.z)
        attr.setXYZ(count++, pin.position.x, pin.position.y, pin.position.z)
      }
    }
    geometry.setDrawRange(0, count)
    attr.needsUpdate = true
    lines.visible = count > 0
  }
}
