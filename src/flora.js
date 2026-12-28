import * as T from 'three'
import { canopyLight } from './sunbeams.js'
import { plantMap, rng } from './botany.js'
import { specimen, impostors, photograph } from './nursery.js'

const TAU = 2 * Math.PI
const hash = (x, z, s) => Math.imul(x, 19759731) ^ Math.imul(z, 914137) ^ s
const key = (x, z) => x * 1048576 + z
const density = [0.84, 0.54, 0.39, 0.22, 0.18, 0.28, 0.9, 0.21, 0.79, 0.62]
const assortment = [
  ['fir', 'fir', 'oak', 'birch', 'fir', 'oak', 'fir', 'birch', 'fir', 'dead'],
  ['fir', 'fir', 'fir', 'birch', 'fir', 'fir', 'dead'],
  ['birch', 'oak', 'fir', 'oak', 'birch'],
  ['palm', 'palm', 'fir', 'palm'],
  ['cactus'],
  ['oak', 'birch', 'oak', 'oak', 'fir'],
  ['jungle', 'palm', 'jungle', 'jungle', 'palm'],
  ['oak', 'oak', 'birch', 'oak'],
  ['oak', 'birch', 'oak', 'fir', 'birch', 'oak'],
  ['fir', 'fir', 'birch', 'fir', 'dead'],
]

// A grass clump has seven independent arcing blades. Vertex tint simulates
// ambient occlusion at the soil and translucent chlorophyll towards the tip.
function blades() {
  const geom = new T.BufferGeometry(),
    R = rng(3233482)
  const p = [],
    n = [],
    c = [],
    flex = [],
    idx = [],
    uv = []
  for (let j = 0; j < 7; j++) {
    const a = j * 2.4,
      X = Math.cos(a),
      Z = Math.sin(a)
    const ox = (R() - 0.5) * 0.28,
      oz = (R() - 0.5) * 0.28
    const height = 0.18 + R() * 0.19,
      w = 0.006 + R() * 0.006
    const tone = 0.56 + R() * 0.42
    for (const [u, h] of [
      [-1, 0],
      [1, 0],
      [-1, 0.54],
      [1, 0.54],
      [0, 1],
    ]) {
      const t = 0.072 * h * h,
        b = u * w * (1 - 0.77 * h)
      p.push(ox + t * X + b * Z, height * h - 0.021, oz + t * Z - b * X)
      n.push(X * 0.61, 0.83, Z * 0.61)
      const v = (0.78 + 1.19 * h) * tone
      c.push(v * 0.91, v, v * 0.78)
      flex.push(0.076 * h * h)
      uv.push(0, 0)
    }
    const i = 5 * j
    idx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3, i + 2, i + 3, i + 4)
  }
  for (const [name, arr, size] of [
    ['position', p, 3],
    ['normal', n, 3],
    ['color', c, 3],
    ['flex', flex, 1],
    ['uv', uv, 2],
  ])
    geom.setAttribute(name, new T.Float32BufferAttribute(arr, size))
  geom.setIndex(idx)
  return geom
}

