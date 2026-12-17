import * as T from '../vendor/three/three.module.min.js'
import { canvas } from './scenery.js'
import { point, direction, heightAt, curvature, clamp } from './rally.js'
const V = T.Vector3,
  pi = Math.PI
const material = (color, shine = 28, spec = 0x343b40) =>
  new T.MeshPhongMaterial({ color, specular: spec, shininess: shine, side: T.DoubleSide })
const unlit = (color) => new T.MeshBasicMaterial({ color })
function put(parent, geo, mat, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geo, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  // The moving car has its own contact shadow. Only static scenery uses the cached shadow map.
  mesh.castShadow = false
  mesh.receiveShadow = false
  return mesh
}
function box(par, mat, x, y, z, w, h, d) {
  return put(par, new T.BoxGeometry(w, h, d), mat, x, y, z)
}
function ball(par, mat, x, y, z, w, h, d) {
  const m = put(par, new T.SphereGeometry(1, 20, 12), mat, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function pipe(par, mat, a, b, r = 0.018) {
  const dir = new V(...b).sub(new V(...a))
  const bar = put(par, new T.CylinderGeometry(r, r, dir.length(), 10), mat)
  bar.position.copy(new V(...a).lerp(new V(...b), 0.5))
  bar.quaternion.setFromUnitVectors(new V(0, 1, 0), dir.normalize())
  return bar
}
// Transverse body sections defined by longitudinal station, half width, sill and crown.
function shell(parent, mat, sections, exp = 0.48) {
  const g = new T.BufferGeometry(),
    pos = [],
    indices = [],
    N = 32
  const raised = (v) => Math.sign(v) * Math.pow(Math.abs(v), exp)
  for (const [j, [z, w, bottom, top]] of sections.entries()) {
    for (let i = 0; i < N; i++) {
      const a = (i * 2 * pi) / N
      const x = w * raised(Math.cos(a)),
        y = (bottom + top + (top - bottom) * raised(Math.sin(a))) * 0.5
      pos.push(x, y, z)
      let k = j * N + i,
        l = j * N + ((i + 1) % N)
      if (j) indices.push(k - N, l - N, k, l - N, l, k)
    }
  }
  const last = pos.length / 3 - N
  for (let i = 1; i < N - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return put(parent, g, mat)
}
function stripe(par, mat, sections, offset, width) {
  let g = new T.BufferGeometry(),
    points = [],
    idx = []
  for (let [j, [z, y]] of sections.entries()) {
    let a = j * 2
    points.push(offset - width * 0.5, y, z, offset + width * 0.5, y, z)
    if (j) idx.push(a - 2, a, a - 1, a - 1, a, a + 1)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return put(par, g, mat)
}
function mark(par, text, x, y, z, w, h, body, ink, angle = 0) {
  let tex = new T.CanvasTexture(
    canvas(384, 144, (c, W, H) => {
      c.fillStyle = body
      c.fillRect(0, 0, W, H)
      c.fillStyle = ink
      c.font = 'italic 800 110px Cond,sans-serif'
      c.textAlign = 'center'
      c.fillText(text, W / 2, 112, 355)
    }),
  )
  tex.colorSpace = T.SRGBColorSpace
  const mesh = put(par, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex }), x, y, z)
  mesh.rotation.y = angle
}
function wheel(par, x, z, r, width, rubber, metal, dark, open) {
  let pivot = new T.Group()
  par.add(pivot)
  pivot.position.set(x, r, z)
  let spin = new T.Group()
  pivot.add(spin)
  const ty = put(spin, new T.CylinderGeometry(r, r, width, 36), rubber)
  ty.rotation.z = pi / 2
  for (let side of [-1, 1]) {
    let at = side * width * 0.5
    let ring = put(spin, new T.TorusGeometry(r * 0.86, 0.039, 8, 36), rubber, at, 0, 0)
    ring.rotation.y = pi / 2
    const hub = put(spin, new T.CylinderGeometry(r * 0.6, r * 0.6, 0.022, 30), dark, at, 0, 0)
    hub.rotation.z = pi / 2
    let rim = put(
      spin,
      new T.TorusGeometry(r * 0.6, 0.016, 8, 32),
      open ? dark : metal,
      at + side * 0.012,
      0,
      0,
    )
    rim.rotation.y = pi / 2
    if (!open && side !== Math.sign(x)) continue
    for (let j = 0; j < 5; j++) {
      box(spin, open ? dark : metal, at + 0.017 * side, 0, 0, 0.026, r * 1.14, r * 0.088).rotation.x =
        (j * pi) / 5
    }
    ball(spin, open ? metal : dark, at + side * 0.03, 0, 0, 0.025, 0.05, 0.05)
  }
  return { pivot, spin, r, front: z < 0 }
}
export function vehicle(id) {
  const root = new T.Group(),
    body = new T.Group()
  root.add(body)
  const dark = material(0x12161a, 26),
    carbon = material(0x222831, 45),
    metal = material(0xbcc4c7, 87, 0xdddddd)
  const paint = material([0xe52112, 0x105cd6, 0xffbb0b][id], 66, 0xe3e5e9)
  const ivory = material(0xfff3d9, 32),
    glass = material(0x162e3e, 70, 0xb7e6ff),
    rubber = material(0x181a1d, 8, 0x151515)
  const lamps = unlit(0xff220b),
    lampBack = material(0x730706),
    white = unlit(0xfff3c3)
  const wheels = []
  const specs = [
    [0.664, 0.893, 0.278, 0.215],
    [0.84, 1.278, 0.332, 0.29],
    [0.829, 1.53, 0.351, 0.336],
  ][id]
  for (let dir of [-1, 1])
    for (let axle of [-1, 1]) {
      const [x, z, r, w] = specs
      wheels.push(wheel(root, dir * x, axle * z, r, w, rubber, metal, carbon, id === 2))
    }
  if (id === 0) {
    shell(
      body,
      paint,
      [
        [-1.475, 0.36, 0.33, 0.62],
        [-1.41, 0.63, 0.24, 0.7],
        [-1.27, 0.68, 0.18, 0.79],
        [-0.96, 0.696, 0.165, 0.844],
        [-0.65, 0.69, 0.16, 0.873],
        [-0.2, 0.683, 0.16, 0.875],
        [0.5, 0.69, 0.16, 0.87],
        [0.98, 0.705, 0.18, 0.843],
        [1.27, 0.685, 0.18, 0.793],
        [1.42, 0.621, 0.25, 0.71],
        [1.464, 0.54, 0.34, 0.64],
      ],
      0.39,
    )
    shell(
      body,
      paint,
      [
        [-0.739, 0.52, 0.79, 0.887],
        [-0.534, 0.6, 0.81, 1.16],
        [-0.39, 0.565, 0.8, 1.3],
        [-0.18, 0.562, 0.8, 1.36],
        [0.3, 0.57, 0.8, 1.366],
        [0.57, 0.553, 0.8, 1.33],
        [0.82, 0.54, 0.8, 1.21],
        [1.113, 0.576, 0.8, 0.966],
        [1.21, 0.515, 0.79, 0.84],
      ],
      0.52,
    )
    shell(
      body,
      glass,
      [
        [-0.725, 0.514, 0.91, 0.94],
        [-0.48, 0.555, 0.915, 1.235],
        [-0.29, 0.571, 0.918, 1.28],
        [0.39, 0.58, 0.915, 1.288],
        [0.63, 0.559, 0.913, 1.25],
        [0.952, 0.466, 0.913, 1.061],
        [1.07, 0.399, 0.914, 0.941],
      ],
      0.53,
    )
    // The rear glazing follows the slope of the compact's engine cover.
    const hatch = new T.Group()
    body.add(hatch)
    hatch.position.set(0, 1.123, 0.963)
    hatch.rotation.x = -0.89
    function pane(width, height, depth, mat) {
      const shape = new T.Shape()
      const a = width / 2,
        b = height / 2,
        r = 0.068
      shape.moveTo(-a + r, -b)
      shape.lineTo(a - r, -b)
      shape.quadraticCurveTo(a, -b, a, -b + r)
      shape.lineTo(a, b - r)
      shape.quadraticCurveTo(a, b, a - r, b)
      shape.lineTo(-a + r, b)
      shape.quadraticCurveTo(-a, b, -a, b - r)
      shape.lineTo(-a, -b + r)
      shape.quadraticCurveTo(-a, -b, -a + r, -b)
      put(hatch, new T.ShapeGeometry(shape), mat, 0, 0, depth)
    }
    pane(0.907, 0.446, 0.01, metal)
    pane(0.89, 0.43, 0.015, dark)
    pane(0.851, 0.391, 0.019, glass)
    const glint = material(0x41586a)
    for (let i = 0; i < 5; i++) box(hatch, glint, 0, 0.108 - 0.055 * i, 0.021, 0.78, 0.005, 0.002)
    box(hatch, dark, 0, -0.153, 0.024, 0.784, 0.033, 0.005)
    for (const s of [-1, 1]) {
      const door = box(body, glass, s * 0.586, 1.045, -0.1, 0.035, 0.28, 0.655)
      door.rotation.z = s * 0.158
      ball(body, metal, s * 0.563, 0.302, 1.47, 0.038, 0.061, 0.071)
      pipe(body, paint, [s * 0.455, 0.893, 1.143], [s * 0.413, 1.283, 0.737], 0.041)

      const x = s * 0.682
      for (let z of [-0.89, 0.89]) {
        const arch = put(body, new T.TorusGeometry(0.322, 0.056, 10, 26, pi), paint, x, 0.282, z)
        arch.rotation.y = pi / 2
        arch.scale.z = 1.38
      }
      pipe(body, paint, [s * 0.545, 0.893, -0.72], [s * 0.5, 1.279, -0.36], 0.035)
      pipe(body, paint, [s * 0.59, 0.894, 0.147], [s * 0.53, 1.29, 0.14], 0.032)
      pipe(body, paint, [s * 0.584, 0.9, 0.712], [s * 0.477, 1.266, 0.565], 0.051)
      pipe(body, metal, [x, 0.258, -0.55], [x, 0.258, 0.55], 0.024)
      box(body, metal, x, 0.811, 0.16, 0.044, 0.032, 0.136)
      ball(body, metal, s * 0.779, 0.918, -0.53, 0.097, 0.06, 0.053)
      ball(body, metal, s * 0.492, 0.622, -1.365, 0.143, 0.137, 0.093)
      ball(body, white, s * 0.492, 0.625, -1.401, 0.111, 0.111, 0.08)
      ball(body, metal, s * 0.513, 0.533, 1.432, 0.094, 0.157, 0.046)
      ball(body, lampBack, s * 0.513, 0.536, 1.46, 0.078, 0.14, 0.037)
      box(body, lamps, s * 0.515, 0.548, 1.5, 0.116, 0.075, 0.016)
      box(body, unlit(0xfa8d1c), s * 0.515, 0.617, 1.49, 0.104, 0.037, 0.018)
      stripe(
        body,
        ivory,
        [
          [-1.482, 0.418],
          [-1.486, 0.634],
          [-1.412, 0.722],
          [-1.271, 0.803],
          [-0.957, 0.857],
          [-0.718, 0.885],
        ],
        0.095 * s,
        0.112,
      )
      stripe(
        body,
        ivory,
        [
          [-0.412, 1.301],
          [-0.18, 1.376],
          [0.301, 1.379],
          [0.565, 1.347],
          [0.701, 1.292],
        ],
        0.095 * s,
        0.112,
      )
      stripe(
        body,
        ivory,
        [
          [1.068, 0.94],
          [1.21, 0.85],
          [1.29, 0.81],
          [1.43, 0.723],
          [1.479, 0.65],
          [1.48, 0.28],
        ],
        s * 0.095,
        0.112,
      )
      mark(body, '57', s * 0.69, 0.578, -0.1, 0.35, 0.245, '#fff5df', '#17191d', (s * pi) / 2)
    }
    for (let i = 0; i < 6; i++)
      box(body, dark, 0, 0.68 + i * 0.034, 1.473 - i * 0.042, 0.573, 0.023, 0.022)
    for (let i of [-1, 1]) pipe(body, metal, [-0.624, 0.309, 1.475 * i], [0.624, 0.309, 1.475 * i], 0.05)
    mark(body, 'AP 0736', 0, 0.474, 1.492, 0.405, 0.136, '#121d23', '#f9f3dd')
    pipe(body, metal, [0.325, 0.164, 1.27], [0.325, 0.164, 1.549], 0.051)
    pipe(body, dark, [0.325, 0.164, 1.55], [0.325, 0.164, 1.554], 0.039)
  } else if (id === 1) {
    shell(
      body,
      paint,
      [
        [-2.2, 0.72, 0.166, 0.41],
        [-2.08, 0.87, 0.146, 0.546],
        [-1.72, 0.913, 0.145, 0.69],
        [-1.25, 0.931, 0.13, 0.747],
        [-0.76, 0.875, 0.118, 0.74],
        [0.1, 0.847, 0.105, 0.76],
        [0.81, 0.94, 0.13, 0.817],
        [1.28, 0.94, 0.114, 0.841],
        [1.72, 0.927, 0.125, 0.79],
        [2.054, 0.871, 0.174, 0.743],
        [2.14, 0.79, 0.316, 0.72],
      ],
      0.41,
    )
    shell(
      body,
      glass,
      [
        [-1.12, 0.642, 0.66, 0.738],
        [-0.384, 0.657, 0.69, 1.094],
        [-0.1, 0.657, 0.695, 1.151],
        [0.527, 0.641, 0.715, 1.128],
        [1.45, 0.615, 0.754, 0.835],
      ],
      0.5,
    )
    shell(
      body,
      paint,
      [
        [-0.383, 0.472, 1.073, 1.109],
        [-0.22, 0.577, 1.09, 1.171],
        [0.446, 0.573, 1.1, 1.172],
        [0.68, 0.481, 1.058, 1.132],
      ],
      0.43,
    )
    for (const s of [-1, 1]) {
      for (let z of [-1.278, 1.278]) {
        let arch = put(body, new T.TorusGeometry(0.365, 0.053, 9, 24, pi), paint, s * 0.908, 0.332, z)
        arch.rotation.y = pi / 2
      }
      pipe(body, paint, [s * 0.757, 0.721, -1.112], [s * 0.55, 1.114, -0.303], 0.04)
      pipe(body, paint, [s * 0.612, 1.082, 0.625], [s * 0.755, 0.745, 1.55], 0.079)
      ball(body, paint, s * 0.961, 0.81, -0.66, 0.127, 0.064, 0.11)
      pipe(body, carbon, [s * 0.748, 0.77, -0.7], [s * 0.98, 0.795, -0.69], 0.033)
      box(body, carbon, s * 0.881, 0.132, 0, 0.092, 0.087, 1.65)
      box(body, carbon, s * 0.51, 0.585, 2.104, 0.666, 0.186, 0.079)
      box(body, lamps, s * 0.535, 0.62, 2.15, 0.569, 0.041, 0.045)
      box(body, lamps, s * 0.766, 0.585, 2.163, 0.031, 0.1, 0.041).rotation.z = s * 0.48
      box(body, white, s * 0.619, 0.525, -2.066, 0.413, 0.041, 0.095).rotation.y = s * -0.25
      box(body, carbon, s * 0.465, 0.994, 1.835, 0.037, 0.515, 0.131).rotation.x = 0.23
      box(body, carbon, s * 0.97, 1.207, 1.876, 0.026, 0.186, 0.432)
      for (let n = 0; n < 3; n++)
        box(body, dark, s * (0.659 + n * 0.066), 0.325, 2.126, 0.034, 0.18, 0.171)
      pipe(body, metal, [s * 0.527, 0.303, 2.013], [s * 0.527, 0.303, 2.215], 0.078)
      pipe(body, dark, [s * 0.527, 0.303, 2.21], [s * 0.527, 0.303, 2.223], 0.064)
      stripe(
        body,
        ivory,
        [
          [-2.218, 0.42],
          [-2.082, 0.568],
          [-1.722, 0.703],
          [-1.26, 0.764],
          [-0.956, 0.758],
        ],
        s * 0.118,
        0.164,
      )
      stripe(
        body,
        ivory,
        [
          [-0.329, 1.136],
          [-0.22, 1.185],
          [0.45, 1.185],
          [0.65, 1.154],
        ],
        s * 0.118,
        0.164,
      )
      stripe(
        body,
        ivory,
        [
          [1.35, 0.881],
          [1.74, 0.81],
          [2.075, 0.761],
          [2.156, 0.72],
          [2.156, 0.432],
        ],
        s * 0.118,
        0.164,
      )
      mark(body, '23', s * 0.862, 0.5, 0, 0.56, 0.27, '#0d4fba', '#fff', (s * pi) / 2)
    }
    box(body, carbon, 0, 1.214, 1.88, 1.963, 0.067, 0.312).rotation.x = -0.14
    box(body, dark, 0, 0.243, 2.093, 1.618, 0.224, 0.151)
    box(body, carbon, 0, 0.136, -2.085, 1.841, 0.076, 0.326)
    mark(body, 'GT 1898', 0, 0.49, 2.176, 0.415, 0.15, '#15212d', '#edf6fc')
  } else {
    shell(
      body,
      paint,
      [
        [-2.33, 0.142, 0.206, 0.325],
        [-1.604, 0.197, 0.235, 0.518],
        [-0.727, 0.306, 0.193, 0.591],
        [-0.211, 0.395, 0.178, 0.644],
        [0.5, 0.412, 0.153, 0.71],
        [1.309, 0.329, 0.128, 0.537],
        [1.961, 0.187, 0.134, 0.429],
      ],
      0.65,
    )
    box(body, dark, 0, 0.115, 0.138, 1.556, 0.082, 2.48)
    ball(body, carbon, 0, 0.617, -0.106, 0.302, 0.113, 0.527)
    ball(body, ivory, 0, 0.733, -0.02, 0.191, 0.221, 0.214)
    ball(body, dark, 0, 0.758, -0.093, 0.193, 0.09, 0.171)
    shell(
      body,
      paint,
      [
        [0.215, 0.127, 0.635, 0.955],
        [0.373, 0.209, 0.633, 1.011],
        [0.82, 0.144, 0.6, 0.898],
        [1.547, 0.084, 0.307, 0.674],
      ],
      0.7,
    )
    for (const s of [-1, 1]) {
      ball(body, paint, s * 0.453, 0.337, 0.061, 0.335, 0.203, 1.16)
      box(body, carbon, s * 0.69, 0.363, -0.774, 0.161, 0.247, 0.474).rotation.z = s * 0.14
      for (let z of [-1.53, 1.53])
        for (let dy of [0.185, 0.394]) {
          pipe(body, carbon, [0, dy, z - 0.336], [s * 0.816, 0.32, z], 0.033)
          pipe(body, carbon, [0, dy, z + 0.36], [s * 0.816, 0.32, z], 0.033)
        }
      pipe(body, dark, [s * 0.273, 0.651, 0.248], [s * 0.274, 0.863, 0.048], 0.034)
      pipe(body, dark, [s * 0.274, 0.863, 0.048], [0, 0.792, -0.465], 0.034)
      box(body, paint, s * 0.819, 0.756, 1.961, 0.045, 0.596, 0.526)
      box(body, paint, s * 0.91, 0.184, -2.141, 0.053, 0.233, 0.386)
      box(body, dark, s * 0.169, 0.526, 1.948, 0.033, 0.691, 0.1)
    }
    box(body, carbon, 0, 0.213, -2.134, 1.85, 0.068, 0.386).rotation.x = 0.15
    pipe(body, dark, [0, 0.64, -0.491], [0, 0.798, -0.46], 0.025)
    box(body, dark, 0, 0.955, 1.94, 1.649, 0.167, 0.41)
    box(body, dark, 0, 0.77, 1.892, 1.64, 0.073, 0.408)
    box(body, dark, 0, 0.133, 1.771, 1.28, 0.106, 0.581)
    pipe(body, metal, [0, 0.545, 1.636], [0, 0.465, 2.095], 0.089)
    pipe(body, dark, [0, 0.465, 2.08], [0, 0.465, 2.108], 0.069)
    box(body, lamps, 0, 0.264, 2.155, 0.13, 0.15, 0.035)
  }
  const texture = new T.CanvasTexture(
    canvas(128, 128, (c, w, h) => {
      const g = c.createRadialGradient(64, 64, 5, 64, 64, 64)
      g.addColorStop(0, '#000d')
      g.addColorStop(0.58, '#0009')
      g.addColorStop(1, '#0000')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
    }),
  )
  const shade = put(
    root,
    new T.PlaneGeometry(id ? 3.5 : 2.86, id ? 6.6 : 4.7),
    new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    0,
    0.026,
    0,
  )
  shade.rotation.x = -pi / 2
  shade.castShadow = false
  return { root, body, wheels, lamps }
}
export function setCar(model, r, braking) {
  const { s, x, steer, speed, vx } = r
  const q = point(s, x, 0.028)
  const heading = direction(s)
  const tilt = Math.atan((heightAt(s + 2) - heightAt(s - 2)) / 4)
  model.root.position.set(...q)
  model.root.rotation.set(tilt, pi - heading - Math.atan2(vx, Math.max(14, speed)) * 0.43, 0, 'YXZ')
  model.body.rotation.z = clamp(steer * 0.014 + curvature(s) * speed * 0.034, -0.04, 0.04)
  model.body.rotation.x = braking && speed > 3 ? -0.013 : 0
  model.body.position.y = 0.003 * Math.sin(s * 1.1) * Math.min(1, speed * 0.08)
  model.lamps.color.setHex(braking ? 0xff6340 : 0xe60f08)
  for (const w of model.wheels) {
    w.spin.rotation.x = -s / w.r
    if (w.front) w.pivot.rotation.y = -steer * 0.17
  }
}
