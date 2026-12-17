import assert from 'node:assert/strict'
import {
  Race,
  LENGTH,
  CLIMB,
  START,
  heightAt,
  samples,
  encodeChallenge,
  decodeChallenge,
  timeAt,
  distanceAt,
  marker,
  curvature,
  bends,
  fmt,
  point,
  sectors,
} from '../game/src/rally.js'
import { readFileSync } from 'node:fs'
assert.deepEqual(sectors, [1138, 3088])
assert.deepEqual(point(0).map(Math.round), [376, 705, -1637])
assert.deepEqual(point(LENGTH).map(Math.round), [-325, 1085, 1268])
let distance = 0
for (let s = 1; s <= LENGTH; s++) {
  const prev = point(s - 1)
  const d = Math.hypot(...point(s).map((v, i) => v - prev[i]))
  assert.ok(d > 0.98 && d < 1.02)
  distance += d
}
assert.ok(Math.abs(distance - LENGTH) < 1)
const geo = readFileSync(new URL('../game/data/montagna.bin', import.meta.url))
const [vertices, faces, trees] = [0, 4, 8].map((i) => geo.readUInt32LE(i))
assert.ok(vertices > 70000 && faces > 140000 && trees > 39000)
assert.equal(geo.length, 12 + 16 * vertices + 12 * faces + 12 * trees)
console.log('SP76 verified', distance.toFixed(2), 'm,', vertices, 'terrain vertices,', trees, 'trees')
assert.equal(heightAt(LENGTH), CLIMB + START)
assert.equal(bends.filter((t) => t.hairpin).length, 4)
assert.equal(decodeChallenge('bogus'), null)
assert.equal(fmt(121.2501), '02:01.250')
const frame = 1 / 120
const gas = { gas: true, brake: false, left: false, right: false }
const run = (options, steering) => {
  let state = new Race(options),
    input = { ...gas }
  for (let n = 0; n < 120 * 800 && !state.done; n++) {
    if (steering && n % 9 === 0) {
      const target =
        (curvature(state.s + state.speed * 0.26) * state.speed ** 2) /
          (13 * state.grip * state.car.grip) -
        state.x * 0.56 -
        state.vx * 0.12
      const turn = state.nextTurn()
      input = { gas: true, left: target < -0.16, right: target > 0.16, brake: !!turn?.brake }
    }
    state.update(frame, input)
    if (n % 600 === 0) {
      assert.ok(Math.abs(state.x) < 3.3 && state.speed >= 0 && state.speed <= state.car.top)
    }
  }
  assert.ok(state.done)
  assert.equal(state.s, LENGTH)
  assert.equal(state.splits.length, samples)
  assert.equal(state.t, state.splits.at(-1))
  const clone = decodeChallenge(encodeChallenge(options, state.splits))
  assert.deepEqual(clone.options, options)
  for (let i = 1; i < samples; i++) {
    assert.ok(Math.abs(clone.splits[i] - state.splits[i]) <= 0.00051)
    assert.ok(Math.abs(timeAt(state.splits, marker(i)) - state.splits[i]) < 0.00001)
    assert.ok(Math.abs(distanceAt(state.splits, state.splits[i]) - marker(i)) < 0.00001)
  }
  return state
}
for (const night of [0, 1])
  for (const car of [0, 1, 2]) {
    let last = 0
    for (const weather of [0, 1, 2]) {
      const o = { car, night, weather }
      let s = run(o, true)
      let other = run(o, false)
      console.log(
        car,
        night,
        weather,
        'time',
        fmt(s.t),
        'hits',
        s.hits,
        'top',
        Math.round(s.topSpeed * 3.6),
        'unsteered',
        fmt(other.t),
        'hits',
        other.hits,
      )
      assert.equal(s.hits, 0)
      assert.ok(other.hits > 0 && s.t < other.t)
      assert.ok(s.t > last)
      last = s.t
    }
  }
