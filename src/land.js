import { span, sampleTile } from './terrain.js'
import * as T from 'three'
import { HDRLoader } from '../vendor/HDRLoader.js'
import { clamp, smooth, random } from './course.js'
import { skyVS, skyFS, waterVS, waterFS, turfShader } from './shaders.js'
const V = T.Vector3,
  C = T.Color
const maps = ['grass_ground', 'forest_floor'].flatMap((n) =>
  ['diff', 'nor_gl', 'rough'].map((s) => './assets/textures/' + n + '_' + s + '.webp'),
)
let cache
export function landAssets() {
  if (!cache)
    cache = Promise.all([
      new HDRLoader().loadAsync('./assets/textures/sky.hdr'),
      ...maps.map((file) => new T.TextureLoader().loadAsync(file)),
    ])
  return cache
}
export const times = [
  'Sunrise',
  'Morning',
  'Midday',
  'Afternoon',
  'Golden hour',
  'Sunset',
  'Blue hour',
  'Night',
]
export const weathers = [
  'Clear',
  'Partly cloudy',
  'Overcast',
  'Morning fog',
  'Light rain',
  'Heavy rain',
  'Thunderstorm',
  'Snow',
  'Strong wind',
]
export function disposeGroup(o) {
  let g = new Set(),
    m = new Set(),
    t = new Set()
  o.traverse((v) => {
    if (v.isInstancedMesh) v.dispose()
    if (v.geometry) g.add(v.geometry)
    if (v.material)
      for (let mat of [v.material].flat()) {
        m.add(mat)
        if (mat.map?.isCanvasTexture) t.add(mat.map)
      }
  })
  g.forEach((a) => a.dispose())
  m.forEach((a) => a.dispose())
  t.forEach((a) => a.dispose())
  o.removeFromParent()
}
export function makeLand(scene, renderer, world, cfg, [hdr, ...maps]) {
  const q = cfg.quality,
    b = world.biome,
    w = weathers.indexOf(cfg.weather),
    desert = b === 4,
    snow = world.frozen
  const alpine = b === 1 || b === 9,
    coast = b === 3,
    wet = w >= 4 && w <= 6,
    cloud = [0, 0.12, 0.82, 0.45, 0.65, 0.91, 0.96, 0.65, 0.26][w]
  const sun = new T.DirectionalLight(),
    hemi = new T.HemisphereLight(0xe1f1ff, 0xa9a781, 1.45)
  scene.add(sun, sun.target, hemi)
  for (const [i, map] of maps.entries()) {
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    if (i % 3 === 0) map.colorSpace = T.SRGBColorSpace
  }
  hdr.mapping = T.EquirectangularReflectionMapping
  hdr.wrapS = T.RepeatWrapping
  scene.environment = hdr
  const radius = [103, 132, 158, 195, 224][q]
  const basemat = new T.MeshStandardMaterial({
    vertexColors: true,
    map: maps[0],
    normalMap: maps[1],
    normalScale: new T.Vector2(0.54, 0.54),
    roughnessMap: maps[2],
    roughness: wet ? 0.59 : 1,
  })
  basemat.onBeforeCompile = (s) => turfShader(s, maps)
  const uni = {
    panorama: { value: hdr },
    sun: { value: new V() },
    high: { value: new C() },
    low: { value: new C() },
    lightColor: { value: new C() },
    time: { value: 0 },
    cloud: { value: cloud },
    day: { value: 1 },
    gust: { value: wet ? 2 : 1 },
    ice: { value: snow ? 1 : 0 },
    ripples: { value: maps[4] },
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(570, 40, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      vertexShader: skyVS,
      fragmentShader: skyFS,
      uniforms: uni,
      depthWrite: false,
    }),
  )
  sky.renderOrder = -5
  scene.add(sky)
  const wm = new T.ShaderMaterial({
    uniforms: uni,
    vertexShader: waterVS,
    fragmentShader: waterFS,
    transparent: true,
    side: T.DoubleSide,
  })
  const water = new T.Group()
  scene.add(water)
  let waters = 0
  function waterBodies() {
    for (; waters < world.water.length; waters++) {
      let p = world.water[waters],
        geo = new T.PlaneGeometry(2 * p.rx * 1.13, 2 * p.rz * 1.14, 52, 2).rotateX(-Math.PI / 2)
      let a = geo.attributes.position
      for (let i = 0; i < a.count; i++) {
        let u = a.getX(i) / p.rx
        a.setZ(i, a.getZ(i) * Math.sqrt(Math.max(0, 1 - (u / 1.13) ** 2)) + p.wave * Math.sin(u * 5))
      }
      const mesh = new T.Mesh(geo, wm)
      mesh.position.set(p.x, p.y + 0.018, p.z)
      water.add(mesh)
    }
  }
  waterBodies()
  if (coast) {
    let ocean = new T.Mesh(new T.PlaneGeometry(470, 4500).rotateX(-Math.PI / 2), wm)
    ocean.position.set(-252, -3.1, 0)
    water.add(ocean)
  }
  sun.castShadow = true
  sun.shadow.mapSize.setScalar([768, 1280, 1792, 2048, 3072][q])
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 0.1, far: 145 })
  sun.shadow.bias = -0.00018
  sun.shadow.normalBias = 0.032
  sun.shadow.radius = 2
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  scene.fog = new T.FogExp2(0xd7e9ea, 0.008)
  function setSun(hour) {
    const a = (hour * Math.PI) / 6,
      dy = Math.max(0.12, Math.sin(a)),
      day = 0.15 + 0.85 * smooth(-0.4, 0.2, Math.sin(a)),
      warm = 1 - smooth(0.08, 0.68, dy)
    const dir = uni.sun.value.set(Math.cos(a), dy * 1.13, -0.72).normalize()
    uni.day.value = day
    sun.color
      .set(0xfff7e0)
      .lerp(new C(0xffaa65), warm)
      .lerp(new C(0xc1d4fc), 1 - day)
    sun.intensity = (3.25 - warm * 0.54) * (1 - 0.78 * cloud) * day
    hemi.intensity = (1.34 + 0.18 * cloud - 0.24 * warm) * day
    scene.environmentIntensity = 0.22 * day
    hemi.color.set(0xe1f1ff).lerp(new C(0x627ebb), 1 - day)
    uni.high.value.set(0x4a9bd6).lerp(new C(0x446599), warm).multiplyScalar(day)
    uni.low.value
      .set(0xd3eaf2)
      .lerp(new C(0xffb179), warm)
      .multiplyScalar(day * 1.3)
    uni.lightColor.value.copy(sun.color)
    scene.fog.color
      .set(b === 6 ? 0xc1dbca : 0xcadce6)
      .lerp(new C(0xffcf94), warm * 0.68)
      .multiplyScalar(day)
    scene.fog.density =
      [0.0064, 0.007, 0.009, 0.027, 0.012, 0.022, 0.026, 0.014, 0.008][w] * (b === 6 ? 1.43 : 1)
    return dir
  }
  const hours = [0.43, 1.72, 3, 4.65, 5.15, 5.65, 6.18, 7.3],
    start = hours[times.indexOf(cfg.time)]
  setSun(start)
  // Layered distant ridgelines beyond the playable heightfield.
  const ranges = new T.Group()
  scene.add(ranges)
  for (let l = 0; l < 2; l++) {
    const verts = [],
      colors = [],
      idx = []
    for (let j = 0; j <= 256; j++) {
      let a = (j * Math.PI) / 128,
        x = Math.cos(a),
        z = Math.sin(a),
        s =
          Math.cos(7 * a + world.seed + l) * 0.5 +
          Math.cos(a * 16) * 0.21 +
          Math.sin(a * 29) * 0.13 +
          Math.sin(a * 59) * 0.08 +
          Math.sin(a * 123) * 0.04
      let h = desert ? 16 + Math.round((s + 1) * 2.7) * 7 : (1 + s) * ((alpine ? 44 : 12) + l * 8)
      if (coast && x < -0.2) h = -10
      for (let k = 0; k < 6; k++) {
        const r = radius * 0.78 + 65 * l + k * 10 + 3 * Math.sin(16 * a + k)
        verts.push(x * r, k === 0 ? -24 : h * (k / 5) ** 1.6, z * r)
        let c = new C(
          alpine && h * k > 220 ? 0xe6eff4 : desert ? 0xad5a3d : alpine ? 0x53636d : 0x285144,
        ).multiplyScalar(0.55 + k * 0.075)
        colors.push(c.r, c.g, c.b)
        const n = j * 6 + k
        if (k && j) idx.push(n - 7, n - 6, n, n - 7, n, n - 1)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    ranges.add(
      new T.Mesh(
        geo,
        new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true }),
      ),
    )
  }
  const tiles = new Map()
  let worker = null
  function tile(i, j, data = sampleTile(world, i, j)) {
    const geo = new T.PlaneGeometry(span, span, span, span).rotateX(-Math.PI / 2)
    const { position: pos, uv } = geo.attributes,
      { heights, colors, soil } = data
    for (let v = 0; v < pos.count; v++) {
      uv.setXY(v, (i * span + pos.getX(v)) * 0.27, (j * span + pos.getZ(v)) * 0.27)
      pos.setY(v, heights[v])
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setAttribute('dirt', new T.Float32BufferAttribute(soil, 1))
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, basemat)
    mesh.position.set(i * span, 0, j * span)
    mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }
  let pending = [],
    cx,
    cz,
    busy = 0,
    known = world.holes.length
  const extent = Math.ceil(radius / span)
  try {
    worker = new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      busy--
      const { a, b, key, count, tile: values } = data
      if (count === world.holes.length && !tiles.has(key) && Math.hypot(cx - a, cz - b) <= extent + 1)
        tiles.set(key, tile(a, b, values))
    }
    worker.onerror = () => {
      worker.terminate()
      worker = null
      cx = undefined
      busy = 0
    }
    worker.postMessage({ cfg })
  } catch {
    worker?.terminate()
    worker = null
  }
  function stream(x, z) {
    let i = Math.round(x / span),
      j = Math.round(z / span)
    if (known !== world.holes.length) {
      for (const t of tiles.values()) {
        t.removeFromParent()
        t.geometry.dispose()
      }
      tiles.clear()
      cx = undefined
      known = world.holes.length
    }
    if (i !== cx || j !== cz) {
      cx = i
      cz = j
      pending = []
      let k = extent
      for (const [key, t] of tiles)
        if (Math.hypot(t.position.x - x, t.position.z - z) > radius + 54) {
          scene.remove(t)
          t.geometry.dispose()
          tiles.delete(key)
        }
      for (let a = i - k; a <= i + k; a++)
        for (let b = j - k; b <= j + k; b++) {
          let d = Math.hypot(a - i, b - j),
            key = a + ',' + b
          if (d <= k && !tiles.has(key)) pending.push({ a, b, d, key })
        }
      pending.sort((a, b) => a.d - b.d)
    }
    let budget = worker ? 0 : 2
    while (pending.length && (budget-- > 0 || pending[0].d < 2.6)) {
      let { a, b, key } = pending.shift()
      if (!tiles.has(key)) tiles.set(key, tile(a, b))
    }
    while (worker && busy < 5 && pending.length) {
      const job = pending.shift()
      busy++
      worker.postMessage({ ...job, count: known })
    }
  }
  const rain = new T.BufferGeometry(),
    rng = random(world.seed),
    flakes = w === 7 || b === 8 || cfg.season === 'Autumn',
    points = []
  for (let n = 0; n < (wet || w === 7 ? 1300 : 116); n++)
    points.push((rng() - 0.5) * 32, rng() * 18, (rng() - 0.5) * 32)
  rain.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const dust = new T.Points(
    rain,
    new T.PointsMaterial({
      size: flakes ? 0.064 : wet ? 0.038 : 0.032,
      transparent: true,
      depthWrite: false,
      opacity: wet ? 0.39 : 0.63,
      color: flakes && w !== 7 ? 0xff9829 : wet ? 0xdef4ff : 0xfff8d6,
    }),
  )
  scene.add(dust)
  return {
    waterBodies,
    update(camera, t, dt, focus) {
      let { x, y, z } = camera.position
      stream(x, z)
      sky.position.copy(camera.position)
      ranges.position.set(x, 0, z)
      const dir = setSun(cfg.cycle ? (start + t / 100) % 7.5 : start)
      sun.target.position.copy(focus)
      sun.position.copy(focus).addScaledVector(dir, 77)
      uni.time.value = t
      const wind = world.wind(x, y, z, t)
      dust.position.set(x, y - 4, z)
      let data = rain.attributes.position
      for (let j = 0; j < data.count; j++)
        data.setXYZ(
          j,
          ((data.getX(j) + 16 + wind.x * dt * 0.46 + 32) % 32) - 16,
          (data.getY(j) - dt * (wet ? 12 : flakes ? 1.02 : 0.28) + 18) % 18,
          ((data.getZ(j) + 16 + wind.z * dt * 0.48 + 32) % 32) - 16,
        )
      data.needsUpdate = true
      if (w === 6 && Math.sin(t * 0.8) > 0.996) sun.intensity += Math.max(0, Math.sin(t * 51)) * 2.7
    },
    dispose() {
      worker?.terminate()
      sun.shadow.dispose()
      wm.dispose()
      basemat.dispose()
    },
  }
}
