import * as T from '../vendor/three/three.module.min.js'
import { vehicle, setCar } from './vehicles.js'
import { mountain } from './mountain.js'
import { point, direction, heightAt, curvature, distanceAt, clamp, LENGTH } from './rally.js'
import { random } from './scenery.js'
const V = T.Vector3,
  pi = Math.PI
const at = (...args) => new V(...point(...args))
const presets = [
  [0x548eca, 0xe5f2f3, 0xe5f2ff, 0xa88768, 1.58, 0xffefd7, 2.24, 0.000159],
  [0x4d6375, 0xaebeca, 0xd4e1f4, 0xa6a7a5, 1.88, 0xe6e8ed, 0.72, 0.0029],
  [0x849aaf, 0xe0e8ed, 0xeaf0ff, 0xe8ecf1, 1.83, 0xfff9f0, 1.02, 0.00365],
  [0x03051a, 0x243451, 0x96b6fb, 0x5c6381, 0.55, 0xd0e7ff, 0.27, 0.0058],
]
function sky(theme, night) {
  const [zenith, horizon] = theme
  const mesh = new T.Mesh(
    new T.SphereGeometry(16000, 32, 14),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        zenith: { value: new T.Color(zenith) },
        horizon: { value: new T.Color(horizon) },
        night: { value: night ? 1 : 0 },
      },
      vertexShader: `varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray;
    uniform vec3 zenith;
    uniform vec3 horizon;
    uniform float night;
    float hash(vec2 p){return fract(sin(dot(p,vec2(23.17,71.19)))*3939.127);}
    float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
    void main(){
      vec3 d=normalize(ray);float up=clamp(d.y,0.,1.);
      vec3 rgb=mix(horizon,zenith,smoothstep(-.075,.62,up));
      vec2 p=d.xz/(up+.058)*2.1;
      float c=noise(p)*.55+noise(p*2.9)*.26+noise(p*6.4)*.13+noise(p*16.)*.06;
      rgb=mix(rgb,mix(vec3(1.),vec3(.06,.081,.13),night),smoothstep(.555,.74,c)*smoothstep(.02,.21,up)*.83);
      float sun=max(dot(d,normalize(vec3(-.69,.55,.47))),0.);
      rgb+=vec3(1.,.87,.63)*(pow(sun,420.)*.59+pow(sun,20.)*.23)*(1.-night);
      if(night>.5&&up>.04){float spark=hash(floor((d.xz/(up+.5))*430.));rgb+=step(.99951,spark)*.53;}
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  mesh.renderOrder = -50
  mesh.frustumCulled = false
  return mesh
}
function precipitation(snow) {
  const R = random(269),
    amount = snow ? 1480 : 1150
  const arr = new Float32Array(amount * (snow ? 3 : 6))
  const geo = new T.BufferGeometry(),
    pos = new T.BufferAttribute(arr, 3)
  for (let i = 0; i < amount; i++) {
    const j = i * (snow ? 3 : 6)
    arr[j] = R() * 40 - 20
    arr[j + 1] = R() * 18 - 8
    arr[j + 2] = R() * 40 - 20
  }
  pos.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', pos)
  const obj = snow
    ? new T.Points(
        geo,
        new T.PointsMaterial({
          color: 0xffffff,
          size: 0.048,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      )
    : new T.LineSegments(
        geo,
        new T.LineBasicMaterial({
          color: 0xc2e0fa,
          transparent: true,
          opacity: 0.41,
          depthWrite: false,
        }),
      )
  obj.frustumCulled = false
  const prev = new V()
  obj.userData.step = (dt, p, t) => {
    let dx = p.x - prev.x,
      dz = p.z - prev.z,
      dy = p.y - prev.y
    prev.copy(p)
    obj.position.copy(p)
    for (let i = 0; i < arr.length; i += snow ? 3 : 6) {
      arr[i] = ((arr[i] + (snow ? Math.sin(i + t) : 2.5) * dt - dx + 40020) % 40) - 20
      arr[i + 1] = ((arr[i + 1] - (snow ? 2.45 : 21) * dt - dy + 18008) % 18) - 8
      arr[i + 2] = ((arr[i + 2] + 0.82 * dt - dz + 40020) % 40) - 20
      if (!snow) {
        arr[i + 3] = arr[i] - 0.057
        arr[i + 4] = arr[i + 1] + 0.51
        arr[i + 5] = arr[i + 2]
      }
    }
    pos.needsUpdate = true
  }
  return obj
}
// When the road is too small to see under the canopy, trace the race line
// at its real elevation. The ribbon and locator are confined to the drone.
function routeOverlay(scene) {
  const layer = {
    depthTest: false,
    depthWrite: false,
    transparent: true,
    fog: false,
    side: T.DoubleSide,
  }
  const ring = new T.Mesh(
    new T.RingGeometry(0.76, 1, 40),
    new T.MeshBasicMaterial({ ...layer, color: 0xfff9d9 }),
  )
  const g = new T.BufferGeometry(),
    indices = []
  const n = Math.ceil(LENGTH / 3) + 1
  for (let j = 2; j < n * 2; j += 2) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  g.setIndex(indices)
  const positions = new T.BufferAttribute(new Float32Array(n * 6), 3)
  g.setAttribute('position', positions)
  const ribbon = new T.Mesh(g, new T.MeshBasicMaterial({ ...layer, color: 0xff542e }))
  ribbon.name = 'Route highlight'
  ring.name = 'Selected location'
  ribbon.frustumCulled = false
  ribbon.renderOrder = 40
  ring.renderOrder = 41
  scene.add(ribbon, ring)
  let prev = 0
  return (drone, s, zoom, camera, highlight) => {
    ring.visible = drone && highlight && zoom > 32
    ribbon.visible = drone && highlight
    if (!drone) return
    ring.position.copy(at(s, 0, 0.7))
    ring.quaternion.copy(camera.quaternion)
    ring.scale.setScalar(zoom * 0.026)
    if (ribbon.visible && zoom !== prev) {
      ribbon.material.opacity = 0.48 + 0.47 * clamp((zoom - 64) / 135, 0, 1)
      const width = Math.max(0.15, zoom * 0.0038)
      for (let j = 0; j < n; j++) {
        const m = Math.min(LENGTH, 3 * j)
        positions.setXYZ(j * 2, ...point(m, -width, 0.55))
        positions.setXYZ(j * 2 + 1, ...point(m, width, 0.55))
      }
      positions.needsUpdate = true
      prev = zoom
    }
  }
}
export function buildScene(race, ghost) {
  const { night, weather, car } = race.options,
    theme = presets[night ? 3 : weather]
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, 1.6, 0.105, 20500)
  scene.background = new T.Color(theme[1])
  scene.fog = new T.FogExp2(theme[1], theme[7])
  const atmosphere = sky(theme, night)
  const ambient = new T.HemisphereLight(theme[2], theme[3], theme[4])
  const sun = new T.DirectionalLight(theme[5], theme[6])
  sun.castShadow = !night && weather === 0
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -44, right: 44, bottom: -44, top: 44, near: 1, far: 214 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.036
  sun.shadow.bias = -0.00022
  const { world, trees, detail } = mountain(race.options)
  const model = vehicle(car)
  scene.add(world, model.root, atmosphere, ambient, sun, sun.target)
  let lamps = []
  if (night) {
    for (let sign of [-1, 1]) {
      const light = new T.SpotLight(0xfff0d7, [330, 255, 124][weather], 102, 0.49, 0.8, 1.29)
      scene.add(light, light.target)
      lamps.push(light)
    }
  }
  const flakes = weather ? precipitation(weather === 2) : null
  if (flakes) scene.add(flakes)
  let rival = null
  if (ghost) {
    rival = model.root.clone(true)
    const m = new T.MeshBasicMaterial({
      color: 0x9fe5ee,
      transparent: true,
      opacity: 0.23,
      depthWrite: false,
    })
    rival.traverse((x) => {
      if (x.isMesh) {
        x.material = m
        x.castShadow = false
      }
    })
    scene.add(rival)
  }
  return {
    scene,
    camera,
    atmosphere,
    model,
    sun,
    lamps,
    flakes,
    trees,
    detail,
    rival,
    ambient,
    theme,
    overlay: routeOverlay(scene),
  }
}
export function updateScene(view, dt, input) {
  const { scene, camera, atmosphere, race, model, sun, lamps, flakes, rival, ghost, trees, detail } =
    view
  const { s, speed, x, options } = race
  view.elapsed += dt
  setCar(model, race, input.brake)
  const a = direction(s)
  const portrait = camera.aspect < 1
  const yaw = clamp(direction(s + 8) - a, -0.54, 0.54)
  const dv = speed / race.car.top
  const bonnet = view.mode === 1,
    elevated = view.mode === 2
  const distance = (options.car === 0 ? 5.68 : 6.64) + dv * 0.51
  const back = distance * (portrait ? 1.12 : 1) + (1 - clamp(s / 15, 0, 1)) ** 2 * 4.25
  const off = x * 0.78
  let target
  if (view.mode === 3) {
    const phi = view.bearing || 0,
      height = view.zoom || 80
    camera.position
      .copy(at(s, 0, height))
      .add(new V(Math.sin(phi) * height * 0.92, 0, Math.cos(phi) * height * 0.92))
    target = at(s)
  } else if (bonnet) {
    camera.position.copy(at(s + 0.56, x, options.car === 0 ? 1.27 : 1.04))
    camera.position.y += 0.007 * Math.sin(s * 0.89)
    target = at(s + 12, x * 0.96, 0.94)
  } else if (elevated) {
    camera.position.copy(at(s - 10, x * 0.5, 5.25))
    target = at(s + 9, 0.25 * x, 0.35)
  } else {
    // Use the previous section of the real road to keep the camera inside hairpins.
    camera.position.copy(at(s - back, off, (options.car === 0 ? 2.37 : 2.55) + (portrait ? 0.37 : 0)))
    const fwd = new V(-Math.sin(a + yaw * 0.29), 0, Math.cos(a + yaw * 0.29))
    target = at(s, x * 0.8, s < 20 ? 0.58 + 1.6 * (1 - s / 20) : 0.58).addScaledVector(fwd, 9)
    target.y += heightAt(s + 9) - heightAt(s)
    if (portrait) target.y -= 0.53
  }
  const shake = race.impact
  camera.position.x += Math.sin(view.elapsed * 137) * shake * 0.075
  camera.position.y += Math.sin(view.elapsed * 165) * shake * 0.052
  const fov = (portrait ? 68 : 54) + (bonnet ? 12 : elevated ? 2 : 0) + dv * 6.4
  const near = view.mode === 3 ? Math.max(0.5, view.zoom * 0.09) : 0.105
  if (Math.abs(camera.fov - fov) > 0.02 || camera.near !== near) {
    camera.near = near
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
  camera.lookAt(target)
  camera.rotateZ(clamp(curvature(s) * speed * 0.012, -0.026, 0.026))
  const drone = view.mode === 3
  view.overlay(drone, s, view.zoom, camera, view.highlight !== false)
  scene.fog.density = drone ? Math.min(0.00023, 0.37 / view.zoom) : view.theme[7]
  view.ambient.intensity = drone && options.night ? 1.55 : view.theme[4]
  if (flakes) flakes.visible = !drone
  model.root.visible = !bonnet
  atmosphere.position.copy(camera.position)
  const aim = at(s + 14)
  if (aim.distanceToSquared(sun.target.position) > 7 * 7) {
    sun.target.position.copy(aim)
    sun.position.copy(aim).add(new V(-59, 83, 42))
    sun.shadow.needsUpdate = true
    if (view.renderer) view.renderer.shadowMap.needsUpdate = true
  }
  for (const [j, l] of lamps.entries()) {
    const side = j ? 1 : -1
    l.position.copy(at(s + 1.85, x + side * 0.54, 0.76))
    l.target.position.copy(at(s + 22, 0.43 * x + side * 2.9, 0.05))
  }
  if (flakes) flakes.userData.step(dt, camera.position, view.elapsed)
  if (rival) {
    const where = distanceAt(ghost, race.t),
      d = where - s
    rival.visible = d > 3 && d < 160
    if (rival.visible) {
      rival.position.copy(at(where, 0, 0.03))
      rival.rotation.set(
        Math.atan((heightAt(where + 2) - heightAt(where - 2)) / 4),
        pi - direction(where),
        0,
        'YXZ',
      )
    }
  }
  for (const tile of trees.children) {
    const b = tile.geometry.boundingSphere
    const dist = b.center.distanceTo(camera.position) - b.radius
    tile.visible = dist < (drone ? 630 + view.zoom * 1.65 : options.night ? 320 : 720)
    tile.castShadow = dist < 73
  }
  for (const tile of detail.children) {
    const b = tile.boundingSphere
    tile.visible =
      b.center.distanceTo(camera.position) - b.radius < (drone ? 510 + view.zoom * 1.6 : 510)
  }
}
let renderer
export class View {
  constructor(target, race, ghost) {
    this.target = target
    this.race = race
    this.ghost = ghost
    this.elapsed = 0
    this.mode = 0
    this.highlight = true
    this.zoom = 92
    this.resolution = 1
    this.slowFrames = 0
    if (!renderer) {
      renderer = new T.WebGLRenderer({
        canvas: target,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      })
      renderer.outputColorSpace = T.SRGBColorSpace
      renderer.shadowMap.type = T.PCFSoftShadowMap
      renderer.shadowMap.autoUpdate = false
    }
    this.renderer = renderer
    Object.assign(this, buildScene(race, ghost))
    renderer.toneMapping = race.options.night ? T.ReinhardToneMapping : T.NoToneMapping
    renderer.toneMappingExposure = race.options.night ? 1.38 : 1
    renderer.shadowMap.enabled = this.sun.castShadow
    renderer.shadowMap.needsUpdate = true
    this.resize()
  }
  resize() {
    const t = this.target,
      w = Math.max(1, t.clientWidth),
      h = Math.max(1, t.clientHeight)
    const factor =
      this.resolution * Math.min(window.devicePixelRatio || 1, Math.sqrt(1760000 / (w * h)), 1.6)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(factor)
    this.renderer.setSize(w, h, false)
  }
  draw(dt, input) {
    // On slower GPUs reduce raster load gradually without changing the simulation.
    if (this.mode !== 3 && dt > 0 && this.resolution > 0.63) {
      this.slowFrames = dt > 0.039 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2)
      if (this.slowFrames >= 36) {
        this.slowFrames = 0
        this.resolution = Math.max(0.62, this.resolution - 0.16)
        this.resize()
      }
    }
    updateScene(this, dt, input)
    this.renderer.render(this.scene, this.camera)
  }
  dispose() {
    const shapes = new Set(),
      mats = new Set(),
      maps = new Set()
    this.scene.traverse((obj) => {
      if (obj.geometry) shapes.add(obj.geometry)
      if (obj.material) {
        mats.add(obj.material)
        if (obj.material.map) maps.add(obj.material.map)
      }
      if (obj.isInstancedMesh) obj.dispose()
    })
    for (const res of [...shapes, ...mats, ...maps]) res.dispose()
    this.sun.shadow.dispose()
    this.renderer.renderLists.dispose()
  }
}
