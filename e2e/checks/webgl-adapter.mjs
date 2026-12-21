/**
 * The WebGL adapter on a real GPU context. Its unit tests cover only the
 * matrix maths; here the shaders compile, quads draw where the matrix says,
 * animated values move, turn and scale them, opacity composites like the
 * Canvas adapter, textures upload the right way up, 3D cards match the Canvas
 * adapter, hidden back faces are skipped, and nothing raises a GL error.
 */
async function inPage() {
  const { WebGLAdapter } = await import('/src/adapters/webgl/index.ts')
  const { CanvasAdapter } = await import('/src/adapters/canvas/index.ts')
  const results = []
  const W = 200
  const H = 100

  const state = (values) => ({
    values: new Map(Object.entries(values).map(([t, p]) => [t, new Map(Object.entries(p))])),
    currentTime: 0,
    playbackState: 'idle',
    direction: 'forward',
    loopIteration: 0,
  })
  const glCanvas = () => {
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false })
    return { canvas, gl }
  }
  /** RGBA at a canvas pixel (top-left origin) of a WebGL canvas. */
  const glPixel = (gl, x, y) => {
    const out = new Uint8Array(4)
    gl.readPixels(x, H - 1 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out)
    return [...out]
  }
  /** The canvas as the page shows it, over white: what a person sees. */
  const overWhite = (canvas) => {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
    ctx.drawImage(canvas, 0, 0)
    return (x, y) => [...ctx.getImageData(x, y, 1, 1).data]
  }
  /** Bounding box of drawn (non-transparent) pixels, from RGBA rows (top-left origin). */
  const bounds = (rgba) => {
    let x0 = W, y0 = H, x1 = -1, y1 = -1
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (rgba(x, y)[3] > 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    }
    return { x0, y0, x1, y1 }
  }
  const near = (a, b, tolerance) => a.every((v, i) => Math.abs(v - b[i]) <= tolerance)
  const record = (label, ok, detail) => results.push({ label: `webgl-adapter: ${label}`, ok, detail })

  // 1. A context, compiled shaders, a solid quad where it was placed.
  const { canvas, gl } = glCanvas()
  if (!gl) return [{ label: 'webgl-adapter: a WebGL context', ok: 'note', detail: 'no WebGL in this browser' }]
  let adapter
  try {
    adapter = new WebGLAdapter(gl)
  } catch (error) {
    return [{ label: 'webgl-adapter: shaders compile and link', ok: false, detail: String(error.message) }]
  }
  adapter.registerTarget('box', { x: 50, y: 50, width: 40, height: 20, fill: '#ff0000' })
  adapter.render()
  record('shaders compile; a solid quad draws at its centre and size', near(glPixel(gl, 50, 50), [255, 0, 0, 255], 2) && glPixel(gl, 50, 65)[3] === 0 && glPixel(gl, 72, 50)[3] === 0 && glPixel(gl, 68, 50)[3] === 255, `centre ${glPixel(gl, 50, 50)}, below ${glPixel(gl, 50, 65)}, right edge ${glPixel(gl, 68, 50)} / ${glPixel(gl, 72, 50)}`)

  // 2. Animated values: x as an offset, a quarter turn, a scale.
  adapter.applyState(state({ box: { x: 100, rotate: 90, scale: 2 } }))
  adapter.render()
  // Centre (150, 50); turned and doubled: 40 wide by 80 tall.
  const turned = bounds((x, y) => glPixel(gl, x, y))
  record('x moves, rotate turns and scale grows about the centre', Math.abs(turned.x0 - 130) <= 1 && Math.abs(turned.x1 - 169) <= 1 && turned.y0 === 10 && turned.y1 === 89, JSON.stringify(turned))

  // 3. Opacity: half-transparent red over white looks pink, as the Canvas adapter draws it.
  adapter.applyState(state({ box: { x: 0, rotate: 0, scale: 1, opacity: 0.5 } }))
  adapter.render()
  const seen = overWhite(canvas)(50, 50)
  const raw = glPixel(gl, 50, 50)
  record('opacity composites like the Canvas adapter (half red over white is pink)', near(seen, [255, 128, 128, 255], 4) && Math.abs(raw[3] - 128) <= 2, `seen ${seen}, stored ${raw}`)

  // 4. Textures: a 2×2 image, red top-left, the right way up and not mirrored.
  const image = document.createElement('canvas')
  image.width = 2
  image.height = 2
  const ictx = image.getContext('2d')
  for (const [x, y, colour] of [[0, 0, '#ff0000'], [1, 0, '#00ff00'], [0, 1, '#0000ff'], [1, 1, '#ffffff']]) {
    ictx.fillStyle = colour
    ictx.fillRect(x, y, 1, 1)
  }
  adapter.clearTargets()
  adapter.registerTarget('photo', { x: 100, y: 50, width: 80, height: 80, texture: image })
  adapter.render()
  const tl = glPixel(gl, 70, 20)
  const tr = glPixel(gl, 130, 20)
  const bl = glPixel(gl, 70, 80)
  record('a texture uploads the right way up', tl[0] > 200 && tl[1] < 60 && tr[1] > 200 && tr[0] < 60 && bl[2] > 200 && bl[0] < 60, `top-left ${tl}, top-right ${tr}, bottom-left ${bl}`)

  // 5. 3D: a card turned 40° about y in perspective covers the same pixels as on the Canvas adapter.
  const card = { x: 100, y: 50, width: 80, height: 60, fill: '#ff0000', perspective: 300 }
  adapter.clearTargets()
  adapter.registerTarget('card', { ...card })
  adapter.applyState(state({ card: { rotateY: 40 } }))
  adapter.render()
  const glBox = bounds((x, y) => glPixel(gl, x, y))
  const c2d = document.createElement('canvas')
  c2d.width = W
  c2d.height = H
  const ctx = c2d.getContext('2d')
  const canvasAdapter = new CanvasAdapter()
  // The Canvas adapter places a rect by its top-left corner.
  canvasAdapter.registerTarget('card', { type: 'rect', x: card.x - card.width / 2, y: card.y - card.height / 2, width: card.width, height: card.height, fillStyle: '#ff0000', perspective: 300 })
  canvasAdapter.applyState(state({ card: { rotateY: 40 } }))
  canvasAdapter.render(ctx)
  const canvasBox = bounds((x, y) => [...ctx.getImageData(x, y, 1, 1).data])
  const same = ['x0', 'y0', 'x1', 'y1'].every((k) => Math.abs(glBox[k] - canvasBox[k]) <= 2)
  record('a card in perspective covers what the Canvas adapter draws', same && glBox.x1 - glBox.x0 < 70, `webgl ${JSON.stringify(glBox)} canvas ${JSON.stringify(canvasBox)}`)

  // 6. A back face that is hidden is not drawn; one that is visible is.
  adapter.clearTargets()
  adapter.registerTarget('back', { x: 100, y: 50, width: 60, height: 60, fill: '#00ff00', backfaceVisibility: 'hidden' })
  adapter.applyState(state({ back: { rotateY: 180 } }))
  adapter.render()
  const hidden = glPixel(gl, 100, 50)[3]
  adapter.getTarget('back').backfaceVisibility = 'visible'
  adapter.render()
  const shown = glPixel(gl, 100, 50)[3]
  record('a hidden back face is skipped, a visible one drawn', hidden === 0 && shown === 255, `hidden ${hidden}, visible ${shown}`)

  // 7. No GL errors along the way, and destroy frees everything without one.
  const before = gl.getError()
  adapter.destroy()
  const after = gl.getError()
  record('no GL errors, and destroy releases its resources cleanly', before === gl.NO_ERROR && after === gl.NO_ERROR, `before ${before}, after destroy ${after}`)
  return results
}

export default {
  name: 'webgl-adapter',
  async run({ page, base }) {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`${base}/e2e/harness.html`)
    const results = await page.evaluate(`(${inPage.toString()})()`)
    results.push({ label: 'webgl-adapter: no page errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') })
    return results
  },
}
