import assert from 'node:assert/strict'
import { Race, cars, LENGTH, decodeChallenge } from '../game/src/rally.js'
const frame = 1 / 120
const gas = { gas: true, brake: false, left: false, right: false }
const brake = { ...gas, gas: false, brake: true }
let impacts = 0,
  steps = 0
for (const [car, model] of cars.entries()) {
  let lastBrakeDistance = 0
  for (const weather of [0, 1, 2]) {
    const make = () => new Race({ car, weather, night: 0 })
    const braking = make()
    braking.speed = 19
    while (braking.speed > 0 && braking.s < 100) braking.update(frame, brake)
    assert.equal(braking.speed, 0)
    assert.ok(braking.s > lastBrakeDistance)
    lastBrakeDistance = braking.s
    for (const side of [-1, 1]) {
      const carState = make()
      carState.speed = 19
      const steering = { ...gas, left: side === -1, right: side === 1 }
      for (let j = 0; j < 20; j++) carState.update(frame, steering)
      assert.ok(carState.x * side > 0.04)
      for (let j = 0; j < 200 && !carState.hits; j++) carState.update(frame, steering)
      assert.equal(carState.hits, 1)
      assert.ok(carState.impact > 0 && carState.speed < 17)
      impacts++
    }
    // The centre of the road stays open at all three former barrier positions.
    for (const station of [3515, 3543, 3571]) {
      const player = make()
      player.s = station - 1.91
      player.speed = 15
      player.update(frame, gas)
      assert.equal(player.hits, 0)
      assert.ok(Math.abs(player.x) < 0.05 && player.speed > 14)
    }
    let seed = 3819
    const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const randomRun = make()
    for (let i = 0; i < 75000 && !randomRun.done; i++) {
      const side = next(),
        intent = { ...gas, left: side < 0.38, right: side > 0.6, brake: next() < 0.045 }
      const { s, t } = randomRun
      randomRun.update(frame, intent)
      assert.ok(randomRun.s >= s && randomRun.s <= LENGTH && randomRun.t > t)
      assert.ok(Math.abs(randomRun.x) <= 3.15 - model.width / 2 + 0.0001)
      assert.ok(randomRun.speed >= 0 && randomRun.speed <= model.top && Number.isFinite(randomRun.rev))
      steps++
    }
    assert.ok(randomRun.done)
    const finish = randomRun.t
    randomRun.update(frame, gas)
    assert.equal(randomRun.t, finish)
  }
}
for (const bad of ['', 'not_a_code', 'A'.repeat(850), '_'.repeat(810)])
  assert.equal(decodeChallenge(bad), null)
console.log(
  impacts,
  'intentional impacts and',
  steps,
  'stress steps passed. Braking distances increase in rain and snow.',
)
