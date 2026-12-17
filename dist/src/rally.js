// Distances, speeds and positions use metres, seconds and radians.
export const LENGTH = 5031,
  START = 705,
  CLIMB = 380,
  INTERVAL = 25
export const cars = [
  { name: 'Vintage', top: 40, power: 5.2, brake: 10, steer: 5.6, grip: 1.04, gears: 5, width: 1.53 },
  {
    name: 'Gran Turismo',
    top: 63,
    power: 8.3,
    brake: 13,
    steer: 6.25,
    grip: 1.22,
    gears: 6,
    width: 1.91,
  },
  {
    name: 'Single-seater',
    top: 80,
    power: 11.2,
    brake: 16,
    steer: 7.1,
    grip: 1.45,
    gears: 7,
    width: 1.94,
  },
]
export const weatherNames = ['Normal', 'Rain', 'Snow']
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
export const fmt = (seconds) => {
  let n = Math.max(0, Math.round(seconds * 1000))
  return (
    String(Math.floor(n / 60000)).padStart(2, '0') +
    ':' +
    String(Math.floor(n / 1000) % 60).padStart(2, '0') +
    '.' +
    String(n % 1000).padStart(3, '0')
  )
}
// Each sample is one metre of race distance, bracketed by approach and runoff.
// The local X axis points east and Z points south. Elevations are above sea level.
import { line, rawTurns } from '../data/course.js'
export function field(s, axis) {
  let x = clamp(s + 60, 0, line.length - 1.00001)
  let i = Math.floor(x)
  return line[i][axis] + (line[i + 1][axis] - line[i][axis]) * (x - i)
}
export const heightAt = (s) => field(s, 1)
export const direction = (s) => field(s, 3)
export const curvature = (s) => field(s, 4)
export function point(s, offset = 0, lift = 0) {
  const a = direction(s)
  return [field(s, 0) - Math.cos(a) * offset, heightAt(s) + lift, field(s, 2) - Math.sin(a) * offset]
}
export const bends = rawTurns.map(([at, end, degrees, k, hairpin]) => ({
  at,
  end,
  degrees,
  k,
  hairpin: !!hairpin,
  length: end - at,
}))
export const sectors = [1138, 3088]
export const places = [
  [0, 'Colle San Marco'],
  [615, 'Prima esse'],
  [905, 'Seconda esse'],
  [1460, 'Primo tornante'],
  [1730, 'Prima pinetina'],
  [1985, 'Secondo tornante'],
  [2480, 'Terzo tornante'],
  [2670, 'Rifugio Paci'],
  [2895, 'Seconda pinetina'],
  [3240, 'Curva Cenni'],
  [3660, 'Montagna dei Fiori'],
  [4040, 'Ultimo tornante'],
  [4440, 'San Giacomo'],
]
export const place = (s) => places.findLast((p) => s >= p[0])?.[1] || places[0][1]
export const marker = (i) => Math.min(LENGTH, INTERVAL * i)
export const samples = Math.ceil(LENGTH / INTERVAL) + 1

