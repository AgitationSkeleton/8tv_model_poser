import * as T from 'three'

// 8TV News psx_common and psx_post, adapted to the poser's Three.js materials.
// Draw into a real low-resolution buffer, leaving editor overlays at full resolution.
const profiles = {
  standard: ['Standard', 0, 0],
  psx: ['8TV News · PS1', 270, 1],
  n64: ['N64', 240, 2],
  arcade: ['16-bit arcade', 224, 3],
  handheld: ['Four-tone handheld', 144, 4],
  ink: ['Cel shading', 0, 5],
}
const vertex = `
uniform vec2 psxSize;
uniform vec2 studioLight;
varying vec3 affineUV;
varying vec4 retroLight;
`
const project = `
#include <project_vertex>
#ifdef USE_MAP
  affineUV = vec3(vMapUv * gl_Position.w, gl_Position.w);
#endif
retroLight = vec4(1.,1.,1.,clamp((length(mvPosition.xyz)-9.)/19.,0.,1.));
#ifdef STANDARD
  vec3 wn = inverseTransformDirection(transformedNormal,viewMatrix);
  retroLight.rgb = mix(vec3(.50,.50,.62),vec3(.78,.80,.90),wn.y*.5+.5)*studioLight.x;
  retroLight.rgb += vec3(.42,.40,.36)*max(dot(wn,normalize(vec3(.35,.60,.72))),0.)*studioLight.y;
#endif
if (psxSize.x > 0. && gl_Position.w > 0.) {
  vec2 grid = psxSize*.5;
  gl_Position.xy = round(gl_Position.xy/gl_Position.w*grid)/grid*gl_Position.w;
}
`
const fragment = `
uniform int retroMode;
varying vec3 affineUV;
varying vec4 retroLight;
#ifdef USE_MAP
vec4 retroSample(sampler2D tex, vec2 uv){
  if(retroMode==0) return texture2D(tex,uv);
  vec2 size=vec2(textureSize(tex,0));
  if(retroMode==1){
    vec2 coord=mix(uv,affineUV.xy/max(affineUV.z,0.00001),.6);
    return textureLod(tex,(floor(coord*size)+.5)/size,0.);
  }
  // N64-like triangle interpolation uses three adjacent texels instead of four.
  vec2 p=uv*size-.5;
  vec2 f=fract(p);
  vec2 corner=vec2(step(1.,f.x+f.y));
  vec2 origin=(floor(p)+corner+.5)/size;
  vec2 delta=(1.-2.*corner)/size;
  vec2 w=abs(f-corner);
  return textureLod(tex,origin,0.)*(1.-w.x-w.y)
    +textureLod(tex,origin+vec2(delta.x,0.),0.)*w.x
    +textureLod(tex,origin+vec2(0.,delta.y),0.)*w.y;
}
#endif
`
const lighting = `
if(retroMode==1){
  #ifdef STANDARD
    outgoingLight=diffuseColor.rgb*retroLight.rgb+totalEmissiveRadiance
                  +reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
  #endif
  outgoingLight=mix(outgoingLight,vec3(.0588,.0471,.3647),retroLight.a);
}
#include <opaque_fragment>
`

const post = `
uniform sampler2D frame;
uniform vec2 pixels, outputSize;
uniform int style;
uniform float crt, dither;
varying vec2 uv0;
const float bayer[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 readColor(vec2 uv){
  vec4 s=texture2D(frame,uv);
  return sRGBTransferOETF(vec4(clamp(s.rgb/max(s.a,.0001),0.,1.),1.)).rgb;
}
void main(){
  vec2 uv=uv0;
  vec2 stepUV=1./pixels;
  float alpha=texture2D(frame,uv).a;
  vec3 c=readColor(uv);
  vec2 top=vec2(uv.x,1.-uv.y);
  vec2 px=floor(top*pixels);
  ivec2 cell=ivec2(mod(px,4.));
  float threshold=(bayer[cell.y*4+cell.x]+.5)/16.-.5;
  vec2 v=uv-.5;
  if(style==1){
    c=floor(c*31.+threshold+.5)/31.;
    c*=1.-.12*smoothstep(.55,1.,abs(fract(top.y*pixels.y)-.5)*2.);
    c*=1.-.12*dot(v,v)*2.;
  }else if(style==2){
    vec3 nearby=readColor(uv+vec2(stepUV.x,0.))+readColor(uv-vec2(stepUV.x,0.))
               +readColor(uv+vec2(0.,stepUV.y))+readColor(uv-vec2(0.,stepUV.y));
    c=floor((.70*c+.075*nearby)*31.+.5)/31.;
  }else if(style==3){
    c=mix(vec3(luma(c)),c,1.25);
    c=floor(c*7.+threshold*.5+.5)/7.;
  }else if(style==4){
    float level=floor(luma(c)*3.+threshold*.7+.5);
    c=level<.5?vec3(.055,.17,.12):level<1.5?vec3(.19,.38,.25)
      :level<2.5?vec3(.55,.67,.26):vec3(.83,.90,.48);
  }else if(style==5){
    vec2 dx=vec2(stepUV.x,0.),dy=vec2(0.,stepUV.y);
    float edge=length(vec2(luma(readColor(uv+dx)-readColor(uv-dx)),
                           luma(readColor(uv+dy)-readColor(uv-dy))));
    c=floor(c*6.+.5)/6.;
    c=mix(c,vec3(.06,.05,.12),smoothstep(.13,.38,edge)*.92);
  }
  if(dither>0.){
    vec3 reduced=floor(c*5.+threshold+.5)/5.;
    c=mix(c,reduced,dither);
  }
  if(crt>0.){
    float rows=min(240.,floor(outputSize.y*.5));
    float beam=.5+.5*cos(6.2831853*(uv.y*rows+.25));
    vec3 mask=vec3(1.)-.13*step(vec3(.5),abs(vec3(0.,1.,2.)-mod(floor(gl_FragCoord.x),3.)));
    vec3 glow=vec3(readColor(uv+vec2(stepUV.x,0.)).r,c.g,readColor(uv-vec2(stepUV.x,0.)).b);
    vec3 tube=mix(c,glow,.15)*mask*(1.18-.48*beam)*(1.-.48*dot(v,v));
    c=mix(c,tube,crt);
  }
  gl_FragColor=vec4(clamp(c,0.,1.)*alpha,alpha);
}
`

