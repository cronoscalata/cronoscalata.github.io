// Lightweight Web Audio synthesis. All audio begins with a player gesture.
export class Mixer {
  constructor(on) {
    this.on = on
  }
  open() {
    if (!this.on) return
    if (this.ac) {
      this.ac.resume().catch(() => {})
      return
    }
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    const a = (this.ac = new Audio())
    const master = (this.master = a.createGain())
    master.gain.value = 0.45
    master.connect(a.destination)
    const motor = (this.motor = a.createGain())
    motor.gain.value = 0
    motor.connect(master)
    const tone = (this.tone = a.createBiquadFilter())
    tone.frequency.value = 400
    tone.Q.value = 1.6
    tone.connect(motor)
    this.notes = [1, 1.007, 0.5, 2.01].map((n, i) => {
      const o = a.createOscillator()
      o.type = i === 3 ? 'triangle' : 'sawtooth'
      o.frequency.value = 40 * n
      o.connect(tone)
      o.start()
      return o
    })
    let wind = a.createBuffer(1, a.sampleRate * 2, a.sampleRate)
    let arr = wind.getChannelData(0)
    for (let i = 0; i < arr.length; i++) arr[i] = Math.random() * 2 - 1
    let src = a.createBufferSource()
    src.buffer = wind
    src.loop = true
    const vol = (this.wind = a.createGain())
    vol.gain.value = 0
    vol.connect(master)
    const f = (this.filter = a.createBiquadFilter())
    f.type = 'lowpass'
    f.connect(vol)
    src.connect(f)
    src.start()
  }
  toggle() {
    this.on = !this.on
    this.open()
    if (this.ac) this.master.gain.setTargetAtTime(this.on ? 0.45 : 0, this.ac.currentTime, 0.025)
  }
  beep(pitch = 620, length = 0.055, delay = 0, level = 0.22) {
    if (!this.on || !this.ac) return
    const a = this.ac,
      n = a.currentTime + delay
    let o = a.createOscillator(),
      v = a.createGain()
    o.type = 'sine'
    o.frequency.value = pitch
    v.gain.setValueAtTime(0.001, n)
    v.gain.exponentialRampToValueAtTime(level, n + 0.008)
    v.gain.exponentialRampToValueAtTime(0.0001, n + length)
    o.connect(v)
    v.connect(this.master)
    o.start(n)
    o.stop(n + length + 0.01)
  }
  stop() {
    if (!this.ac) return
    this.motor.gain.setTargetAtTime(0, this.ac.currentTime, 0.035)
    this.wind.gain.setTargetAtTime(0, this.ac.currentTime, 0.025)
  }
  drive(r, input, count) {
    if (!this.ac || !this.on) return
    const n = this.ac.currentTime
    const id = r.options.car,
      throttle = input.gas && !input.brake
    const rev = count && throttle ? 0.45 + 0.13 * Math.sin(n * 10) : r.rev
    let ht = [25, 40, 54][id] + [71, 128, 220][id] * rev
    this.notes.forEach((v, i) => v.frequency.setTargetAtTime(ht * [1, 1.007, 0.5, 2.01][i], n, 0.047))
    this.tone.frequency.setTargetAtTime(140 + ht * (throttle ? 3.9 : 2), n, 0.08)
    this.motor.gain.setTargetAtTime(throttle ? 0.134 : 0.078, n, 0.06)
    this.filter.frequency.setTargetAtTime(
      r.impact > 0.5 ? 190 : 330 + r.skid * 2600 + r.speed * 12,
      n,
      0.032,
    )
    this.wind.gain.setTargetAtTime(
      r.speed * 0.0016 + 0.16 * r.skid + r.impact * 0.63 + (r.options.weather === 1 ? 0.06 : 0),
      n,
      0.04,
    )
  }
}
