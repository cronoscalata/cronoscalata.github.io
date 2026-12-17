import { resource, loadTerrain } from './resources.js'

export function random(seed) {
  let x = seed | 0
  return () => ((x = (Math.imul(x, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}
export function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  return c
}
export const art = {}
const images = Promise.all(
  ['tree0', 'tree1', 'tree2', 'tree3'].map(async (name) => {
    const img = new Image()
    img.src = resource('media/' + name + '.webp')
    await img.decode()
    art[name] = img
  }),
)
export const ready = Promise.all([
  images,
  loadTerrain().then((buffer) => {
    art.terrain = buffer
  }),
])
export function asphalt(weather) {
  const snow = weather === 2,
    rain = weather === 1,
    R = random(1912)
  // 64 pixels per metre, including both shoulders and the forest floor.
  const scale = 64,
    half = 10 * scale
  return canvas(2 * half, scale * 16, (ctx, w, h) => {
    const data = ctx.createImageData(w, h),
      pix = data.data
    const noise = Float32Array.from({ length: 256 * 256 }, () => R() - 0.5)
    function cloud(x, y) {
      let a = x | 0,
        b = y | 0,
        u = x - a,
        v = y - b
      const l = (b & 255) * 256,
        m = ((b + 1) & 255) * 256,
        n = a & 255,
        o = (a + 1) & 255
      return (
        (noise[l + n] * (1 - u) + noise[l + o] * u) * (1 - v) +
        (noise[m + n] * (1 - u) + noise[m + o] * u) * v
      )
    }
    const tire = (x) => Math.exp(-((x - 0.98) ** 2) / 0.16) + Math.exp(-((x - 2.7) ** 2) / 0.15)
    const rut = Float32Array.from({ length: w }, (_, i) => tire(Math.abs(i - half) / scale))
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.abs(x - half) / scale
        const n = R() - 0.5,
          grain = cloud(x / 3, y / 3),
          m = cloud(x / 18, y / 16),
          l = cloud(x / 64, y / 64)
        let r, g, b
        const edge = d + 0.045 * grain + 0.07 * m + 0.035 * l
        if (edge < 4.17) {
          const stripe = (edge > 3.78 && edge < 3.915) || (Math.abs(x - half) <= 4 && y < 332)
          let color = 103 + n * 42 + grain * 17 + m * 8 + l * 12 + cloud(x / 4, y / 128) * 6
          color -= rut[x] * (snow ? 58 : 11)
          if (snow) color += 76 + grain * 14 + m * 18 + l * 11
          if (rain) color += -16 + Math.max(0, l + m - 0.09) * 29 + cloud(x / 12, y / 128) * 10
          if (edge > 3.93) color -= 9
          if (stripe && n + grain * 0.4 > -0.54) color = (snow ? 204 : 237) + n * 52 + m * 16
          r = color - 2
          g = color + (rain ? 6 : 1)
          b = color + (rain ? 14 : snow ? 8 : 4)
        } else {
          const gravel = edge < 4.61 + m * 0.18
          let tone = (gravel ? 134 : 104) + n * 66 + grain * 41 + m * 32 + l * 45
          if (rain) tone -= 26
          r = tone + (gravel ? 14 : -4)
          g = tone + (gravel ? 0 : 14)
          b = tone - (gravel ? 19 : 44)
          if (snow) {
            r = g = 207 + tone * 0.18
            b = g + 12
          }
        }
        let i = (y * w + x) * 4
        pix[i] = r
        pix[i + 1] = g
        pix[i + 2] = b
        pix[i + 3] = 255
      }
    }
    ctx.putImageData(data, 0, 0)
    // Seams, aggregate patches, worn tire tracks and tufts along the verges.
    for (let n = 0; n < 28; n++) {
      let x = half + (R() - 0.5) * scale * 7,
        y = R() * h
      ctx.strokeStyle = 'rgba(40,34,32,' + R() * 0.38 + ')'
      ctx.lineWidth = 0.25 + R() * 1.25
      ctx.beginPath()
      ctx.moveTo(x, y)
      const dx = R() * 10 - 5
      for (let k = 0; k < 23; k++) {
        x += dx + (R() - 0.5) * 8
        y += R() * 7
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    for (let n = 0; n < 24000; n++) {
      let x = half + (R() < 0.5 ? 1 : -1) * scale * (4.25 + R() * 5.75),
        y = R() * h
      ctx.strokeStyle = snow ? '#ffffff65' : R() > 0.5 ? '#42392558' : '#cfbd6e65'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + R() * 4 - 2, y + R() * 8)
      ctx.stroke()
    }
  })
}
export function banner(italian) {
  return canvas(104, 530, (c, w, h) => {
    c.fillStyle = '#455260'
    c.fillRect(1, 1, 7, h)
    c.beginPath()
    c.moveTo(6, 0)
    c.lineTo(w, 46)
    c.lineTo(w, 402)
    c.lineTo(6, 441)
    c.fillStyle = italian ? '#f4361c' : '#152b36'
    c.fill()
    c.save()
    c.translate(75, 386)
    c.rotate(-Math.PI / 2)
    c.fillStyle = '#fff4d8'
    c.font = 'italic 800 59px Cond, sans-serif'
    c.fillText('CRONOSCALATA', 0, 0, 247)
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ['#169768', '#fff4d8', '#ff5028'][i]
      c.fillRect(268 + i * 15, -44, 15, 51)
    }
    c.restore()
  })
}
export function gate(label, tag) {
  return canvas(1200, 620, (c, w, h) => {
    c.fillStyle = '#122531'
    c.fillRect(0, 0, 89, h)
    c.fillRect(w - 89, 0, 89, h)
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 ? '#fff5d9' : '#e83b20'
      c.fillRect(0, h - 46 * (i + 1), 89, 46)
      c.fillRect(w - 89, h - 46 * (i + 1), 89, 46)
    }
    c.fillStyle = '#102330'
    c.fillRect(0, 0, w, 164)
    for (let r = 0; r < 4; r++)
      for (let j = 0; j < 6; j++) {
        c.fillStyle = (j + r) % 2 ? '#fff5e3' : '#152a38'
        c.fillRect(j * 41, r * 41, 41, 41)
        c.fillRect(w - (j + 1) * 41, r * 41, 41, 41)
      }
    c.fillStyle = '#fff7e2'
    c.textAlign = 'center'
    c.font = 'italic 800 111px Cond,sans-serif'
    c.fillText(label, 600, 121, 636)
    c.fillStyle = '#f24727'
    c.fillRect(487, 164, 226, 66)
    c.fillStyle = 'white'
    c.font = '800 52px Cond,sans-serif'
    c.fillText(tag, 600, 215)
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ['#0f9469', '#fff7dc', '#f44524'][i]
      c.fillRect(246 + 236 * i, 153, 236, 11)
    }
  })
}
