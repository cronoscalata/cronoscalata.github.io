import { resource } from './resources.js'
import { courseGuide } from './guide.js'
import { place, sectors } from './rally.js'
import {
  Race,
  cars,
  weatherNames,
  LENGTH,
  heightAt,
  fmt,
  clamp,
  samples,
  timeAt,
  encodeChallenge,
  decodeChallenge,
} from './rally.js'
import { View } from './render.js'
import { ready, random } from './scenery.js'
import { Mixer } from './audio.js'

const el = (id) => document.getElementById(id)
const all = (q) => [...document.querySelectorAll(q)]
const show = (id, on = true) => {
  el(id).hidden = !on
}
const menu = el('menu'),
  play = el('play'),
  modal = el('modal')
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('summit-sp76:v1:' + key)) ?? fallback
  } catch {
    return fallback
  }
}
const store = (key, v) => {
  try {
    localStorage.setItem('summit-sp76:v1:' + key, JSON.stringify(v))
    return true
  } catch {
    return false
  }
}
const keys = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
}
const opts = { car: 0, night: 0, weather: 0 }
const audio = new Mixer(read('audio', true))
// Reject stale or damaged storage before handing it to the ghost sampler.
const records = Object.fromEntries(
  Object.entries(read('times', {})).filter(
    ([key, pace]) =>
      /^[012][01][012]$/.test(key) &&
      Array.isArray(pace) &&
      pace.length === samples &&
      pace[0] === 0 &&
      pace.every((t, i) => Number.isFinite(t) && (i === 0 || t > pace[i - 1])),
  ),
)
const icon = (name) => '<svg><use href="#' + name + '"/></svg>'
const className = (o) => cars[o.car].name
const timeName = (o) => (o.night ? 'Night' : 'Day')
const describe = (o) => [className(o), timeName(o), weatherNames[o.weather]].join(' · ')
const keyFor = (o) => '' + o.car + o.night + o.weather
let view,
  race,
  ghost,
  challenge,
  raf,
  mode = 'menu',
  lastTime,
  count = 0,
  previous,
  toastTimer,
  dialogName
let press = new Set(),
  pointers = new Map()
const input = { left: false, right: false, gas: false, brake: false }
const touch = () =>
  matchMedia('(pointer:coarse),(max-width:740px)').matches || document.body.classList.contains('touch')
function updateInput() {
  let held = [...press].map((key) => keys[key]).concat([...pointers.values()])
  for (const key in input) input[key] = held.includes(key)
  for (const btn of all('[data-ctrl]')) btn.classList.toggle('held', input[btn.dataset.ctrl])
}
function resetInput() {
  press.clear()
  pointers.clear()
  updateInput()
}
function toast(text) {
  el('toast').textContent = text
  show('toast')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => show('toast', false), 2600)
}
function atmosphere() {
  const target = el('atmosphere'),
    c = target.getContext('2d')
  const w = (target.width = 1420),
    h = (target.height = Math.floor((w * target.clientHeight) / (target.clientWidth || w)))
  if (!opts.weather && !opts.night) return
  const rng = random(5235)
  if (opts.night) {
    c.fillStyle = 'rgba(12,39,76,.32)'
    c.fillRect(0, 0, w, h)
  }
  if (opts.weather) {
    const snow = opts.weather === 2
    for (let i = 0; i < Math.floor((w * h) / 690); i++) {
      const x = rng() * w,
        y = rng() * h
      c.globalAlpha = rng() * 0.57 + 0.12
      c.fillStyle = c.strokeStyle = '#f8fbff'
      c.beginPath()
      if (snow) {
        c.arc(x, y, rng() ** 2 * 3.2 + 0.65, 0, Math.PI * 2)
        c.fill()
      } else {
        const span = 6 + 14 * rng()
        c.moveTo(x, y)
        c.lineTo(x - span * 0.52, y + span)
        c.stroke()
      }
    }
  }
}
function updateButtons() {
  for (let grp of all('.choice')) {
    const value = opts[grp.dataset.key]
    ;[...grp.children].forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === value)))
  }
  all('.stage').forEach((img, i) => img.classList.toggle('current', i === opts.car))
  for (let btn of all('[data-action="sound"]')) {
    btn.setAttribute('aria-label', (btn.title = audio.on ? 'Mute sound' : 'Enable sound'))
    btn.innerHTML = icon(audio.on ? 'audio' : 'mute')
  }
  if (!menu.hidden) atmosphere()
  const cover = el('cover')
  cover.style.filter = opts.night
    ? 'brightness(.55) saturate(.8) hue-rotate(7deg)'
    : opts.weather === 1
      ? 'saturate(.67) brightness(.93)'
      : opts.weather === 2
        ? 'saturate(.68) brightness(1.09)'
        : ''
  cover.classList.toggle('night', !!opts.night)
  menu.classList.toggle('afterDark', !!opts.night)
  el('start').innerHTML = icon('flag') + (challenge ? 'Race ghost' : 'Start Race')
}
for (const grp of all('.choice')) {
  ;[...grp.children].forEach(
    (btn, i) =>
      (btn.onclick = () => {
        audio.open()
        audio.beep(500 + 50 * i)
        opts[grp.dataset.key] = i
        if (challenge && keyFor(opts) !== keyFor(challenge.options)) {
          challenge = null
          toast('Ghost cleared for the new setup')
        }
        updateButtons()
      }),
  )
}
function close() {
  if (modal.open) modal.close()
  dialogName = null
}
function panel(type, title, inside, dismiss = true) {
  dialogName = type
  el('contents').innerHTML =
    (dismiss
      ? '<button class="dismiss" data-action="close" aria-label="Close">' + icon('close') + '</button>'
      : '') +
    '<div class="kicker"><i class="italy"></i>Cronoscalata</div><h2 id="modalHeading">' +
    title +
    '</h2>' +
    inside
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  modal.querySelector('.primary,button')?.focus({ preventScroll: true })
}
const button = (action, label, primary = false) =>
  '<button data-action="' +
  action +
  '" class="' +
  (primary ? 'primary' : 'secondary') +
  '">' +
  label +
  '</button>'
