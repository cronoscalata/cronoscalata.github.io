// Exercise Three.js scene construction and camera transforms without a display.
// Canvas calls are inert. This test makes no claim about GPU shading or frame rate.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { Race, LENGTH, samples, point } from '../game/src/rally.js'
import { Vector3, Frustum, Matrix4 } from '../game/vendor/three/three.module.min.js'
const gradient = { addColorStop() {} }
const stub = new Proxy(
  {
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  },
  { get: (target, k) => target[k] ?? (() => {}) },
)
globalThis.document = { createElement: () => ({ getContext: () => stub }) }
globalThis.Image = class {
  async decode() {
    await readFile(new URL('../game/' + this.src, import.meta.url))
  }
}
globalThis.fetch = async (url) => ({
  ok: true,
  arrayBuffer: async () => new Uint8Array(await readFile(url)).buffer,
})
const { ready } = await import('../game/src/scenery.js')
const { buildScene, updateScene } = await import('../game/src/render.js')
await ready
let poses = 0
const ghost = Array.from({ length: samples }, (_, i) => i * 1.5)
for (const [car, weather, night] of [
  [0, 0, 0],
  [1, 1, 0],
  [2, 2, 1],
  [0, 0, 1],
]) {
  const race = new Race({ car, weather, night })
  const view = { ...buildScene(race, ghost), race, elapsed: 0, ghost, mode: 0, zoom: 92, bearing: 2.74 }
  const { scene, model, camera, trees, detail } = view
  assert.equal(model.wheels.length, 4)
  assert.equal(view.lamps.length, night * 2)
  assert.equal(!!view.flakes, !!weather)
  assert.ok(scene.getObjectByName('SP76').geometry.attributes.position.count > 10000)
  const checked = new Set()
  scene.traverse((obj) => {
    if (obj.geometry && !checked.has(obj.geometry)) {
      checked.add(obj.geometry)
      assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
    }
  })
  let minTiles = Infinity,
    maxTiles = 0
  race.speed = 22
  race.steer = 0.5
  const start = performance.now()
  for (const aspect of [16 / 9, 9 / 16]) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    for (const mode of [0, 1, 2, 3]) {
      view.mode = mode
      for (let s = 0; s < LENGTH + 17; s += 17) {
        race.s = Math.min(s, LENGTH)
        race.t = s * 0.05
        view.zoom = [25, 92, 400, 3200][s % 4]
        view.bearing = s * 0.002
        updateScene(view, 1 / 60, { brake: s % 2 === 0 })
        camera.updateMatrixWorld()
        assert.ok(camera.matrixWorld.elements.every(Number.isFinite))
        assert.ok(camera.projectionMatrix.elements.every(Number.isFinite))
        assert.equal(model.root.visible, mode !== 1)
        assert.equal(scene.getObjectByName('Route highlight').visible, mode === 3)
        assert.ok(model.wheels.find((w) => w.front).pivot.rotation.y < 0)
        if (mode === 3) {
          const focus = new Vector3(...point(race.s)).project(camera)
          assert.ok(Math.abs(focus.x) < 0.001 && Math.abs(focus.y) < 0.001)
        } else if (mode === 0) {
          const focus = model.root.position.clone().project(camera)
          assert.ok(Math.abs(focus.x) < 1.02 && Math.abs(focus.y) < 1.02, 'chase view at ' + s)
          const frustum = new Frustum().setFromProjectionMatrix(
            new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
          )
          const count = trees.children.filter(
            (tile) => tile.visible && frustum.intersectsObject(tile),
          ).length
          minTiles = Math.min(minTiles, count)
          maxTiles = Math.max(maxTiles, count)
        }
        poses++
      }
    }
  }
  assert.ok(maxTiles < trees.children.length && detail.children.length)
  view.highlight = false
  updateScene(view, 0.01, {})
  assert.equal(scene.getObjectByName('Route highlight').visible, false)
  console.log(
    'Car',
    car,
    'night',
    night,
    'weather',
    weather,
    'forest tiles in chase frustum',
    minTiles,
    'to',
    maxTiles,
    'of',
    trees.children.length,
    'CPU checks in',
    Math.round(performance.now() - start),
    'ms',
  )
}
console.log(poses, 'scene updates with finite camera transforms')
