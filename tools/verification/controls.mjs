// DOM integration test with simulated time, keyboard and clipboard. Graphics run separately.
import { parseHTML } from 'linkedom'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
globalThis.fetch = async (url) => ({
  ok: true,
  arrayBuffer: async () => new Uint8Array(readFileSync(url)).buffer,
})
registerHooks({
  load(url, ctx, nextLoad) {
    if (url.endsWith('/render.js')) {
      const source = readFileSync(new URL(url), 'utf8').replace('new T.WebGLRenderer', 'new MockGPU')
      assert.ok(source.includes('new MockGPU'))
      return { source, shortCircuit: true, format: 'module' }
    }
    return nextLoad(url, ctx)
  },
})
globalThis.MockGPU = class {
  shadowMap = {}
  renderLists = { dispose() {} }
  setSize() {}
  setPixelRatio() {}
  render(sc, camera) {
    assert.ok(sc.isScene && camera.isPerspectiveCamera)
    assert.ok(camera.position.toArray().every(Number.isFinite))
  }
}
const root = '../../dist/'
const { document, window } = parseHTML(
  readFileSync(new URL(root + 'index.html', import.meta.url), 'utf-8'),
)
const by = (s) => document.querySelector(s)
const storage = new Map()
const mockCanvas = new Proxy(
  {
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  },
  { get: (target, key) => target[key] || (() => {}) },
)
let id = 0,
  frames = new Map(),
  clipboard = ''
const requestAnimationFrame = (f) => {
  frames.set(++id, f)
  return id
}
const cancelAnimationFrame = (i) => frames.delete(i)
class Image {
  constructor() {
    this.width = 400
    this.height = 800
  }
  decode() {
    return Promise.resolve()
  }
}
Object.assign(global, {
  window,
  document,
  Image,
  requestAnimationFrame,
  cancelAnimationFrame,
  localStorage: { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) },
  location: { origin: 'https://example.test', pathname: '/', hash: '' },
  matchMedia: () => ({ matches: false }),
})
Object.defineProperty(global, 'navigator', {
  value: {
    clipboard: {
      writeText: async (t) => {
        clipboard = t
      },
    },
  },
})
document.fonts = { ready: Promise.resolve() }
const modal = by('dialog')
modal.showModal = () => (modal.open = true)
modal.close = () => (modal.open = false)
by('canvas').constructor.prototype.getContext = () => mockCanvas
Object.defineProperties(by('#world'), { clientWidth: { value: 1024 }, clientHeight: { value: 768 } })
const wait = async () => await new Promise((r) => setImmediate(r))
let now = performance.now()
async function tick(n) {
  await wait()
  now = Math.max(now, performance.now())
  for (let i = 0; i < n; i++) {
    await Promise.resolve()
    now = Math.max(now + 230, performance.now())
    for (const [k, f] of [...frames]) {
      frames.delete(k)
      f(now)
    }
  }
}
function key(type, code) {
  const evt = new window.Event(type, { bubbles: true })
  evt.code = code
  document.body.dispatchEvent(evt)
}
function click(id) {
  const btn = by('[data-action=' + id + ']')
  assert.ok(btn, id + ' button missing')
  btn.click()
}
await import(root + 'src/main.js')
await wait()
click('course')
assert.ok(modal.textContent.includes('3D course guide'))
click('explore')
await tick(7)
assert.equal(by('#explore').hidden, false)
assert.equal(by('#landmark').textContent, 'Primo tornante')
assert.equal(by('#traceToggle').getAttribute('aria-pressed'), 'true')
click('route')
assert.equal(by('#traceToggle').getAttribute('aria-pressed'), 'false')
click('route')
click('camera')
assert.equal(by('#traceToggle').hidden, true)
click('camera')
click('camera')
click('camera')
assert.equal(by('#traceToggle').hidden, false)
click('nextLand')
assert.equal(by('#landmark').textContent, 'Prima pinetina')
const slider = by('#scrub')
slider.value = '5031'
slider.dispatchEvent(new window.Event('input'))
assert.equal(by('#landmark').textContent, 'San Giacomo')
click('nextLand')
assert.equal(by('#landmark').textContent, 'Colle San Marco')
click('courseExit')
click('guide')
assert.ok(modal.open && modal.textContent.includes('How to play'))
click('close')
click('records')
assert.ok(modal.open && modal.textContent.includes('No times'))
click('close')
click('sound')
assert.equal(by('[data-action=sound]').title, 'Enable sound')
for (let k of ['car', 'night', 'weather']) {
  const buttons = document.querySelectorAll('[data-key=' + k + '] button')
  for (let j = 0; j < buttons.length; j++) {
    buttons[j].click()
    assert.equal(buttons[j].getAttribute('aria-pressed'), 'true')
  }
}
click('start')
await tick(25)
assert.equal(by('#play').hidden, false)
assert.equal(modal.open, false)
key('keydown', 'ArrowUp')
await tick(20)
assert.ok(+by('#speed').textContent > 60)
key('keydown', 'KeyP')
assert.equal(modal.open, true)
const t = by('#timer').textContent
await tick(10)
assert.equal(t, by('#timer').textContent)
click('resume')
await tick(2)
key('keydown', 'ArrowDown')
await tick(22)
assert.equal(+by('#speed').textContent, 0)
click('pause')
click('start')
await tick(5)
assert.ok(by('#count').textContent === '3')
click('pause')
click('menu')
assert.equal(by('#menu').hidden, false)
assert.equal(by('#play').hidden, true)
by('[data-key=weather] button').click()
by('[data-key=night] button').click()
click('start')
await tick(7)
key('keydown', 'KeyW')
await tick(1350)
assert.ok(modal.open && modal.textContent.includes('New personal best'), modal.textContent)
click('share')
await wait()
assert.ok(clipboard.includes('#sp76='))
console.log('Finish screen', modal.textContent)
click('menu')
click('records')
assert.ok(modal.textContent.includes('Single-seater'))
click('select')
location.hash = '#' + clipboard.split('#')[1]
window.dispatchEvent(new window.Event('hashchange'))
assert.ok(modal.open && modal.textContent.includes('Ghost challenge'))
click('start')
await tick(7)
key('keydown', 'KeyW')
await tick(46)
assert.equal(by('#delta').hidden, false)
click('pause')
click('menu')
console.log('Passed control, race, finish, best-time and challenge flow')