// Shading normals on cutouts approximate clusters, so flipping them when a
// card faces away from the camera would make whole branches flash black.
function foliage(map, uniforms, isGrass = false, lawn = false) {
  const m = new T.MeshLambertMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: map ? 0.34 : 0,
  })
  m.shadowSide = T.DoubleSide
  if (lawn) {
    m.alphaToCoverage = true
    m.alphaTest = 0.36
  }
  m.customProgramCacheKey = () =>
    lawn ? 'lawn' : isGrass ? 'meadow' : map?.isRenderTargetTexture ? 'vista' : 'canopy'
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      `
      uniform float leafTime;
      uniform vec2 leafWind;
      uniform vec3 walker;
      attribute float flex;
      varying float green;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 transformed=position;
      green=clamp(flex*16.,0.,1.);
      if(flex>0.) {
      vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;
      float gust=sin(wp.x*.93+wp.z*.53+leafTime*2.23)*.46+
                 sin(wp.z*1.6+leafTime*1.77)*.36+.54;
      vec2 bend=gust*(leafWind*.22+vec2(.14,.065));
      ` +
          (isGrass
            ? `
        vec2 delta=wp.xz-walker.xz;
        bend+=delta*max(0.,1.-length(delta)*1.55)*9.;
      `
            : '') +
          `
      mat2 rot=mat2(normalize(instanceMatrix[0].xz),normalize(instanceMatrix[2].xz));
      transformed.xz+=(bend*rot)*flex;
      transformed.y-=min(1.,dot(bend,bend))*.19*flex;
      }
    `,
      )
    if (map?.isRenderTargetTexture)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n diffuseColor.rgb /= max(.37, diffuseColor.a);',
      )
    shader.fragmentShader =
      'varying float green;\n' +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal *= faceDirection;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Forward transmission, strongest along the blade's thin outer edge.
        #if NUM_DIR_LIGHTS > 0
        float back=pow(max(0.,dot(directionalLights[0].direction,-normalize(vViewPosition))),4.);
        outgoingLight+=diffuseColor.rgb*green*(.042+back*.16)*directionalLights[0].color;
        #endif
        #include <opaque_fragment>
      `,
        )
  }
  return m
}

// Reuse instance buffers and upload only on entering a new cell.
function batches(root) {
  const items = new Map(),
    mat = new T.Matrix4(),
    color = new T.Color()
  function add(geo, material, x, y, z, angle, w, h, d, shade, shadow) {
    let b = items.get(geo)
    if (!b) {
      b = { count: 0, data: new Float32Array(48 * 19), material, shadow }
      items.set(geo, b)
    }
    let offset = b.count++ * 19
    if (offset === b.data.length) {
      const next = new Float32Array(b.data.length * 2)
      next.set(b.data)
      b.data = next
    }
    const C = Math.cos(angle),
      S = Math.sin(angle)
    mat.set(w * C, 0, d * S, x, 0, h, 0, y, -w * S, 0, d * C, z, 0, 0, 0, 1)
    mat.toArray(b.data, offset)
    if (typeof shade === 'number') color.setScalar(shade)
    else color.copy(shade)
    color.toArray(b.data, offset + 16)
  }
  function finish() {
    for (const [geo, b] of items) {
      if (!b.mesh || b.mesh.instanceMatrix.count < b.count) {
        if (b.mesh) {
          root.remove(b.mesh)
          b.mesh.dispose()
        }
        b.mesh = new T.InstancedMesh(geo, b.material, b.data.length / 19)
        b.mesh.castShadow = b.shadow
        b.mesh.receiveShadow = true
        b.mesh.setColorAt(0, color)
        b.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        b.mesh.instanceColor.setUsage(T.DynamicDrawUsage)
        root.add(b.mesh)
      }
      const m = b.mesh
      for (let j = 0; j < b.count; j++) {
        const k = j * 19
        m.setMatrixAt(j, mat.fromArray(b.data, k))
        m.setColorAt(j, color.fromArray(b.data, k + 16))
      }
      m.count = b.count
      m.visible = b.count > 0
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true
      m.computeBoundingSphere()
      b.count = 0
    }
  }
  return { add, finish }
}

export function createFlora(scene, world, quality = 1, renderer) {
  const root = new T.Group()
  root.name = 'Living forest'
  scene.add(root)
  const biome = world.biome,
    seed = world.seed | 0
  const season = biome === 9 ? 'Winter' : biome === 8 ? 'Autumn' : world.season
  const desert = biome === 4,
    winter = season === 'Winter'
  const sun = scene.children.find((o) => o.isDirectionalLight && o.castShadow)
  const beams =
    sun && quality > 0 && [0, 1, 2, 6, 7, 8, 9].includes(biome) ? canopyLight(root, sun) : null
  const species = assortment[biome]
  const models = {},
    all = []
  for (const name of new Set(species)) {
    models[name] = []
    const count = ['oak', 'fir', 'jungle'].includes(name) ? 2 : 1
    for (let j = 0; j < count; j++) {
      const model = specimen(name, j, season, desert)
      models[name].push(model)
      all.push(model)
    }
  }
  const atlas = plantMap(quality),
    rt = renderer?.isWebGLRenderer ? photograph(renderer, all, atlas, quality) : null
  const distant = rt?.texture || impostors(all, atlas)
  for (const name of [
    'stone',
    'log',
    'shrub',
    'fern',
    'tuft',
    'lawn',
    'leaves',
    'reed',
    'flowers',
    'debris',
  ]) {
    const model = specimen(name, 0, season, desert)
    models[name] = [model]
    all.push(model)
  }
  const grass = blades()
  const shader = {
    leafTime: { value: 0 },
    leafWind: { value: new T.Vector2() },
    walker: { value: new T.Vector3() },
  }
  const material = foliage(atlas, shader),
    farMaterial = foliage(distant, shader),
    grassMaterial = foliage(null, shader, true)
  const lawn = foliage(atlas, shader, false, true)
  const forest = batches(root),
    floor = batches(root)
  const shadeMap = document.createElement('canvas')
  shadeMap.width = shadeMap.height = 64
  const ctx = shadeMap.getContext('2d'),
    radial = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  radial.addColorStop(0, 'rgba(10,13,4,.76)')
  radial.addColorStop(0.38, 'rgba(11,14,7,.52)')
  radial.addColorStop(1, 'rgba(6,10,3,0)')
  ctx.fillStyle = radial
  ctx.fillRect(0, 0, 64, 64)
  const shadeTex = new T.CanvasTexture(shadeMap)
  const shadeMat = new T.MeshBasicMaterial({
    map: shadeTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
  const shadeGeo = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  const shadows = new T.InstancedMesh(shadeGeo, shadeMat, 1024)
  shadows.count = 0
  root.add(shadows)
  const contact = new T.Matrix4()
  let holeCount = world.holes?.length
  const objectCache = new Map(),
    obstacleCache = new Map(),
    coverCache = new Map()
  const cellWidth = biome === 6 ? 3.7 : 4.44
  const nearRange = [21, 31, 39, 48, 57][quality],
    farRange = [79, 115, 144, 176, 210][quality]
  const groundRange = [12, 17, 22, 27, 34][quality],
    block = 3
  // A cell may contain a tree, a log and a boulder. Position/density are
  // independent of rendering quality, draw distance and traversal order.
  function objects(i, j) {
    const id = key(i, j)
    if (objectCache.has(id)) return objectCache.get(id)
    const R = rng(hash(i, j, seed))
    const result = []
    function place(name, x, z, d, scale) {
      const y = world.height(x, z)
      const surface = world.surface(x, z)
      if (surface === 'water' || surface === 'ice') return
      const rock = name === 'stone',
        log = name === 'log',
        shrub = name === 'shrub'
      const angle = R() * TAU
      const m = models[name][Math.floor(R() * models[name].length)]
      const w = scale * (0.84 + R() * 0.33),
        h = scale * (0.91 + R() * 0.18)
      const tone = 0.69 + R() * 0.57
      const c = new T.Color(tone * (0.88 + R() * 0.21), tone, tone * (0.77 + R() * 0.41))
      result.push({
        x,
        y,
        z,
        w,
        h,
        angle,
        m,
        c,
        ground: rock || log,
        shrub,
        bounds: (rock ? 1.3 : log ? 2.7 : 9.6) * Math.max(w, h),
      })
    }
    const x = (i + 0.075 + 0.85 * R()) * cellWidth,
      z = (j + 0.075 + 0.85 * R()) * cellWidth
    const d = world.clearance(x, z)
    const patch = Math.sin(x * 0.105 + z * 0.08) * Math.sin(z * 0.187 - x * 0.05)
    if (d > 0.33 && R() < density[biome] + 0.21 * patch) {
      const name = species[(R() * species.length) | 0]
      const scale = (0.61 + R() * 0.62) * (biome === 0 ? 0.97 : 1)
      place(name, x, z, d, scale)
    }
    if (R() < (desert ? 0.66 : biome === 1 ? 0.51 : biome === 5 ? 0.048 : 0.247)) {
      const X = (i + R()) * cellWidth,
        Z = (j + R()) * cellWidth
      const d = world.clearance(X, Z)
      const size = desert
        ? 0.66 + R() ** 2 * 2.35
        : biome === 1
          ? 0.44 + R() ** 2 * 1.64
          : 0.24 + R() ** 2 * 0.88
      if (d > size * 0.73) place('stone', X, Z, d, size)
    }
    if (!desert && biome !== 5 && R() < 0.057) {
      const X = (i + R()) * cellWidth,
        Z = (j + R()) * cellWidth
      if (world.clearance(X, Z) > 2.5) place('log', X, Z, d, 0.67 + R() * 0.49)
    }
    if (!winter && d > 0.26 && !desert) {
      const R2 = rng(hash(i, j, seed ^ 88362))
      const n = biome === 6 ? 8 : biome === 5 ? 1 : 4
      for (let k = 0; k < n; k++) {
        const X = (i + R2()) * cellWidth,
          Z = (j + R2()) * cellWidth
        if (world.clearance(X, Z) > 0.49) place('shrub', X, Z, d, 0.37 + R2() * 0.82)
      }
    }
    objectCache.set(id, result)
    return result
  }
  function each(x, z, r, cb) {
    const hi = Math.floor((x + r) / cellWidth),
      hj = Math.floor((z + r) / cellWidth)
    for (let i = Math.floor((x - r) / cellWidth); i <= hi; i++) {
      for (let j = Math.floor((z - r) / cellWidth); j <= hj; j++) {
        for (const obj of objects(i, j)) {
          const dd = (obj.x - x) ** 2 + (obj.z - z) ** 2
          if (dd < r * r) cb(obj, dd)
        }
      }
    }
  }
  function colliders(o) {
    if (o.colliders) return o.colliders
    const { x, y, z, w, h, angle, m } = o,
      C = w * Math.cos(angle),
      S = w * Math.sin(angle)
    function point(p) {
      return { x: x + p.x * C + p.z * S, y: y + p.y * h, z: z - p.x * S + p.z * C }
    }
    o.colliders = m.capsules.map(({ a, b, r, kind }) => ({ a: point(a), b: point(b), r: r * w, kind }))
    return o.colliders
  }
  // Broad phase for 180 Hz physics. Adjacent buckets share the actual objects,
  // which also lets the solver suppress repeat contact against one branch.
  function checkLayout() {
    if (world.holes?.length !== holeCount) {
      objectCache.clear()
      obstacleCache.clear()
      coverCache.clear()
      oldX = oldCellX = undefined
      holeCount = world.holes?.length
    }
  }
  function near(x, z) {
    checkLayout()
    const i = Math.floor(x / 3),
      j = Math.floor(z / 3),
      id = key(i, j)
    if (obstacleCache.has(id)) return obstacleCache.get(id)
    const touching = [],
      cx = i * 3 + 1.5,
      cz = j * 3 + 1.5
    each(cx, cz, 21, (o, dd) => {
      if (o.shrub || dd > (o.bounds + 4) ** 2) return
      for (const c of colliders(o)) {
        const { a, b, r } = c,
          R = r + 3.12
        if (
          Math.max(a.x, b.x) < cx - R ||
          Math.min(a.x, b.x) > cx + R ||
          Math.max(a.z, b.z) < cz - R ||
          Math.min(a.z, b.z) > cz + R
        )
          continue
        touching.push(c)
      }
    })
    if (obstacleCache.size > 1800) obstacleCache.clear()
    obstacleCache.set(id, touching)
    return touching
  }
  function canopy(x, z) {
    if (objectCache.size > Math.max(9000, farRange ** 2 * 0.48)) {
      objectCache.clear()
      obstacleCache.clear()
    }
    shadows.count = 0
    beams?.reset()
    each(x, z, farRange, (o, dd) => {
      const near = dd <= nearRange ** 2
      if (o.shrub && dd > Math.min(nearRange * 1.2, 46) ** 2) return
      if (o.ground && dd > (nearRange * 1.87) ** 2) return
      if (beams && !o.shrub && !o.ground && dd < 36 ** 2 && Math.sin(o.x * 1.916 + o.z * 0.814) > 0.12) {
        beams.add(o.x + 1.4, o.y, o.z + 0.86)
      }
      if (!o.shrub && dd < 39 ** 2 && shadows.count < 1024) {
        if (!o.contact) {
          const a = (world.height(o.x + 0.55, o.z) - world.height(o.x - 0.55, o.z)) / 1.1
          const b = (world.height(o.x, o.z + 0.55) - world.height(o.x, o.z - 0.55)) / 1.1
          const r = (o.ground ? 1.47 : 1.83) * o.w
          o.contact = contact
            .set(r, 0, 0, o.x, r * a, 1, r * b, o.y + 0.025, 0, 0, r, o.z, 0, 0, 0, 1)
            .clone()
        }
        shadows.setMatrixAt(shadows.count++, o.contact)
      }
      const far = !near && o.m.distant
      forest.add(
        far || o.m.mesh,
        far ? farMaterial : material,
        o.x,
        o.y,
        o.z,
        o.angle,
        o.w,
        o.h,
        o.w,
        o.c,
        !o.shrub && (near || o.ground),
      )
    })
    // Individual clumps along the wet edge, clear of the bridge and its path.
    if (!winter && !desert) {
      for (const p of world.water || []) {
        if (Math.abs(x - p.x) > p.rx + 49 || Math.abs(z - p.z) > p.rz + 49) continue
        const R = rng(hash(Math.floor(p.x * 10), Math.floor(p.z * 10), seed))
        const n = Math.floor(6 * p.rx)
        for (let j = 0; j < n; j++) {
          const angle = (TAU * (j + R())) / n,
            dx = Math.cos(angle),
            dz = Math.sin(angle)
          const X = p.x + dx * (p.rx + 0.19),
            Z = p.z + dz * (p.rz + 0.26) + p.wave * Math.sin(dx * 5)
          const { trail, fairway } = world.detail(X, Z)
          if (trail < 0.39 || Math.abs(p.bridge - X) < 1.38 || R() < (fairway < -0.5 ? 0.85 : 0.16))
            continue
          const h = (fairway < -0.5 ? 0.48 : 1.12) * (0.64 + R() * 0.55)
          forest.add(
            models.reed[0].mesh,
            material,
            X,
            world.height(X, Z) - 0.02,
            Z,
            angle,
            1,
            h,
            1,
            0.71 + R() * 0.62,
            false,
          )
        }
      }
    }
    shadows.instanceMatrix.needsUpdate = true
    shadows.computeBoundingSphere()
    forest.finish()
  }
  function onPad(x, z) {
    for (const h of world.holes || []) {
      const a = h.angle,
        c = Math.cos(a),
        s = Math.sin(a)
      const dx = x - h.tee.x,
        dz = z - h.tee.z
      const w = dx * c + dz * s,
        l = dz * c - dx * s
      if (Math.abs(w) < 1.51 && l > -1.08 && l < 3.91) return true
    }
    return false
  }
  function patch(i, j) {
    const id = key(i, j)
    if (coverCache.has(id)) return coverCache.get(id)
    const R = rng(hash(i, j, seed ^ 0x74e1a72c)),
      instances = []
    const count = [18, 39, 49, 62, 74][quality]
    for (let n = 0; n < count; n++) {
      const x = (i + R()) * block,
        z = (j + R()) * block
      const { pad, trail, fairway, clearance } = world.detail(x, z)
      if (pad < 0.7 || (pad < 4.5 && onPad(x, z)) || trail < 0.02) continue
      const surf = world.surface(x, z)
      if (surf === 'water' || surf === 'ice' || surf === 'gravel') continue
      if (season === 'Autumn' && R() < 0.26 && !winter && pad > 1.84) {
        const s = 0.37 + 0.61 * R()
        const tint = new T.Color([0xf2952b, 0xc94517, 0xe8b636][Math.floor(R() * 3)])
        instances.push([
          models.leaves[0].mesh,
          material,
          x,
          world.height(x, z) + 0.018,
          z,
          R() * TAU,
          s,
          s,
          s,
          tint,
          false,
        ])
      }
      const sand = surf === 'sand' || desert,
        rough = clearance > -0.25
      if (
        (sand && R() < 0.83) ||
        (winter && R() < 0.94) ||
        (!rough && R() < 0.13) ||
        (rough && R() < 0.12)
      )
        continue
      const y = world.height(x, z),
        angle = R() * TAU
      const mix = Math.sin(x * 1.12 + z * 0.93) * Math.cos(z * 1.7) * 0.5 + 0.5
      const dry = sand || season === 'Autumn'
      const tint = new T.Color(dry ? 0xd6ad56 : 0x92b343).lerp(
        new T.Color(dry ? 0x9f7536 : 0x6d8d36),
        mix,
      )
      tint.multiplyScalar(0.72 + R() * 0.57)
      // Compact fairway blades, meadow tufts and taller understory.
      const w = 0.59 + R() * 0.89,
        h = (rough ? 0.76 + mix * 0.63 : fairway > -1.1 ? 0.67 : 0.29) * (0.69 + R() * 0.69)
      instances.push([grass, grassMaterial, x, y, z, angle, w, h, w, tint, false])
      if (!rough && !winter && !sand) {
        const H = h * 1.83
        const shade = tint.clone().lerp(new T.Color(0x9bb966), 0.64).multiplyScalar(1.19)
        const s = 0.59 + R() * 0.36
        for (let k = 0; k < 3; k++) {
          const X = x + Math.cos(angle + k * 2.1) * 0.179,
            Z = z + Math.sin(angle + k * 2.1) * 0.179
          if (pad < 4.5 && onPad(X, Z)) continue
          instances.push([
            models.lawn[0].mesh,
            lawn,
            X,
            world.height(X, Z),
            Z,
            angle + k * 0.4,
            s,
            H * (0.72 + R() * 0.55),
            s,
            shade,
            false,
          ])
        }
      }
      if (rough && R() < (winter ? 0.4 : 0.86)) {
        const r = R()
        let type = 'tuft',
          s = 0.59 + R() * 0.85
        if (r < 0.046 && clearance > 1.22) {
          type = 'shrub'
          s = biome === 6 ? 1.38 * s : s * 0.78
        } else if (r < 0.181 && !sand && !winter) {
          type = 'fern'
          s *= biome === 6 ? 1.56 : 0.89
        } else if (r < 0.225 && !sand && !winter) {
          type = 'flowers'
          s *= 0.81
        } else if (r < 0.232 && !sand && !winter) {
          type = 'debris'
          s *= 0.43
        }
        const shade = type === 'tuft' ? tint.clone().multiplyScalar(1.7) : 0.74 + R() * 0.46
        instances.push([models[type][0].mesh, material, x, y, z, angle, s, s, s, shade, false])
      }
    }
    coverCache.set(id, instances)
    return instances
  }
  function cover(x, z) {
    if (coverCache.size > Math.max(550, groundRange ** 2 * 1.25)) coverCache.clear()
    const r = Math.ceil(groundRange / block)
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        if (i * i + j * j > r * r) continue
        let n = 0
        for (const instance of patch(i + x, j + z)) {
          if (instance[0] === grass && i * i + j * j > (r * 0.67) ** 2) continue
          if (i * i + j * j > (r * 0.79) ** 2 && n++ % 2 === 0) continue
          floor.add(...instance)
        }
      }
    floor.finish()
  }
  let oldX, oldZ, oldCellX, oldCellZ
  function update(x, z, time, wind, player) {
    checkLayout()
    shader.leafTime.value = time
    shader.leafWind.value.set(wind.x, wind.z)
    shader.walker.value.copy(player)
    if (oldX === undefined || (oldX - x) ** 2 + (oldZ - z) ** 2 > 4.4 ** 2) {
      canopy(x, z)
      oldX = x
      oldZ = z
    }
    beams?.update(time)
    const i = Math.floor(x / block),
      j = Math.floor(z / block)
    if (i !== oldCellX || j !== oldCellZ) {
      cover(i, j)
      oldCellX = i
      oldCellZ = j
    }
  }
  function dispose() {
    beams?.dispose()
    root.removeFromParent()
    root.children.forEach((mesh) => mesh.dispose())
    for (const m of all) {
      m.mesh.dispose()
      m.distant?.dispose()
    }
    for (const resource of [
      grass,
      material,
      farMaterial,
      grassMaterial,
      lawn,
      shadeGeo,
      shadeTex,
      shadeMat,
      atlas,
      rt || distant,
    ])
      resource.dispose()
    objectCache.clear()
    coverCache.clear()
    obstacleCache.clear()
  }
  return { update, near, dispose }
}