export function createFilters(renderer, scene, camera, guides, sky, key, redraw, commit) {
  const byId = (id) => document.getElementById(id)
  const menu = byId('filters'),
    select = byId('renderStyle')
  for (const [id, [name]] of Object.entries(profiles)) select.add(new Option(name, id))
  const crt = byId('crtAmount'),
    dither = byId('pixelDither')
  function state() {
    return { style: select.value, crt: +crt.value, dither: +dither.value }
  }
  function refresh() {
    for (const slider of [crt, dither]) slider.nextElementSibling.textContent = slider.value + '%'
    const s = state()
    const active = s.style !== 'standard' || s.crt || s.dither
    menu.classList.toggle('enabled', !!active)
    byId('filterLabel').textContent = s.style === 'standard' ? 'Filters' : profiles[s.style][0]
    redraw()
  }
  function load(s) {
    select.value = Object.hasOwn(profiles, s?.style) ? s.style : 'standard'
    crt.value = s?.crt ?? 0
    dither.value = s?.dither ?? 0
    refresh()
  }
  for (const control of [crt, dither, select]) {
    control.oninput = refresh
    control.onchange = () => {
      refresh()
      commit()
    }
  }
  byId('clearFilters').onclick = () => {
    load()
    commit()
  }
  document.addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target)) menu.open = false
  })
  menu.onkeydown = (e) => {
    if (e.key === 'Escape') {
      menu.open = false
      menu.querySelector('summary').focus()
      e.stopPropagation()
    }
  }
  const uniform = (value) => ({ value })
  const shared = {
    psxSize: uniform(new T.Vector2()),
    retroMode: uniform(0),
    studioLight: uniform(new T.Vector2()),
  }
  const patched = new WeakSet()
  function patch(mat) {
    if (patched.has(mat) || !(mat.isMeshStandardMaterial || mat.isMeshBasicMaterial)) return
    patched.add(mat)
    const original = mat.onBeforeCompile,
      cacheKey = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => cacheKey + '-8tv-retro'
    mat.onBeforeCompile = function (shader, r) {
      original.call(this, shader, r)
      Object.assign(shader.uniforms, shared)
      shader.vertexShader = vertex + shader.vertexShader.replace('#include <project_vertex>', project)
      shader.fragmentShader =
        fragment +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            T.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'retroSample( map, vMapUv )'),
          )
          .replace('#include <opaque_fragment>', lighting)
    }
    mat.needsUpdate = true
  }
  const target = new T.WebGLRenderTarget(1, 1, {
    colorSpace: T.SRGBColorSpace,
    magFilter: T.NearestFilter,
    minFilter: T.NearestFilter,
  })
  const uniforms = {
    frame: uniform(target.texture),
    pixels: uniform(new T.Vector2()),
    outputSize: uniform(new T.Vector2()),
    style: uniform(0),
    crt: uniform(0),
    dither: uniform(0),
  }
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending,
      vertexShader: 'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: post,
    }),
  )
  quad.frustumCulled = false
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  function draw() {
    const s = state()
    const [, lines, mode] = profiles[s.style]
    if (!mode && !s.crt && !s.dither) {
      renderer.render(scene, camera)
      return
    }
    const size = renderer.getDrawingBufferSize(uniforms.outputSize.value)
    const rows = lines || (s.dither ? 240 : 0)
    const ratio = Math.min(1, (rows || size.y) / size.y, 4096 / Math.max(size.x, size.y))
    const w = Math.max(1, Math.round(size.x * ratio)),
      h = Math.max(1, Math.round(size.y * ratio))
    target.setSize(w, h)
    target.texture.magFilter = mode === 2 ? T.LinearFilter : T.NearestFilter
    uniforms.pixels.value.set(w, h)
    uniforms.style.value = mode
    uniforms.crt.value = s.crt / 100
    uniforms.dither.value = s.dither / 100
    const show = guides.visible,
      oldSky = sky.visible,
      oldKey = key.visible
    guides.visible = false
    try {
      if (mode === 1 || mode === 2) {
        scene.traverseVisible((o) => {
          if (!o.isMesh) return
          if (Array.isArray(o.material)) o.material.forEach(patch)
          else patch(o.material)
        })
        shared.retroMode.value = mode
        if (mode === 1) {
          shared.psxSize.value.set(w, h)
          shared.studioLight.value.set(sky.intensity / 1.8, key.intensity / 1.65)
          sky.visible = key.visible = false
        }
      }
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(null)
      guides.visible = show
      sky.visible = oldSky
      key.visible = oldKey
      shared.psxSize.value.set(0, 0)
      shared.retroMode.value = 0
    }
    renderer.render(quad, flat)
    if (show) {
      const auto = renderer.autoClear
      renderer.autoClear = false
      try {
        renderer.render(guides, camera)
      } finally {
        renderer.autoClear = auto
      }
    }
  }
  return { state, load, draw }
}
