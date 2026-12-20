const $ = (id) => document.getElementById(id)
export function imageDialog({ dialog, scene, camera, renderer, guides, redraw, resize, bg, name }) {
  dialog(
    'Export image',
    `
 <div class="row"><label for="format">Format</label><select id="format"><option>PNG</option><option>JPG</option><option>WebP</option></select></div>
 <p id="alphaRow"><label><input type="checkbox" id="alpha"> Transparent background (PNG)</label> · keeps visible models and sets</p>
 <div class="row"><label for="preset">Resolution</label><select id="preset"><option value="1920,1080">1080p · Full HD</option><option value="1280,720">720p · HD</option><option value="2560,1440">1440p · QHD</option><option value="3840,2160">2160p · 4K</option><option value="1080,1080">Square</option><option value="1080,1920">Portrait</option><option value="640,480">640 × 480</option><option value="">Custom</option></select></div>
 <div class="row"><input type="number" id="width" aria-label="Width" value="1920"> × <input type="number" aria-label="Height" id="height" value="1080"> px</div>
 <div class="row"><label>Quality <output id="qualityLabel">92%</output></label><input id="quality" type="range" min="1" max="100" value="92"></div>
 <div class="row"><label for="target">Maximum KiB</label><input id="target" type="number" min="1" placeholder="Optional"></div>
 <p><label><input type="checkbox" id="down"> Allow smaller dimensions to meet the limit</label></p>
 <p id="note"></p><p id="report" role="status"></p>
 <div class="row"><button class="primary" id="download">Render & download</button></div>`,
  )
  const update = () => {
    const png = $('format').value === 'PNG'
    $('alphaRow').hidden = !png
    $('quality').disabled = png
    $('qualityLabel').textContent = png ? 'Lossless' : $('quality').value + '%'
    $('note').textContent =
      'Keeps vertical framing and adjusts width to the aspect ratio. Guides are hidden. ' +
      (png
        ? 'PNG is lossless. A smaller file may require lower resolution.'
        : 'A file limit searches for the highest quality up to the slider value.')
  }
  $('format').onchange = update
  $('quality').oninput = update
  update()
  $('preset').onchange = () => {
    if ($('preset').value) [$('width').value, $('height').value] = $('preset').value.split(',')
  }
  $('width').oninput = $('height').oninput = () => ($('preset').value = '')
  $('download').onclick = async () => {
    const report = $('report'),
      button = $('download')
    const w = +$('width').value,
      h = +$('height').value
    const type = { PNG: 'image/png', JPG: 'image/jpeg', WebP: 'image/webp' }[$('format').value]
    const max = +$('target').value * 1024,
      reduce = $('down').checked,
      q = +$('quality').value / 100
    const transparent = type === 'image/png' && $('alpha').checked
    const limit = Math.min(renderer.capabilities.maxTextureSize, 8192)
    if (
      ![w, h].every((v) => Number.isInteger(v) && v >= 1 && v <= limit) ||
      w * h > 33554432 ||
      max < 0
    ) {
      report.textContent =
        'Use positive dimensions up to ' +
        limit +
        ' per side and 32 megapixels total, and a positive file limit.'
      return
    }
    button.disabled = true
    report.textContent = 'Rendering…'
    const cv = document.createElement('canvas')
    const snap = (x, y) => {
      const background = scene.background,
        clearAlpha = renderer.getClearAlpha()
      const saved = guides.visible,
        aspect = camera.aspect
      try {
        if (transparent) {
          scene.background = null
          renderer.setClearAlpha(0)
        }
        guides.visible = false
        camera.aspect = x / y
        camera.updateProjectionMatrix()
        renderer.setPixelRatio(1)
        renderer.setSize(x, y, false)
        renderer.render(scene, camera)
        cv.width = x
        cv.height = y
        cv.getContext('2d').drawImage(renderer.domElement, 0, 0)
      } finally {
        scene.background = background
        renderer.setClearAlpha(clearAlpha)
        guides.visible = saved
        camera.aspect = aspect
        camera.updateProjectionMatrix()
        resize()
        redraw()
      }
    }
    function encode(quality) {
      return new Promise((resolve, reject) =>
        cv.toBlob(
          (blob) =>
            blob?.type === type
              ? resolve(blob)
              : reject(Error('Encoder unavailable for these settings.')),
          type,
          quality,
        ),
      )
    }
    try {
      let x = w,
        y = h,
        blob
      for (let pass = 0; pass < 16; pass++) {
        snap(x, y)
        blob = await encode(q)
        if (!max || blob.size <= max) break
        if (type !== 'image/png') {
          let low = 0.01,
            high = q
          blob = await encode(low)
          if (blob.size <= max) {
            for (let i = 0; i < 9; i++) {
              const mid = (low + high) / 2,
                test = await encode(mid)
              if (test.size <= max) {
                low = mid
                blob = test
              } else high = mid
            }
            break
          }
        }
        if (!reduce || Math.min(x, y) <= 1) break
        x = Math.max(1, Math.floor(x * Math.sqrt(max / blob.size) * 0.94))
        y = Math.max(1, Math.round((x * h) / w))
      }
      if (max && blob.size > max)
        throw Error('Limit too small. Increase it or allow smaller dimensions.')
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download =
        name.replace(/[^a-z0-9_-]/gi, '_') + '.' + (type === 'image/jpeg' ? 'jpg' : type.slice(6))
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 15000)
      report.textContent = x + ' × ' + y + ' · ' + (blob.size / 1024).toFixed(1) + ' KiB'
    } catch (err) {
      report.textContent = err.message
    } finally {
      button.disabled = false
    }
  }
}
