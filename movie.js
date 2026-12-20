const $ = (id) => document.getElementById(id)
async function encoder(canvas, format, fps, rate, loop) {
  if (format === 'gif') {
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc')
    const gif = GIFEncoder()
    return {
      async add(i) {
        const { width, height } = canvas
        const data = canvas.getContext('2d').getImageData(0, 0, width, height).data
        const palette = quantize(data, 256)
        const delay = 10 * (Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps))
        gif.writeFrame(applyPalette(data, palette), width, height, {
          palette,
          delay,
          repeat: loop ? 0 : -1,
        })
      },
      async finish() {
        gif.finish()
        return new Blob([gif.bytes()], { type: 'image/gif' })
      },
    }
  }
  const { Output, BufferTarget, WebMOutputFormat, Mp4OutputFormat, CanvasSource, canEncodeVideo } =
    await import('mediabunny')
  const mp4 = format === 'mp4'
  let codec
  for (const c of mp4 ? ['avc', 'vp9'] : ['vp9', 'vp8']) {
    if (await canEncodeVideo(c, { width: canvas.width, height: canvas.height, bitrate: rate })) {
      codec = c
      break
    }
  }
  if (!codec)
    throw Error('This browser cannot encode this video size or format. Try a smaller preset or GIF.')
  const output = new Output({
    format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target: new BufferTarget(),
  })
  const source = new CanvasSource(canvas, { codec, bitrate: rate })
  output.addVideoTrack(source, { frameRate: fps })
  await output.start()
  return {
    add: (i) => source.add(i / fps, 1 / fps),
    cancel: () => output.cancel(),
    async finish() {
      await output.finalize()
      return new Blob([output.target.buffer], { type: 'video/' + format })
    },
  }
}

export function movieDialog({
  state,
  sample,
  dialog,
  renderer,
  scene,
  camera,
  guides,
  resize,
  redraw,
  name,
  capture,
  restore,
  background,
  lock,
}) {
  dialog(
    'Export animation',
    `<div class="model-options">
    <label>Format<select id="videoType"><option value="webm">WebM</option><option value="mp4">MP4</option><option value="gif">GIF</option></select></label>
    <label>Resolution<select id="videoSize"><option value="1280,720">720p</option><option value="1920,1080">1080p</option><option value="640,360">640 × 360</option><option value="512,512">Square</option><option value="720,1280">Portrait</option><option value="">Custom</option></select></label>
    <div class="row"><input id="movieWidth" type="number" aria-label="Width" value="1280"> × <input id="movieHeight" type="number" aria-label="Height" value="720"></div>
    <label id="rateRow">Video bitrate (Mbps) <input id="rate" type="number" min=".1" max="100" step=".1" value="5"></label>
    <label>Maximum MiB (optional)<input type="number" id="budget" min="0" step=".1"></label>
    <p>${state.frames} frames · ${state.fps} fps · ${(state.frames / state.fps).toFixed(2)} seconds · Shot camera. MP4 uses H.264 when available, otherwise VP9. GIF uses the timeline loop setting.</p>
    <progress style="width:100%" id="progress" value="0" max="${state.frames}"></progress>
    <div id="videoStatus" role="status"></div>
    <div class="row"><button class="primary" id="encode">Render & download</button><button id="cancelVideo" disabled>Cancel</button></div>
  </div>`,
  )
  const modal = $('modal'),
    start = $('encode'),
    cancel = $('cancelVideo'),
    status = $('videoStatus')
  $('videoType').onchange = () =>
    ($('rateRow').style.display = $('videoType').value === 'gif' ? 'none' : '')
  $('videoSize').onchange = (e) => {
    if (e.target.value) [$('movieWidth').value, $('movieHeight').value] = e.target.value.split(',')
  }
  $('movieWidth').oninput = $('movieHeight').oninput = () => ($('videoSize').value = '')
  start.onclick = async () => {
    const width = +$('movieWidth').value,
      height = +$('movieHeight').value,
      format = $('videoType').value
    const max = +$('budget').value * 1048576
    const rate = Math.floor(
      Math.min(+$('rate').value * 1e6, max ? (max * 7.6 * state.fps) / state.frames : Infinity),
    )
    if (
      [width, height].some((n) => !Number.isInteger(n) || n < 2 || n % 2 || n > 4096) ||
      max < 0 ||
      (format !== 'gif' && (rate < 10000 || rate > 1e8))
    ) {
      status.textContent = 'Use even dimensions from 2 to 4096 and a valid bitrate or budget.'
      return
    }
    const saved = capture(),
      wasVisible = guides.visible,
      oldBackground = scene.background
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: format === 'gif' })
    const fields = modal.querySelectorAll('select,input,#close,#encode')
    fields.forEach((n) => (n.disabled = true))
    let stopped = false,
      writer
    const stop = (e) => {
      e.preventDefault()
      stopped = true
    }
    modal.addEventListener('cancel', stop)
    cancel.disabled = false
    cancel.onclick = stop
    lock(true)
    try {
      status.textContent = 'Preparing encoder…'
      writer = await encoder(canvas, format, state.fps, rate, state.loop)
      guides.visible = false
      for (let i = 0; i < state.frames; i++) {
        if (stopped) throw Error('Export cancelled.')
        await sample(i)
        scene.background = background()
        if (renderer.domElement.width !== width || renderer.domElement.height !== height) {
          renderer.setPixelRatio(1)
          renderer.setSize(width, height, false)
        }
        camera.aspect = width / height
        camera.updateProjectionMatrix()
        renderer.render(scene, camera)
        ctx.drawImage(renderer.domElement, 0, 0)
        await writer.add(i)
        $('progress').value = i + 1
        status.textContent = `Frame ${i + 1} / ${state.frames}`
        if (i % 3 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
      }
      const blob = await writer.finish()
      writer = null
      if (stopped) throw Error('Export cancelled.')
      if (max && blob.size > max)
        throw Error('File exceeds budget. Reduce resolution, bitrate or frame count.')
      const a = document.createElement('a')
      a.download = name.replace(/[^a-z0-9_-]/gi, '_') + '.' + format
      a.href = URL.createObjectURL(blob)
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
      status.textContent = `Downloaded · ${(blob.size / 1048576).toFixed(2)} MiB`
    } catch (err) {
      status.textContent = err.message
    } finally {
      try {
        await writer?.cancel?.()
      } catch {}
      try {
        await restore(saved)
      } finally {
        guides.visible = wasVisible
        scene.background = oldBackground
        resize()
        redraw()
        lock(false)
        fields.forEach((n) => (n.disabled = false))
        cancel.disabled = true
        modal.removeEventListener('cancel', stop)
      }
    }
  }
}