function course() {
  panel('course', '3D course guide', courseGuide())
}
function guide() {
  panel(
    'guide',
    'How to play',
    '<p>Set the fastest time from San Marco to San Giacomo. Hold the accelerator at the lights and brake before tight bends.</p>' +
      '<div class="help"><div>Accelerate<span><kbd>W</kbd> or <kbd>↑</kbd></span></div>' +
      '<div>Steer<span><kbd>A</kbd><kbd>D</kbd> or <kbd>←</kbd><kbd>→</kbd></span></div>' +
      '<div>Brake<span><kbd>S</kbd> or <kbd>↓</kbd> or <kbd>Space</kbd></span></div>' +
      '<div>Change camera<span><kbd>C</kbd></span></div>' +
      '<div>Pause / resume<span><kbd>Esc</kbd> or <kbd>P</kbd></span></div></div>' +
      '<p>On touchscreens, hold Gas and steer with your other thumb. Watch for the red brake cue. Rain and snow reduce grip.</p>' +
      '<p>A ghost shows the pace of your best run with the same setup. Finish a run to copy a challenge link.</p>' +
      button('close', 'Got it', true) +
      button('course', '3D course guide'),
  )
}
function showRecords() {
  const entries = Object.entries(records).filter(
    ([k, v]) => /^[012][01][012]$/.test(k) && v?.length === samples,
  )
  entries.sort((a, b) => a[1].at(-1) - b[1].at(-1))
  const rows = entries
    .map(([key, splits]) => {
      const o = { car: +key[0], night: +key[1], weather: +key[2] }
      return (
        '<button class="row" data-action="select" data-choice="' +
        key +
        '"><img alt="" src="' +
        resource('media/car' + o.car + '.webp') +
        '"><span>' +
        className(o) +
        '<small>' +
        timeName(o) +
        ' · ' +
        weatherNames[o.weather] +
        '</small></span><b>' +
        fmt(splits.at(-1)) +
        '</b></button>'
      )
    })
    .join('')
  panel(
    'records',
    'Personal bests',
    rows
      ? '<p>Choose a time to load that setup and race your ghost. Times are saved on this browser.</p><div class="list">' +
          rows +
          '</div>'
      : '<div class="empty">' +
          icon('trophy') +
          '<b>No times yet</b><p>Finish the climb to save your first time. Each car and set of conditions has its own record on this browser.</p></div>' +
          button('close', 'Back to setup', true),
  )
}
function pause() {
  if (!['countdown', 'running'].includes(mode)) return
  cancelAnimationFrame(raf)
  mode = 'paused'
  audio.stop()
  resetInput()
  panel(
    'paused',
    'Race paused',
    '<p>' +
      describe(opts) +
      '</p><div class="summary"><span>' +
      fmt(race.t) +
      '</span><span>' +
      (race.s / 1000).toFixed(2) +
      ' km</span></div>' +
      button('resume', 'Resume race', true) +
      '<div class="pair">' +
      button('start', 'Restart') +
      button('menu', 'Exit race') +
      '</div>',
  )
}
function resume() {
  close()
  mode = count > 0 ? 'countdown' : 'running'
  audio.open()
  lastTime = performance.now()
  raf = requestAnimationFrame(loop)
}
function quit() {
  cancelAnimationFrame(raf)
  close()
  audio.stop()
  resetInput()
  mode = 'menu'
  show('play', false)
  show('menu')
  document.body.classList.remove('racing')
  challenge = null
  updateButtons()
  view?.dispose()
  race = view = ghost = null
  play.classList.remove('exploring')
  show('explore', false)
  show('preparing', false)
}
function sound() {
  audio.toggle()
  store('audio', audio.on)
  audio.beep(690, 0.12)
  updateButtons()
}
function record() {
  mode = 'finish'
  resetInput()
  audio.stop()
  ;[523, 659, 784, 1046].forEach((p, i) => audio.beep(p, 0.42, 0.13 * i))
  const k = keyFor(opts),
    pb = records[k]?.at(-1) ?? Infinity
  let best = race.t < pb,
    saved = true
  if (best) {
    records[k] = race.splits.slice()
    saved = store('times', records)
  }
  const diff = ghost ? race.t - ghost.at(-1) : null
  const gap =
    diff === null
      ? ''
      : '<p class="gap ' +
        (diff < 0 ? 'fast' : '') +
        '">' +
        (diff < 0 ? '−' : '+') +
        Math.abs(diff).toFixed(3) +
        ' s vs ' +
        (challenge ? 'challenge' : 'previous best') +
        '</p>'
  panel(
    'finish',
    'San Giacomo',
    '<div class="finishLabel">' +
      (best ? 'New personal best' : 'Finish time') +
      '</div><div class="finishTime">' +
      fmt(race.t) +
      '</div>' +
      gap +
      '<p>' +
      describe(opts) +
      '</p>' +
      '<div class="help"><div>Personal best<b>' +
      fmt(Math.min(race.t, pb)) +
      '</b></div><div>Top speed<b>' +
      Math.round(race.topSpeed * 3.6) +
      ' km/h</b></div><div>Ascent<b>380 m</b></div></div>' +
      (!saved ? '<p>Storage is unavailable. This time lasts until you close the page.</p>' : '') +
      '<p class="small">Split 1 · ' +
      fmt(timeAt(race.splits, 1138)) +
      ' &nbsp; Split 2 · ' +
      fmt(timeAt(race.splits, 3088)) +
      '</p>' +
      button('start', 'Race again', true) +
      '<div class="pair">' +
      button('share', 'Copy challenge') +
      button('menu', 'Race setup') +
      '</div><p class="small">' +
      (location.protocol === 'file:'
        ? 'Append the copied code to the local game address to race this ghost.'
        : 'Anyone with game access can race your recorded pace using the challenge link.') +
      '</p>',
  )
}
async function share() {
  if (mode !== 'finish') return
  const url =
    (location.protocol === 'file:' ? '' : location.origin + location.pathname) +
    '#sp76=' +
    encodeChallenge(opts, race.splits)
  const btn = modal.querySelector('[data-action=share]')
  try {
    await navigator.clipboard.writeText(url)
    btn.textContent = location.protocol === 'file:' ? 'Code copied' : 'Link copied'
  } catch {
    let f = el('paceLink')
    if (!f) {
      f = document.createElement('input')
      f.id = 'paceLink'
      f.readOnly = true
      f.setAttribute('aria-label', 'Challenge link')
      el('contents').append(f)
    }
    f.value = url
    f.select()
    btn.textContent = 'Select link'
  }
}
function acceptChallenge() {
  if (!location.hash.startsWith('#sp76=')) return
  const incoming = decodeChallenge(location.hash.slice(6))
  try {
    history.replaceState(null, '', location.pathname + location.search)
  } catch {}
  if (!incoming) {
    toast('The challenge link is incomplete.')
    return
  }
  if (mode !== 'menu') quit()
  challenge = incoming
  Object.assign(opts, incoming.options)
  updateButtons()
  panel(
    'challenge',
    'Ghost challenge',
    '<p>' +
      describe(opts) +
      '</p><div class="finishTime">' +
      fmt(incoming.splits.at(-1)) +
      '</div><p>Race the recorded pace from San Marco to San Giacomo.</p>' +
      button('start', 'Race ghost', true) +
      button('menu', 'Choose my own setup'),
  )
}
function dismiss() {
  if (mode === 'paused') resume()
  else if (mode === 'finish' || dialogName === 'challenge') quit()
  else close()
}
modal.addEventListener('cancel', (e) => {
  e.preventDefault()
  dismiss()
})
modal.addEventListener('click', (e) => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dismiss()
  }
})
async function expand() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    toast('Full screen is unavailable in this browser')
  }
}
const full = document.querySelector('[data-action=expand]')
if (!document.fullscreenEnabled) full.hidden = true
document.addEventListener('fullscreenchange', () => {
  let active = !!document.fullscreenElement
  full.innerHTML = icon(active ? 'collapse' : 'expand')
  full.setAttribute('aria-label', (full.title = active ? 'Exit full screen' : 'Full screen'))
})
document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]')
  if (!btn) return
  const id = btn.dataset.action
  if (id !== 'sound') {
    audio.open()
    if (!['start', 'resume', 'pause'].includes(id)) audio.beep()
  }
  if (id === 'select') {
    let k = btn.dataset.choice
    opts.car = +k[0]
    opts.night = +k[1]
    opts.weather = +k[2]
    challenge = null
    close()
    updateButtons()
    toast('Best time loaded · ' + fmt(records[k].at(-1)))
  } else
    ({
      start,
      guide,
      sound,
      course,
      camera: cameraButton,
      explore: () => start(true),
      route: () => {
        if (mode === 'explore') {
          view.highlight = !view.highlight
          inspect()
        }
      },
      courseExit: quit,
      backLand: () => land(-1),
      nextLand: () => land(1),
      records: showRecords,
      pause,
      resume,
      menu: quit,
      close: dismiss,
      share,
      expand,
    })[id]?.()
})
function hud() {
  el('currentPlace').textContent = place(race.s)
  const split = sectors.findIndex((d) => race.s >= d && race.s < d + 96)
  show('splitTime', split >= 0)
  if (split >= 0) {
    const d = sectors[split],
      times = race.splits
    const base = times.length - 1
    const t =
      base * 25 >= d
        ? timeAt(times, d)
        : times[base] + ((race.t - times[base]) * (d - base * 25)) / Math.max(0.0001, race.s - base * 25)
    el('splitTime').textContent = 'Split ' + (split + 1) + '   ' + fmt(t)
  }
  el('speed').textContent = Math.round(race.speed * 3.6)
  el('gear').textContent = race.gear
  el('timer').textContent = fmt(race.t)
  el('kilometers').textContent = (race.s / 1000).toFixed(2) + ' km'
  el('alt').textContent = Math.round(heightAt(race.s)) + ' m'
  el('advance').style.width = (race.s / LENGTH) * 100 + '%'
  el('rpm').style.transform = 'scaleX(' + race.rev + ')'
  const warning = race.nextTurn()
  show('warning', !!warning && mode === 'running' && race.s > 6)
  if (warning) {
    let tight = warning.b.hairpin,
      dir = warning.b.degrees > 0 ? 'Right' : 'Left'
    el('warning').classList.toggle('danger', warning.brake)
    el('note').textContent = warning.brake ? 'Brake' : tight ? 'Hairpin' : dir
    el('dist').textContent =
      warning.dist > 0
        ? Math.ceil(warning.dist / 5) * 5 + ' m'
        : Math.floor(warning.safe * 3.6) + ' km/h'
    el('turn').setAttribute(
      'd',
      tight ? 'M10 37V17a10 10 0 0 1 20 0v12m-7-7 7 7 7-7' : 'M10 36V23l17-16M14 7h14v14',
    )
    el('turn').parentNode.style.transform = dir === 'Right' ? '' : 'scaleX(-1)'
  }
  show('delta', !!ghost && race.s > 25)
  if (ghost && race.s > 25) {
    let delta = race.t - timeAt(ghost, race.s)
    el('delta').textContent = (delta <= 0 ? '−' : '+') + Math.abs(delta).toFixed(2) + ' s'
    el('delta').classList.toggle('fast', delta <= 0)
  }
}
function countdown() {
  const num = Math.ceil(count)
  const text = num > 0 ? num : 'GO!'
  if (previous !== text) {
    audio.beep(num > 0 ? 485 : 965, num > 0 ? 0.23 : 0.55, 0, 0.32)
    previous = text
    el('count').textContent = text
    el('count').classList.toggle('go', num <= 0)
  }
  show('count', count > 0 || race.t < 0.85)
  show('hint', race.s < 3 && race.t < 12)
  el('hint').textContent = touch()
    ? 'Hold Gas to accelerate'
    : 'Hold W or ↑ to accelerate   ·   A / D or ← / → to steer'
}
function loop(now) {
  if (mode !== 'running' && mode !== 'countdown') return
  let dt = clamp((now - lastTime) / 1000, 0, 0.25)
  lastTime = now
  let run = dt
  if (count > 0) {
    count -= dt
    run = Math.max(0, -count)
    if (count <= 0) mode = 'running'
  }
  while (run > 0) {
    const step = Math.min(run, 1 / 120)
    race.update(step, input)
    run -= step
  }
  if (race.t < 13) countdown()
  audio.drive(race, input, count > 0)
  view.draw(dt, input)
  hud()
  if (race.done) {
    record()
    return
  }
  raf = requestAnimationFrame(loop)
}
const cameraNames = ['Chase', 'Bumper', 'Elevated', 'Drone']
function cameraButton() {
  if (!view || !['running', 'countdown', 'explore'].includes(mode)) return
  view.mode = (view.mode + 1) % (mode === 'explore' ? 4 : 3)
  if (mode === 'explore') inspect()
  else toast(cameraNames[view.mode] + ' camera')
}
const stops = [
  0, 163, 633, 992, 1138, 1550, 1818, 2060, 2580, 2770, 2920, 3088, 3347, 3830, 4160, 4490, 5010, 5031,
]
function land(sign) {
  if (mode !== 'explore') return
  const to = sign > 0 ? stops.find((s) => s > race.s) : stops.findLast((s) => s < race.s)
  race.s = to ?? (sign > 0 ? 0 : LENGTH)
  inspect()
}
function inspect() {
  if (mode !== 'explore') return
  el('scrub').value = String(race.s)
  el('metres').textContent = (race.s / 1000).toFixed(3) + ' / 5.031 km'
  el('elevation').textContent = Math.round(heightAt(race.s)) + ' m'
  const splitIndex = sectors.indexOf(race.s)
  el('landmark').textContent = splitIndex >= 0 ? 'Split ' + (splitIndex + 1) : place(race.s)
  el('changeView').lastElementChild.textContent = cameraNames[view.mode]
  show('traceToggle', view.mode === 3)
  el('traceToggle').setAttribute('aria-pressed', String(view.highlight))
  show('orbitHelp', view.mode === 3)
  el('orbitHelp').textContent = touch() ? 'Drag to orbit and zoom' : 'Drag to orbit · Scroll to zoom'
  view.draw(0.016, input)
}
el('scrub').addEventListener('input', (e) => {
  if (mode === 'explore') {
    race.s = Number(e.target.value)
    inspect()
  }
})
const world = el('world')
let orbit = null
world.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  pause()
  toast('Graphics interrupted. Restore the window or reload.')
})
world.addEventListener('webglcontextrestored', () => {
  if (view) {
    view.renderer.shadowMap.enabled = view.sun.castShadow
    view.renderer.shadowMap.needsUpdate = true
    view.draw(0, input)
    toast('Graphics restored')
  }
})
world.addEventListener('pointerdown', (e) => {
  if (mode !== 'explore' || view.mode !== 3) return
  world.setPointerCapture(e.pointerId)
  orbit = [e.clientX, e.clientY]
})
world.addEventListener('lostpointercapture', () => (orbit = null))
world.addEventListener('pointermove', (e) => {
  if (!orbit || mode !== 'explore' || view.mode !== 3) return
  view.bearing -= (e.clientX - orbit[0]) * 0.009
  view.zoom = clamp(view.zoom * Math.exp((e.clientY - orbit[1]) * 0.007), 15, 3200)
  orbit = [e.clientX, e.clientY]
  inspect()
})
world.addEventListener(
  'wheel',
  (e) => {
    if (mode !== 'explore' || view.mode !== 3) return
    e.preventDefault()
    view.zoom = clamp(view.zoom * Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.002)), 15, 3200)
    inspect()
  },
  { passive: false },
)
async function start(exploring = false) {
  if (mode === 'loading') return
  close()
  resetInput()
  audio.open()
  audio.stop()
  cancelAnimationFrame(raf)
  mode = 'loading'
  document.activeElement?.blur()
  document.body.classList.add('racing')
  show('menu', false)
  show('play')
  show('hint', false)
  show('warning', false)
  show('count', false)
  show('preparing')
  show('explore', false)
  play.classList.toggle('exploring', exploring)
  view?.dispose()
  view = null
  el('count').textContent = '…'
  try {
    await Promise.all([
      ready,
      document.fonts.ready,
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    ])
    if (mode !== 'loading') return
    race = new Race(opts)
    ghost = exploring ? null : challenge?.splits || records[keyFor(opts)] || null
    view = new View(el('world'), race, ghost)
    show('preparing', false)
    if (exploring) {
      show('explore')
      mode = 'explore'
      view.mode = 3
      race.s = 1550
      view.zoom = 92
      view.bearing = 2.74
      inspect()
      return
    }
    count = 3
    previous = null
    mode = 'countdown'
    countdown()
    view.draw(0, input)
    hud()
    lastTime = performance.now()
    raf = requestAnimationFrame(loop)
  } catch (error) {
    console.error(error)
    quit()
    const msg = String(error).toLowerCase().includes('webgl')
      ? 'This game requires WebGL 2. Open it in a browser with hardware acceleration enabled.'
      : 'The mountain data could not load. Check the connection and reload the page.'
    panel(
      'unavailable',
      '3D view unavailable',
      '<p>' + msg + '</p>' + button('close', 'Back to setup', true),
    )
  }
}
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return
  if (modal.open) {
    if (mode === 'paused' && e.code === 'KeyP' && !e.repeat) resume()
    return
  }
  if (mode === 'menu') {
    if (e.code === 'Enter' && !e.repeat && !e.target.closest('button')) start()
    return
  }
  if (e.code === 'KeyC' && !e.repeat) {
    cameraButton()
    return
  }
  if (mode === 'explore') {
    if (e.code === 'Escape') quit()
    else if (e.target !== el('scrub') && ['ArrowLeft', 'ArrowRight'].includes(e.code))
      land(e.code === 'ArrowLeft' ? -1 : 1)
    return
  }
  if (['Escape', 'KeyP'].includes(e.code) && !e.repeat) {
    e.preventDefault()
    pause()
    return
  }
  if (mode === 'finish' || mode === 'loading') return
  if (keys[e.code]) {
    e.preventDefault()
    press.add(e.code)
    updateInput()
  } else if (e.code === 'KeyM' && !e.repeat) sound()
})
window.addEventListener('keyup', (e) => {
  press.delete(e.code)
  updateInput()
})
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') document.body.classList.add('touch')
})
for (const b of all('[data-ctrl]')) {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    b.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, b.dataset.ctrl)
    updateInput()
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    b.addEventListener(event, (e) => {
      pointers.delete(e.pointerId)
      updateInput()
    })
}
play.addEventListener('contextmenu', (e) => e.preventDefault())
window.addEventListener('blur', () => {
  resetInput()
  pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
window.addEventListener('resize', () => {
  if (!menu.hidden) atmosphere()
  if (view && !play.hidden) {
    view.resize()
    view.draw(0, input)
  }
})
window.addEventListener('hashchange', acceptChallenge)
updateButtons()
acceptChallenge()