export class Race {
  constructor(options) {
    this.options = { ...options }
    this.car = cars[options.car]
    this.grip = [1, 0.775, 0.56][options.weather]
    this.braking = this.car.brake * this.grip
    this.speed = this.t = this.s = this.x = this.vx = this.steer = this.impact = this.skid = 0
    this.topSpeed = 0
    this.splits = [0]
    this.highGear = 1
    this.gear = 1
    this.rev = 0.12
    this.hits = 0
    this.done = false
  }
  limit(k) {
    return Math.sqrt((11.25 * this.car.grip * this.grip) / Math.max(0.0001, Math.abs(k)))
  }
  nextTurn() {
    const b = bends.find((b) => b.end > this.s + 6)
    if (!b) return null
    const dist = b.at - this.s
    const safe = this.limit(b.k)
    const braking = Math.max(0, (this.speed ** 2 - safe ** 2) / (1.8 * this.braking))
    if (dist > Math.max(92, this.speed * 3, braking + this.speed * 1.45)) return null
    return { b, dist, safe, brake: this.speed > safe * 1.055 && dist < braking + this.speed * 0.58 }
  }
  update(dt, input) {
    if (this.done) return
    const car = this.car,
      speed = this.speed
    const steer = Number(input.right) - Number(input.left)
    const k = curvature(this.s + 3)
    const demand = speed * speed * k
    const traction = car.grip * this.grip
    const slip = Math.abs(demand) / (13 * traction)
    const border = 3.15 - car.width * 0.5
    const shoulder = Math.max(0, (Math.abs(this.x) - border + 0.63) / 0.63)
    let acc = input.gas
      ? car.power * (1 - (speed / car.top) ** 1.62) * Math.sqrt(this.grip)
      : -(1.4 + speed * 0.04)
    acc -= (heightAt(this.s + 1) - heightAt(this.s) - 0.075) * 8.1
    if (this.impact > 0.02) acc = Math.min(-2, acc)
    if (input.brake) acc = -this.braking
    acc -= shoulder * (1.9 + speed * 0.23) + Math.max(0, slip - 1) * 3.65
    this.speed = clamp(speed + acc * dt, 0, car.top)
    this.topSpeed = Math.max(this.speed, this.topSpeed)
    this.steer += (steer - this.steer) * (1 - Math.exp(-dt * 11))
    const ability = car.steer * Math.min(1, speed / 12) * Math.sqrt(this.grip)
    const drift = clamp(demand / (13 * traction), -2.6, 2.6) * ability
    const target = this.steer * ability - drift
    this.vx += (target - this.vx) * (1 - Math.exp(-dt * 8.6 * this.grip))
    if (speed < 1) this.vx *= Math.min(1, speed)
    this.x += this.vx * dt
    this.impact = Math.max(0, this.impact - dt * 3)
    if (Math.abs(this.x) > border) {
      let side = Math.sign(this.x)
      this.x = side * border
      if (this.impact <= 0.005 && Math.abs(this.vx) > 1.05) {
        this.speed *= 0.52
        this.impact = 1
        this.x -= side * 0.09
        this.hits++
      }
      this.vx = -side * Math.min(2.8, Math.abs(this.vx) * 0.58)
    }
    this.skid = clamp(Math.max(shoulder, slip - 0.68, input.brake && speed > 15 ? 0.28 : 0), 0, 1)
    const ratio = this.speed / car.top,
      gears = car.gears
    this.gear = clamp(Math.floor(Math.max(0, ratio - 0.09) * gears) + 1, 1, gears)
    this.highGear = Math.max(this.gear, this.highGear)
    let r =
      this.gear === 1
        ? 0.12 + (0.88 * ratio) / (0.09 + 1 / gears)
        : 0.55 + 0.45 * ((ratio - 0.09) * gears - this.gear + 1)
    this.rev = clamp(r, 0.12, 1)
    let advance = (speed + this.speed) * 0.5 * dt
    if (advance > 0 && this.s + advance >= LENGTH) {
      dt *= (LENGTH - this.s) / advance
      advance = LENGTH - this.s
      this.done = true
    }
    const last = this.s
    this.s += advance
    while (this.splits.length < samples && marker(this.splits.length) <= this.s) {
      this.splits.push(this.t + (dt * (marker(this.splits.length) - last)) / advance)
    }
    this.t += dt
  }
}
export function timeAt(splits, distance) {
  const i = clamp(Math.floor(distance / INTERVAL), 0, samples - 2)
  return splits[i] + ((splits[i + 1] - splits[i]) * (distance - marker(i))) / (marker(i + 1) - marker(i))
}
export function distanceAt(splits, t) {
  const i = splits.findIndex((x) => x > t)
  if (i < 1) return i === 0 ? 0 : LENGTH
  return (
    marker(i - 1) + ((marker(i) - marker(i - 1)) * (t - splits[i - 1])) / (splits[i] - splits[i - 1])
  )
}
// A compact pace challenge carries only the chosen setup and cumulative split times.
export function encodeChallenge(options, splits) {
  const a = new Uint8Array(1 + (samples - 1) * 3)
  a[0] = options.car * 6 + options.night * 3 + options.weather
  for (let n = 1; n < samples; n++) {
    let q = Math.round(splits[n] * 1000),
      i = 1 + (n - 1) * 3
    a[i] = q >> 16
    a[i + 1] = q >> 8
    a[i + 2] = q
  }
  return btoa(String.fromCharCode(...a))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}
export function decodeChallenge(code) {
  if (!/^[a-zA-Z0-9_-]{800,850}$/.test(code)) return null
  let data
  try {
    data = atob(code.replaceAll('-', '+').replaceAll('_', '/'))
  } catch {
    return null
  }
  const k = data.charCodeAt(0)
  if (data.length !== 1 + (samples - 1) * 3 || k >= 18) return null
  const splits = [0]
  for (let i = 1; i < data.length; i += 3) {
    const t = (data.charCodeAt(i) * 65536 + data.charCodeAt(i + 1) * 256 + data.charCodeAt(i + 2)) / 1000
    if (t <= splits.at(-1)) return null
    splits.push(t)
  }
  if (splits.at(-1) < 60) return null
  return { options: { car: Math.floor(k / 6), weather: k % 3, night: Math.floor(k / 3) % 2 }, splits }
}
