import * as T from '../vendor/three/three.module.min.js'
import { art, canvas, asphalt, banner, gate, random } from './scenery.js'
import { buildings, paths, line } from '../data/course.js'
import { LENGTH, point, direction, heightAt, curvature, bends, clamp } from './rally.js'
const V = T.Vector3,
  pi = Math.PI
const rgb = (c) => new T.Color(c)
const lambert = (params) => new T.MeshLambertMaterial({ side: T.DoubleSide, ...params })
function texture(c, repeat = false) {
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
function attrs(v, indices, uv, colors) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (colors) g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  if (indices) g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
function put(g, shape, mat, shadow = false) {
  const m = new T.Mesh(shape, mat)
  m.castShadow = shadow
  m.receiveShadow = true
  g.add(m)
  return m
}
function grit() {
  return canvas(512, 512, (c, w, h) => {
    const rand = random(556),
      b = c.createImageData(w, h)
    for (let i = 0; i < b.data.length; i += 4) {
      const shade = 180 + rand() * 74
      b.data.set([shade, shade, shade, 255], i)
    }
    c.putImageData(b, 0, 0)
    for (let i = 0; i < 20000; i++) {
      const x = rand() * w,
        y = rand() * h
      c.fillStyle = rand() < 0.5 ? '#5c544535' : '#fffedd40'
      c.fillRect(x, y, rand() * 3, rand() * 7)
    }
    for (let i = 0; i < 900; i++) {
      c.fillStyle = rand() < 0.45 ? '#87734b19' : '#ffffff21'
      c.beginPath()
      c.arc(rand() * w, rand() * h, rand() * 18, 0, pi * 2)
      c.fill()
    }
  })
}
function makeTerrain(world, snow, R) {
  const buffer = art.terrain
  const [nv, nt, nf] = new Uint32Array(buffer, 0, 3)
  const positions = new Int32Array(buffer, 12, nv * 3),
    info = new Uint16Array(buffer, 12 + nv * 12, nv * 2)
  const ixs = new Uint32Array(buffer, 12 + nv * 16, nt * 3)
  const treeTable = new Int16Array(buffer, 12 + nv * 16 + nt * 12, nf * 6)
  const v = new Float32Array(positions.length),
    uv = new Float32Array(nv * 2),
    colors = new Float32Array(nv * 3)
  for (let i = 0; i < nv; i++) {
    const j = i * 3,
      biome = info[i * 2],
      dist = info[i * 2 + 1] / 10
    const x = positions[j] / 100,
      y = positions[j + 1] / 100,
      z = positions[j + 2] / 100
    v[j] = x
    v[j + 1] = y
    v[j + 2] = z
    uv[i * 2] = x / 5.6
    uv[i * 2 + 1] = z / 5.6
    const forest = biome === 10
    let color = rgb(
      forest
        ? dist < 160
          ? 0x718340
          : 0x365b32
        : biome === 20
          ? 0x8a904a
          : biome === 50
            ? 0xb9ae8e
            : 0xc2b868,
    )
    if (y > 952 && dist < 120 && !forest && R() < 0.28) color = rgb(0xbcb59e)
    if (biome === 60) color = rgb(0xada58a)
    if (snow) color = rgb(forest ? 0xa9bbc3 : 0xf2f6fc)
    if (dist < 8) color.lerp(rgb(snow ? 0xfefeff : 0xbba47a), clamp((8 - dist) / 5, 0, 1))
    color.multiplyScalar((0.73 + 0.43 * R()) * (0.94 + 0.08 * Math.sin(z * 0.023) * Math.sin(x * 0.038)))
    color.toArray(colors, j)
  }
  const geo = attrs(v, new T.BufferAttribute(ixs, 1), uv, colors)
  const terrain = put(
    world,
    geo,
    lambert({ map: texture(grit(), true), vertexColors: true, side: T.FrontSide }),
  )
  terrain.name = 'TINITALY 10 m terrain'
  return treeTable
}
function forest(world, data, snow, R) {
  const atlas = canvas(1536, 768, (c, w, h) => {
    for (let i = 0; i < 4; i++) {
      // Keep destination-in masking from clearing the other three species.
      c.save()
      c.beginPath()
      c.rect(i * 384, 0, 384, 768)
      c.clip()
      c.drawImage(art['tree' + i], i * 384 + 7, 2, 370, 764)
      c.globalCompositeOperation = 'destination-in'
      const mask = c.createLinearGradient(i * 384, 0, i * 384 + 384, 0)
      mask.addColorStop(0, '#0000')
      mask.addColorStop(0.09, '#000')
      mask.addColorStop(0.91, '#000')
      mask.addColorStop(1, '#0000')
      c.fillStyle = mask
      c.fillRect(i * 384, 0, 384, 768)
      c.restore()
    }
    if (snow) {
      c.globalCompositeOperation = 'source-atop'
      c.fillStyle = '#cee2ef64'
      c.fillRect(0, 0, w, h)
    }
  })
  const mat = lambert({ map: texture(atlas), vertexColors: true, alphaTest: 0.49 })
  const cells = new Map()
  function plant(x, y, z, h, species, dist, bush = false) {
    const key = Math.floor(x / 155) + ',' + Math.floor(z / 155)
    if (!cells.has(key)) cells.set(key, { v: [], uv: [], idx: [], colors: [] })
    const { v, uv, idx, colors } = cells.get(key)
    const a = R() * pi,
      tone = 0.7 + R() * 0.38
    const planes = dist < 38 && !bush ? 3 : 2
    let hw = h * (bush ? 0.88 : 0.244 + R() * 0.065)
    if (!bush) hw = Math.min(hw, Math.max(1.7, dist - 3.4))
    const span = h + 0.28
    for (let j = 0; j < planes; j++) {
      const dx = hw * Math.cos(a + (j * pi) / planes),
        dz = hw * Math.sin(a + (j * pi) / planes)
      let n = v.length / 3,
        base = y - (bush ? 0.26 * h : 0.29)
      v.push(
        x - dx,
        base,
        z - dz,
        x + dx,
        base,
        z + dz,
        x + dx,
        base + span,
        z + dz,
        x - dx,
        base + span,
        z - dz,
      )
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
      const u = species * 0.25
      uv.push(u, 0.001, u + 0.25, 0.001, u + 0.25, 0.999, u, 0.999)
      const shade = tone * 0.61
      colors.push(shade, shade, shade, shade, shade, shade, tone, tone, tone, tone, tone, tone)
    }
  }
  for (let i = 0; i < data.length; i += 6) {
    const x = data[i] / 10,
      y = data[i + 1] / 10,
      z = data[i + 2] / 10,
      d = data[i + 5] / 10
    plant(x, y, z, data[i + 3] / 10, data[i + 4], d)
    if (d < 29 && R() < 0.76) plant(x, y, z, 1.3 + R() * 2, 3, d, true)
  }
  for (let i = 0; i < 15; i++) {
    const s = i * 13 + 3
    const [x, y, z] = point(s, 5.1 + R() * 3, -0.24)
    plant(x, y, z, 8 + R() * 5, i % 2 ? 3 : 1, 6)
  }
  const group = new T.Group()
  world.add(group)
  for (let { v, idx, uv, colors } of cells.values()) {
    const mesh = put(group, attrs(v, idx, uv, colors), mat, true)
    mesh.geometry.computeBoundingSphere()
  }
  return group
}
function pavement(g, snow, rain) {
  const src = asphalt(snow ? 2 : rain ? 1 : 0)
  const roadMap = texture(
    canvas(600, 1024, (ctx, w, h) => ctx.drawImage(src, 340, 0, 600, h, 0, 0, w, h)),
    true,
  )
  const roadMat = new T.MeshPhongMaterial({
    map: roadMap,
    specular: rain ? 0x8f9db5 : 0x111111,
    shininess: rain ? 20 : 9,
    side: T.DoubleSide,
  })
  const v = [],
    idx = [],
    uv = []
  const width = 3.48
  for (let s = -58; s <= 5208; s++) {
    const j = v.length / 3
    v.push(...point(s, -width), ...point(s, width))
    uv.push(0, s / 16, 1, s / 16)
    if (j) idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
  }
  put(g, attrs(v, idx, uv), roadMat).name = 'SP76'
  const a = [],
    b = [],
    u = []
  for (let [track, p] of paths) {
    let previous = false
    for (let j = 0; j < p.length; j++) {
      const at = p[j],
        t = p[Math.min(p.length - 1, j + 1)],
        w = p[Math.max(j - 1, 0)]
      if (!t || !w) continue
      const angle = Math.atan2(t[1] - w[1], t[0] - w[0]),
        dx = Math.sin(angle) * (track ? 1.12 : 2.18),
        dz = -Math.cos(angle) * (track ? 1.12 : 2.18)
      // Keep side-road junctions below the racing surface.
      let nearest = Infinity
      for (let z = 0; z < line.length; z += 2) {
        const x = line[z][0] - at[0],
          y = line[z][2] - at[1]
        nearest = Math.min(nearest, x * x + y * y)
      }
      if (nearest < 16) {
        previous = false
        continue
      }
      let n = a.length / 3
      a.push(at[0] - dx, at[2] + 0.057, at[1] - dz, at[0] + dx, at[2] + 0.057, at[1] + dz)
      u.push(0, j / 2, 1, j / 2)
      if (previous) b.push(n - 2, n - 1, n, n, n - 1, n + 1)
      previous = true
    }
  }
  put(g, attrs(a, b, u), lambert({ color: snow ? 0xcbd6df : 0x988b74, map: texture(grit(), true) }))
}
// Static roadside geometry is batched in spatial cells to keep draw calls low.
function batch(world) {
  const crates = new Map(),
    tmp = new T.Object3D(),
    box = new T.BoxGeometry(1, 1, 1),
    mat = new T.MeshLambertMaterial()
  function add(pos, size, color, yaw = 0, tilt = 0, roll = 0) {
    const key = Math.floor(pos[0] / 210) + ',' + Math.floor(pos[2] / 210)
    if (!crates.has(key)) crates.set(key, [])
    tmp.position.set(...pos)
    tmp.scale.set(...size)
    tmp.rotation.set(tilt, yaw, roll, 'YXZ')
    tmp.updateMatrix()
    crates.get(key).push([tmp.matrix.clone(), rgb(color)])
  }
  function finish() {
    const group = new T.Group()
    world.add(group)
    for (const entries of crates.values()) {
      const mesh = new T.InstancedMesh(box, mat, entries.length)
      entries.forEach(([mt, col], i) => {
        mesh.setMatrixAt(i, mt)
        mesh.setColorAt(i, col)
      })
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
    return group
  }
  return { add, finish }
}
function roadside(world, add, snow, R) {
  const v = [],
    idx = [],
    cs = []
  function band(at, end, d1, h1, d2, h2, hex) {
    const k = v.length / 3
    v.push(...point(at, d1, h1), ...point(at, d2, h2), ...point(end, d2, h2), ...point(end, d1, h1))
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
    const c = rgb(hex).toArray()
    for (let j = 0; j < 4; j++) cs.push(...c)
  }
  for (let s = -34; s < 5130; s += 2) {
    let bend = curvature(s),
      yaw = -direction(s)
    for (let side of [-1, 1]) {
      const x = side * 3.48
      const open = s < 207 || s >= 4830
      const gap = (s > 512 && s < 551) || (s > 2722 && s < 2773) || (s > 3607 && s < 3651)
      const rail = !open && !gap && (Math.abs(bend) > 0.008 || s > 3150 || side < 0 || s % 490 < 255)
      if (rail) {
        const edge = x - side * 0.103
        band(s, s + 2, x, 0.39, edge, 0.49, 0x899093)
        band(s, s + 2, edge, 0.49, x, 0.58, 0xb7bdbe)
        band(s, s + 2, x, 0.58, edge, 0.68, 0x68717a)
        band(s, s + 2, edge, 0.68, x, 0.77, snow ? 0xffffff : 0xc2cacd)
        if (s % 4 === 0) add(point(s, x, 0.31), [0.116, 0.9, 0.16], 0x7d8485, yaw)
      }
      band(s, s + 2, side * 3.13, -0.008, side * 3.62, -0.17, snow ? 0xe1e7ee : 0xa29378)
      if (s % 20 === 0 && !gap && s > 214) {
        add(point(s, x, 0.44), [0.15, 1.23, 0.131], 0xe9e5d7, yaw)
        add(point(s, x, 0.91), [0.154, 0.248, 0.14], 0x17202b, yaw)
        add(point(s, x, 0.924), [0.101, 0.145, 0.154], side === 1 ? 0xff4425 : 0xffffff, yaw)
      }
      if ((s >= -20 && s < 94) || (s >= 4960 && s < 5070)) {
        add(point(s, side * 3.37, 0.297), [0.41, 0.7, 2.01], s % 4 === 0 ? 0xf2e5d9 : 0xcc281c, yaw)
      }
      if (bend * side > 0.029) {
        band(s, s + 2, side * 2.85, 0.012, side * 3.23, 0.013, s % 4 ? 0xdb3c25 : 0xeee9db)
      }
    }
  }
  for (const s of [0, LENGTH])
    for (let row = 0; row < 3; row++)
      for (let n = 0; n < 20; n++) {
        band(
          s + row * 0.3,
          s + row * 0.3 + 0.304,
          -3 + n * 0.3,
          0.014,
          -2.7 + n * 0.3,
          0.014,
          (n + row) % 2 ? 0x1b2532 : 0xfff8ec,
        )
      }
  put(world, attrs(v, idx, null, cs), lambert({ vertexColors: true }))
  const mat = (c) => new T.MeshBasicMaterial({ map: texture(c), side: T.DoubleSide, alphaTest: 0.49 })
  const boards = new Map()
  function board(s, x, y, w, h, key, bmp, offset = 0) {
    if (!boards.has(key)) boards.set(key, mat(bmp()))
    const m = put(world, new T.PlaneGeometry(w, h), boards.get(key))
    m.position.set(...point(s, x, y))
    m.rotation.y = pi - direction(s) + offset
    return m
  }
  for (let [s, label, tag] of [
    [0, 'SAN MARCO', 'START'],
    [LENGTH, 'SAN GIACOMO', 'FINISH'],
  ]) {
    board(s, 0, 2.21, 8.56, 4.43, tag, () => gate(label, tag))
    for (const sign of [-1, 1]) {
      add(point(s + 0.21, sign * 3.948, 2.08), [0.54, 4.21, 0.4], 0x1c3444, -direction(s))
      for (let j = -2; j < 10; j++) {
        const d = s + (s ? -1 : 1) * (12 * j + 5)
        board(d, 4.28 * sign, 1.98, 0.83, 4.27, 'banner' + (j & 1), () => banner(j & 1), -sign * 0.38)
      }
    }
    add(point(s + 0.19, 0, 3.825), [8.47, 1.12, 0.33], 0x18303e, -direction(s))
  }
  const chev = (sign) =>
    canvas(180, 158, (c, w, h) => {
      c.fillStyle = '#141b20'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#ffffe9'
      if (sign < 0) {
        c.translate(w, 0)
        c.scale(-1, 1)
      }
      c.beginPath()
      for (let [x, y] of [
        [19, 9],
        [95, 9],
        [166, 79],
        [95, 149],
        [19, 149],
        [90, 79],
      ])
        c.lineTo(x, y)
      c.fill()
    })
  for (let b of bends) {
    if (Math.abs(b.k) < 0.019) continue
    let side = -Math.sign(b.k)
    for (let s = b.at + 7; s < b.end - 2; s += b.hairpin ? 10 : 17) {
      const x = side * 3.85
      add(point(s, x, 0.64), [0.075, 1.8, 0.075], 0x909597, -direction(s))
      board(s, x, 1.43, 1.02, 0.91, 'chev' + side, () => chev(-side), -side * 0.64)
    }
  }
  // Ballast, dry verge rock and exposed limestone on the upper stretch.
  for (let j = 0; j < 620; j++) {
    const s = R() * 1540 + 3240,
      off = (3.91 + R() * 1.5) * (R() < 0.54 ? -1 : 1)
    const radius = 0.07 + R() ** 2 * 0.45
    add(
      point(s, off, -0.27),
      [radius * 1.72, radius * 1.63, radius * 2.7],
      snow ? 0xf9fcff : R() > 0.47 ? 0xada68d : 0x938977,
      R() * 3,
      R() * 0.81,
      R() * 0.6,
    )
  }
  function label(s, text, side) {
    const x = side * 3.95
    for (const sign of [-1, 1])
      add(point(s, x + sign * 0.71, 0.88), [0.06, 2.16, 0.06], 0x979e99, -direction(s))
    board(s, x, 1.782, 2.43, 0.67, text, () =>
      canvas(520, 144, (c, w, h) => {
        c.fillStyle = '#f6f5ea'
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#114d71'
        c.fillRect(5, 5, w - 10, h - 10)
        c.fillStyle = '#fffef9'
        c.font = '800 79px Cond,sans-serif'
        c.textAlign = 'center'
        c.fillText(text, w / 2, 97, w - 35)
      }),
    )
  }
  label(87, 'SAN GIACOMO', 1)
  // Paddock tents along the margin of the San Marco plateau.
  for (let j = 0; j < 5; j++) {
    const s = 6 + j * 15,
      side = -1
    add(point(s, side * 9, 2.41), [5.4, 0.22, 6], j % 2 ? 0x15445c : 0xf8f2e6, -direction(s))
    for (const i of [-1, 1])
      for (const k of [-1, 1]) {
        add(point(s + i * 2.82, side * 9 + k * 2.5, 1.1), [0.08, 3.7, 0.08], 0xcccfd6, -direction(s))
      }
    add(point(s, side * 11, 1.14), [0.23, 2.5, 6], 0xedece2, -direction(s))
  }
}
function village(add, R, snow) {
  for (const [x, z, y, w, d, a, name] of buildings) {
    const h = name.includes('Paci') ? 7.4 : 3.3 + Math.floor(R() * 2) * 2.6
    const dir = -a
    const local = (u, up, v) => [
      x + Math.cos(a) * u - Math.sin(a) * v,
      y + up,
      z + Math.sin(a) * u + Math.cos(a) * v,
    ]
    add(
      local(0, h / 2 - 1.6, 0),
      [w, h + 3.2, d],
      name.includes('Paci') ? 0xcdac88 : R() < 0.5 ? 0xd4c4a4 : 0xd9cbb6,
      dir,
    )
    for (let side of [-1, 1]) {
      add(
        local(0, h + 0.25, side * d * 0.25),
        [w + 0.42, 0.23, d * 0.55 + 0.3],
        snow ? 0xf8f9fa : 0x99492c,
        dir,
        0.32 * side,
      )
      const n = Math.max(1, Math.floor(w / 3.5))
      for (let j = 0; j < n; j++)
        for (let m = 1.95; m < h; m += 2.9) {
          add(local(w * ((j + 0.5) / n - 0.5), m, side * d * 0.5), [1.16, 1.36, 0.1], 0x344143, dir)
        }
    }
  }
}
export function mountain(options) {
  const world = new T.Group(),
    R = random(9237),
    snow = options.weather === 2
  const f = makeTerrain(world, snow, R)
  const trees = forest(world, f, snow, R)
  pavement(world, snow, options.weather === 1)
  const { add, finish } = batch(world)
  roadside(world, add, snow, R)
  village(add, R, snow)
  const detail = finish()
  world.name = 'Colle San Marco — San Giacomo'
  return { world, trees, detail }
}
