import * as T from 'three'

// The scene node uses the camera convention (local -Z is forward).
export function viewFrom(item) {
  const { root, settings: s } = item
  const target = new T.Vector3(0, 0, -s.focusDistance)
    .applyQuaternion(root.quaternion)
    .add(root.position)
  return [root.position.toArray(), target.toArray(), s.fov]
}

export function placeDevice(item, eye, target) {
  item.root.position.copy(eye)
  item.root.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(eye, target, new T.Vector3(0, 1, 0)))
  item.settings.focusDistance = Math.max(0.06, eye.distanceTo(target))
}

export function deviceMarker(it) {
  const cam = it.isCamera
  const color = cam ? 0x54d5ff : 0xffb332
  const geometry = cam ? new T.BoxGeometry(0.26, 0.17, 0.14) : new T.OctahedronGeometry(0.095)
  const mark = new T.Mesh(geometry, new T.MeshBasicMaterial({ color, depthTest: false }))
  mark.renderOrder = 15
  mark.userData.item = it
  if (cam || it.light.target) {
    const points = []
    for (let i = 0; i < 4; i++) {
      const corner = (j) => new T.Vector3(j % 4 === 0 || j % 4 === 3 ? -1 : 1, j % 4 < 2 ? 1 : -1, -1)
      points.push(new T.Vector3(), corner(i), corner(i), corner(i + 1))
    }
    const lines = new T.LineSegments(
      new T.BufferGeometry().setFromPoints(points),
      new T.LineBasicMaterial({ color }),
    )
    lines.raycast = () => {}
    mark.add(lines)
  }
  return mark
}
export function updateMarker(mark, pilot, aspect) {
  const item = mark.userData.item
  mark.visible = item !== pilot && item.root.visible
  mark.position.copy(item.root.position)
  mark.quaternion.copy(item.root.quaternion)
  if (mark.children.length) {
    const half = item.isCamera ? item.settings.fov / 2 : item.light.isSpotLight ? item.settings.cone : 12
    const radius = 0.46 * Math.tan(T.MathUtils.degToRad(Math.min(half, 72)))
    mark.children[0].scale.set(item.isCamera ? radius * aspect : radius, radius, 0.46)
  }
}

// Integrate soft scattering along the viewing ray in a normalized spotlight
// cone. This is an artistic beam without shadow maps or secondary scattering.
export function beam() {
  const geometry = new T.ConeGeometry(1, 1, 48).translate(0, -0.5, 0).rotateX(Math.PI / 2)
  const material = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color() }, density: { value: 0.35 } },
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
    varying vec3 exitPoint;
    varying vec3 eye;
    void main(){
      eye=inverse(modelViewMatrix)[3].xyz;
      exitPoint=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec3 exitPoint;
    varying vec3 eye;
    uniform vec3 tint;
    uniform float density;
    void main(){
      vec3 ray=eye-exitPoint;
      float span=min(length(ray),2.25);
      vec3 stepRay=normalize(ray)*span/32.;
      vec3 p=exitPoint+stepRay*.5;
      float fog=0.;
      for(int i=0;i<32;i++){
        float z=-p.z;
        float r=length(p.xy)/max(.001,z);
        fog+=(1.-smoothstep(.48,1.,r))*smoothstep(0.,.055,z)*(1.-smoothstep(.08,1.,z));
        p+=stepRay;
      }
      gl_FragColor=vec4(tint,clamp(fog*span*density/32.,0.,1.));
      #include <colorspace_fragment>
    }`,
  })
  const volume = new T.Mesh(geometry, material)
  volume.raycast = () => {}
  return volume
}
export function updateBeam(item) {
  const s = item.settings,
    volume = item.beam
  const length = s.range || 12
  const radius = length * Math.tan(T.MathUtils.degToRad(s.cone))
  volume.scale.set(radius, radius, length)
  volume.material.uniforms.tint.value.copy(item.light.color)
  volume.material.uniforms.density.value = s.density * Math.sqrt(s.power / 14)
  volume.visible = s.density > 0 && s.power > 0
}
