// Render the shipped Three.js scene against ANGLE and save representative PNG frames.
const assert = require('node:assert/strict')
const path = require('node:path')
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas'),
  fs = require('fs')
global.document = { createElement: () => createCanvas(1, 1) }
global.window = { devicePixelRatio: 1 }
global.fetch = async (url) => ({
  ok: true,
  arrayBuffer: async () => new Uint8Array(fs.readFileSync(url)).buffer,
})
global.Image = class {
  set src(u) {
    this.p = loadImage(path.resolve(__dirname, '../../dist', u)).then((img) =>
      Object.assign(this, { width: img.width, height: img.height, img }),
    )
  }
  decode() {
    return this.p
  }
}
GlobalFonts.registerFromPath(
  path.resolve(__dirname, '../../dist/media/barlow-condensed-latin-800-normal.woff2'),
  'Cond',
)
GlobalFonts.registerFromPath(
  path.resolve(__dirname, '../../dist/media/barlow-condensed-latin-800-italic.woff2'),
  'Cond',
)
;(async () => {
  let { art, ready } = await import('../../dist/src/scenery.js')
  await ready
  for (let key in art) if (art[key].img) art[key] = art[key].img
  const { Race } = await import('../../dist/src/rally.js')
  const w = 736,
    h = 414
  const raw = require('node-gles-webgl2').createWebGLRenderingContext({
    width: w,
    height: h,
    majorVersion: 3,
    minorVersion: 0,
  })
  const ctx = new Proxy(
    {},
    {
      get(target, k) {
        if (k in target) return target[k]
        return typeof raw[k] === 'function' ? raw[k].bind(raw) : raw[k]
      },
    },
  )
  console.log(ctx.getParameter(ctx.RENDERER), ctx.getParameter(ctx.VERSION))
  const canvas = {
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    width: w,
    height: h,
    clientWidth: w,
    clientHeight: h,
    style: {},
    getContext: () => ctx,
  }
  global.self = global
  // The native binding uses integer framebuffer handles. Three.js keys a WeakMap
  // by browser-style framebuffer objects, so wrap and unwrap at the GL boundary.
  const make = ctx.createFramebuffer.bind(ctx)
  ctx.createFramebuffer = () => ({ fb: make() })
  for (const method of ['bindFramebuffer', 'deleteFramebuffer', 'isFramebuffer']) {
    const orig = ctx[method].bind(ctx)
    ctx[method] = (...args) => orig(...args.map((a) => a?.fb ?? a))
  }
  // Convert native Canvas images to the byte-array overload of WebGL.
  for (const name of ['texSubImage2D', 'texImage2D']) {
    const orig = ctx[name].bind(ctx)
    ctx[name] = function (...args) {
      const last = args.at(-1)
      if (last?.getContext) {
        const rows = last.height,
          cols = last.width
        const bytes = last.getContext('2d').getImageData(0, 0, cols, rows).data
        const buf = new Uint8Array(bytes.buffer)
        if (name === 'texSubImage2D' && args.length === 7) args.splice(4, 0, cols, rows)
        if (name === 'texImage2D' && args.length === 6) args.splice(3, 0, cols, rows, 0)
        args[args.length - 1] = buf
      }
      return orig(...args)
    }
  }
  const { View } = await import('../../dist/src/render.js')

  const output = path.resolve(__dirname, 'frames')
  fs.mkdirSync(output, { recursive: true })
  const cases = [
    [
      { car: 0, night: 0, weather: 0 },
      [
        [0, 0],
        [1550, 0],
        [1550, 3],
        [2770, 3, 790],
      ],
    ],
    [
      { car: 1, night: 0, weather: 1 },
      [
        [1249, 0],
        [3525, 1],
        [3525, 2],
        [5031, 0],
      ],
    ],
    [
      { car: 2, night: 1, weather: 2 },
      [
        [0, 0],
        [635, 0],
        [3440, 0],
        [1550, 3],
      ],
    ],
    [
      { car: 0, night: 1, weather: 1 },
      [
        [665, 0],
        [3525, 0],
      ],
    ],
    [
      { car: 2, night: 0, weather: 0 },
      [
        [1560, 0],
        [5020, 0],
      ],
    ],
  ]
  try {
    for (const [options, shots] of cases) {
      const race = new Race(options)
      const view = new View(canvas, race, null)
      const start = performance.now()
      for (const [s, mode, zoom = 92] of shots) {
        race.s = s
        view.mode = mode
        view.zoom = zoom
        view.bearing = 2.74
        view.draw(0.016, { brake: s === 3525 })
        const bytes = new Uint8Array(w * h * 4)
        ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, bytes)
        assert.equal(ctx.getError(), 0, 'Graphics API error')
        assert.ok(view.renderer.info.render.triangles > 100000)
        assert.ok(new Set(bytes).size > 90, 'Frame lacks colour variation')
        const img = createCanvas(w, h)
        const dc = img.getContext('2d')
        const frame = dc.createImageData(w, h)
        for (let y = 0; y < h; y++)
          frame.data.set(bytes.subarray(y * w * 4, (y + 1) * w * 4), (h - y - 1) * w * 4)
        dc.putImageData(frame, 0, 0)
        const key = [options.car, options.night, options.weather, s, mode].join('-')
        fs.writeFileSync(path.join(output, key + '.png'), img.toBuffer('image/png'))
        console.log(
          key,
          'calls',
          view.renderer.info.render.calls,
          'triangles',
          view.renderer.info.render.triangles,
          'elapsed ms',
          Math.round(performance.now() - start),
        )
      }
      view.dispose()
    }
  } finally {
    ctx.destroy()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
