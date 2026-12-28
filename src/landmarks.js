// Site-specific architecture, stonework and water features. Reserve every
// footprint before the tree nursery populates its first visible cells.
import * as T from 'three'
import { random } from './course.js'

const { sin, cos, PI, min, max, abs, hypot } = Math
const V = (x, y, z) => new T.Vector3(x, y, z)
const cache = new WeakMap()
function plot(world, h) {
  const b = world.biome,
    pond = h.river,
    n = h.num
  if (b === 0 || h.distance < 22) return
  let x,
    z,
    y,
    width,
    angle = 0
  if ([1, 2, 6].includes(b)) {
    if (!pond) return
    if (b === 2) {
      const u = -0.53
      x = pond.x + u * pond.rx
      z = pond.z + pond.wave * sin(5 * u) - h.sign * (Math.sqrt(1 - u * u) * pond.rz + 0.72)
      width = 3.25
      angle = h.sign > 0 ? 0 : PI
    } else {
      x = pond.x - pond.rx - 0.6
      z = pond.z - pond.wave * sin(5)
      angle = PI * 0.5
      width = 6.2
    }
    y = pond.y
  } else if (b === 3) {
    if (n !== 1) return
    x = -30
    z = h.line[8].z
    y = -3.1
    width = 6
  } else {
    if (b !== 4 && (n - 1) % 3) return
    const side = n % 2 === 0 ? 1 : -1
    const spot = h.line[b === 4 ? 7 : 9]
    width = b === 5 ? 11 : b === 7 ? 8.5 : b === 8 ? 4 : 7.6
    angle = -side * PI * 0.337
    if (h.sign > 0) angle = PI - angle
    const separation = max(spot.w, h.width) + width + 1.95
    x = spot.x + side * separation
    z = spot.z
    y = world.height(x, z)
    // Choose a clear, level building pad away from return lanes and trails.
    if (b !== 4) {
      let best = Infinity,
        choice
      for (const shift of [0, -4, 4, -7, 7])
        for (const lateral of [0, 3, 6]) {
          const X = x + side * lateral,
            Z = z + shift
          if (world.detail(X, Z).clearance < width * 0.75 || world.pond(X, Z)) continue
          let lo = Infinity,
            hi = -Infinity
          for (let i = 0; i < 8; i++) {
            const level = world.height(
              X + 0.65 * width * sin(i * 0.7854),
              Z + 0.65 * width * cos(i * 0.7854),
            )
            lo = min(lo, level)
            hi = max(hi, level)
          }
          const cost = hi - lo + 0.06 * (abs(shift) + lateral)
          if (cost < best) {
            best = cost
            choice = [X, Z, (lo + hi) * 0.5 + 0.14]
          }
        }
      if (choice) [x, z, y] = choice
    }
  }
  return { x, z, y, angle, width }
}
export function reserve(world) {
  const found = cache.get(world)
  if (found) return found
  const sites = [],
    natural = world.clearance,
    cells = new Map()
  const key = (x, z) => x * 100000 + z
  let known = 0
  const sync = () => {
    for (; known < world.holes.length; known++) {
      const p = plot(world, world.holes[known])
      sites.push(p)
      if (!p) continue
      for (let i = Math.floor((p.x - p.width) / 16); i <= Math.floor((p.x + p.width) / 16); i++) {
        for (let j = Math.floor((p.z - p.width) / 16); j <= Math.floor((p.z + p.width) / 16); j++) {
          const k = key(i, j)
          if (!cells.has(k)) cells.set(k, [])
          cells.get(k).push(p)
        }
      }
    }
  }
  sync()
  cache.set(world, sites)
  if (![0, 3].includes(world.biome)) {
    world.clearance = (x, z) => {
      if (world.holes.length !== known) sync()
      const overlaps = cells.get(key(Math.floor(x / 16), Math.floor(z / 16)))
      if (overlaps)
        for (const p of overlaps) {
          if (!p || abs(x - p.x) > p.width || abs(z - p.z) > p.width) continue
          if ((x - p.x) ** 2 + (z - p.z) ** 2 < p.width ** 2) return -1
        }
      return natural(x, z)
    }
  }
  return sites
}

export function dress(scene, world, hole) {
  const site = reserve(world)[hole.num - 1],
    root = new T.Group()
  if (!site) return root
  const b = world.biome,
    R = random(world.seed + hole.num * 2467),
    up = V(0, 1, 0)
  root.position.set(site.x, site.y, site.z)
  root.rotation.y = site.angle
  root.name = 'Landscape ' + hole.num
  scene.add(root)
  const positions = [],
    colors = [],
    flow = [],
    neutral = '#eadfc7',
    cedar = '#72462a',
    slate = '#27343b',
    iron = '#192630'
  function point(v) {
    return v.clone().applyAxisAngle(up, site.angle).add(root.position)
  }
  function height(x, z) {
    let p = point(V(x, 0, z))
    return world.height(p.x, p.z) - site.y
  }
  function collider(a, b, r, kind = 'wood') {
    world.add(point(a), point(b), r, kind)
  }
  function tri(a, b, c, shade, stream = 0) {
    const tone = new T.Color(shade)
    for (const v of [a, b, c]) {
      positions.push(v.x, v.y, v.z)
      colors.push(tone.r, tone.g, tone.b)
      flow.push(stream)
    }
  }
  function face(a, b, c, d, col, stream = 0) {
    tri(a, b, c, col, stream)
    tri(c, d, a, col, stream)
  }
  function lit(color, v) {
    return new T.Color(color).multiplyScalar(v)
  }
  function beam(a, b, w, d, col) {
    let axis = b.clone().sub(a).normalize()
    const u = V()
      .crossVectors(axis, abs(axis.z) < 0.94 ? V(0, 0, 1) : up)
      .normalize()
      .multiplyScalar(w * 0.5)
    const v = V()
      .crossVectors(axis, u)
      .normalize()
      .multiplyScalar(d * 0.5)
    const ring = (p) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([i, j]) => p.clone().addScaledVector(u, i).addScaledVector(v, j))
    const A = ring(a),
      B = ring(b)
    face(...A, col)
    face(...B, col)
    A.forEach((p, i) => {
      const j = (i + 1) % 4
      face(p, B[i], B[j], A[j], col)
    })
  }
  const box = (x, y, z, w, h, d, col) => beam(V(x, y - h * 0.5, z), V(x, y + h * 0.5, z), w, d, col)
  // Profiles are polygon rings with per-vertex erosion shared across layers.
  function profile(x, z, rows, N = 13, erosion = 0) {
    const rough = Array.from({ length: N }, () => 1 + erosion * (R() - 0.5))
    let previous
    for (let [y, rx, rz, color] of rows) {
      const ring = rough.map((r, i) => {
        const a = (2 * PI * i) / N,
          t = r * (1 + erosion * 0.27 * (R() - 0.5))
        return V(x + rx * t * sin(a), y + erosion * 0.22 * sin(4 * a + x + y * 0.5), z + rz * t * cos(a))
      })
      if (previous)
        for (let i = 0; i < N; i++) {
          const j = (i + 1) % N
          face(previous[i], previous[j], ring[j], ring[i], lit(color, 1 + erosion * (R() - 0.5) * 0.61))
        }
      previous = ring
    }
    for (let i = 1; i < N - 1; i++) tri(previous[0], previous[i], previous[i + 1], rows.at(-1)[3])
  }
  const pebble = (x, y, z, r, c) => {
    profile(
      x,
      z,
      [
        [y - r, r * 0.62, r * 0.67, c],
        [y, r, r * 0.8, c],
        [y + r * 0.67, r * 0.66, r * 0.56, lit(c, 1.06)],
        [y + r * 0.83, r * 0.36, r * 0.28, c],
      ],
      7,
      0.68,
    )
    if (r > 0.4) collider(V(x, y - 0.2 * r, z), V(x, y + 0.26 * r, z), r * 0.78, 'rock')
  }
  function tower(x, z, r, H, base = -3) {
    const rows = [[base, r * 1.14, r * 1.25, '#b55936']]
    let sections = max(3, Math.floor(H * 1.4))
    for (let i = 0; i <= sections; i++) {
      const v = i / sections,
        radius = r * (1 - 0.29 * v - 0.19 * sin(PI * v) + R() * 0.09)
      rows.push([
        v * H,
        radius,
        radius * 0.8,
        lit(i % 5 === 1 ? '#c66d3c' : i % 3 === 2 ? '#ae512e' : '#b95633', 0.82 + R() * 0.38),
      ])
    }
    rows.push([H + 0.28, 0.64 * r, 0.51 * r, '#da8e5d'])
    profile(x, z, rows, 15, 0.34)
    collider(V(x, base, z), V(x, H - r * 0.42, z), r * 0.68, 'rock')
  }
  function arch() {
    tower(-4.5, 0, 2.46, 6.1)
    tower(4.53, 0, 2.41, 5.28)
    let prev
    for (let i = 0; i <= 19; i++) {
      const a = (i * PI) / 19
      const section = Array.from({ length: 12 }, (_, j) => {
        const phi = (j * PI) / 6,
          s = 1 + 0.2 * R(),
          r = 4.58 + cos(phi) * s * 1.14
        return V(
          r * cos(a),
          4.85 + r * sin(a) + 0.36 * sin(a * 4),
          1.28 * s * sin(phi) + 0.25 * sin(a * 3),
        )
      })
      if (prev)
        for (let j = 0; j < 12; j++) {
          const k = (j + 1) % 12
          face(
            prev[j],
            prev[k],
            section[k],
            section[j],
            lit(j === 3 || j === 9 ? '#df9257' : '#be5931', 0.84 + R() * 0.24),
          )
        }
      prev = section
      if (i > 0)
        collider(
          V(4.58 * cos(a - PI / 19), 4.85 + 4.58 * sin(a - PI / 19), 0),
          V(4.58 * cos(a), 4.85 + 4.58 * sin(a), 0),
          1.14,
          'rock',
        )
    }
    for (let i = 0; i < 8; i++) {
      const x = (R() - 0.5) * 27,
        z = -4 - R() * 5
      const p = point(V(x, 0, z))
      if (world.detail(p.x, p.z).clearance > 4) tower(x, z, 1.66 + R() * 2.33, 7 + R() * 11, -7)
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 11; i++) {
        const x = s * 4.5 + (R() - 0.5) * 4.3,
          z = (R() - 0.5) * 6.1
        pebble(x, height(x, z), z, 0.31 + R() * 0.95, '#a84b30')
      }
  }
  function falls() {
    const jungle = b === 6,
      stone = jungle ? '#524c39' : '#655e56',
      H = (jungle ? 5.2 : 6.2) + R() * 2.56
    for (let j = -4; j <= 4; j++) {
      const x = j * 1.67,
        z = -2.45 + R() * 0.8
      const top = H - (abs(j) < 2 ? 0 : abs(j) * 0.79) + R() * (abs(j) < 2 ? 0.18 : 1.35)
      profile(
        x,
        z,
        [
          [-5, 2.7, 2.3, stone],
          [0, 2.33, 2.7, stone],
          [top * 0.42, 1.67, 1.98, lit(stone, 0.77)],
          [top * 0.59, 1.85, 1.77, lit(stone, 0.94)],
          [top * 0.95, 1.57, 1.56, stone],
          [top, 1.37, 1.5, jungle ? '#50612e' : '#7e8553'],
        ],
        12,
        0.33,
      )
      collider(V(x, -2, z), V(x, top - 1.07, z), 1.62, 'rock')
    }
    for (let j = 0; j < 26; j++) {
      const x = (j % 2 ? 1 : -1) * (2.05 + R() * 4.92)
      const y = R() * (H - abs(x) * 0.31)
      const moss = jungle || R() < 0.18
      pebble(
        x,
        y,
        -0.743 + R() * 0.639,
        0.45 + R() * 1.25,
        lit(moss ? '#555e33' : stone, 0.75 + R() * 0.35),
      )
    }
    if (jungle)
      for (let i = 0; i < 30; i++) {
        const x = (i % 2 ? 1 : -1) * (1.73 + R() * 4.24),
          y = H - abs(x) * 0.38
        const end = V(x + 0.21, y - 1.33 - 2.91 * R(), 0.16)
        beam(V(x, y, -0.49), end, 0.044, 0.039, '#385320')
        for (let j = 0; j < 6; j++) {
          const p = end.clone().lerp(V(x, y, -0.49), R())
          tri(
            p,
            p.clone().add(V(0.158, -0.37, 0.18)),
            p.clone().add(V(-0.117, -0.315, 0.07)),
            lit('#456326', 0.58 + R() * 0.94),
          )
        }
      }
    for (let i = 0; i < 38; i++) {
      let x = (R() - 0.5) * 11,
        z = 0.28 + R() * 2.27
      if (abs(x) < 1.48) continue
      pebble(x, height(x, z), z, 0.36 + R() * 0.82, jungle ? '#61613e' : stone)
    }
    for (let i = 0; i < 26; i++) {
      const x = (i - 13) * 0.106,
        phase = R() * 0.34
      const col = lit(i % 4 ? '#98ced2' : '#edfffa', 0.68 + R() * 0.37)
      let prev
      for (let j = 0; j <= 13; j++) {
        const t = j / 13,
          y = H + 0.22 - (H + 0.28) * t * t
        const z = -0.63 + (2.49 + phase) * t + 0.065 * sin(7 * t + i * 3)
        const pair = [V(x * (1 + 0.31 * t), y, z), V((x + 0.123) * (1 + 0.31 * t), y, z + 0.045)]
        if (prev) face(...prev, pair[1], pair[0], col, 1)
        prev = pair
      }
    }
    for (let i = 0; i < 46; i++) {
      const x = (R() - 0.5) * 3.88,
        z = 1.84 + R() * 1.15
      profile(
        x,
        z,
        [
          [0.014, 0.334, 0.342, '#dffffa'],
          [0.076 + R() * 0.38, 0.104, 0.186, '#deedf2'],
        ],
        6,
        0.27,
      )
    }
  }
  function dock() {
    for (let i = 0; i < 32; i++) {
      box(0, 0.239, i * 0.232, 2.23, 0.112, 0.218, lit('#b6824f', 0.83 + 0.34 * R()))
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = 1.029 * s,
          z = 0.19 + i * 2.26
        profile(
          x,
          z,
          [
            [-1, 0.072, 0.072, cedar],
            [0.761, 0.072, 0.072, cedar],
            [0.782, 0.081, 0.081, neutral],
          ],
          10,
        )
        collider(V(x, -0.6, z), V(x, 0.78, z), 0.076)
      }
      beam(V(s * 0.95, 0.124, 0), V(s * 0.95, 0.124, 7.3), 0.185, 0.149, cedar)
    }
    for (let i = -2; i <= 2; i++) collider(V(i * 0.41, 0.104, 0), V(i * 0.41, 0.104, 7.27), 0.195)
    // A cedar dinghy with flared gunwales and two thwarts.
    let previous
    for (let i = 0; i < 19; i++) {
      const f = i / 18,
        t = sin(f * PI) ** 0.59,
        z = 3.26 + 3.66 * f,
        h = 0.352 + 0.106 * (1 - t)
      const rib = [
        V(1.876 - 0.613 * t, h, z),
        V(1.876 - 0.38 * t, -0.062, z),
        V(1.876 + 0.38 * t, -0.062, z),
        V(1.876 + 0.613 * t, h, z),
      ]
      if (previous) {
        for (let j = 0; j < 3; j++)
          face(previous[j], rib[j], rib[j + 1], previous[j + 1], j === 1 ? cedar : '#226266')
        for (const j of [0, 3]) beam(previous[j], rib[j], 0.056, 0.052, neutral)
      }
      previous = rib
    }
    for (const z of [4.53, 5.67]) box(1.876, 0.278, z, 1.025, 0.064, 0.186, '#bc8052')
    collider(V(1.876, 0.017, 4), V(1.876, 0.017, 6.22), 0.436)
  }
  function lighthouse() {
    for (let i = 0; i < 34; i++) {
      const a = R() * 2 * PI,
        r = R() * 5.22
      pebble(sin(a) * r, 0.87 - r * 0.186, cos(a) * r, 1.1 + R() * 1.15, '#534b43')
    }
    profile(
      0,
      0,
      [
        [-1.8, 3.71, 3.71, slate],
        [2, 3.01, 3.01, slate],
        [2.19, 2.97, 2.97, neutral],
        [2.21, 2.31, 2.31, neutral],
        [6.7, 2, 2, neutral],
        [9.7, 1.84, 1.84, '#b53324'],
        [13.3, 1.55, 1.55, neutral],
        [13.56, 2.01, 2.01, slate],
        [13.89, 2.01, 2.01, slate],
        [14.01, 1.11, 1.11, '#912315'],
        [15.66, 1.11, 1.11, '#ffdd91'],
        [15.76, 1.41, 1.41, slate],
        [16.69, 0.09, 0.09, '#a33727'],
      ],
      28,
    )
    for (let j = 0; j < 16; j++) {
      const a = (j * PI) / 8,
        next = a + PI / 8
      const v = (t, y, r) => V(sin(t) * r, y, cos(t) * r)
      beam(v(a, 13.87, 1.88), v(a, 14.68, 1.88), 0.072, 0.072, iron)
      beam(v(a, 14.68, 1.88), v(next, 14.68, 1.88), 0.078, 0.078, iron)
      beam(v(a, 13.96, 1.12), v(a, 15.76, 1.12), 0.06, 0.065, iron)
    }
    collider(V(0, 0, 0), V(0, 14.82, 0), 1.93, 'rock')
  }
  function house() {
    const barn = b === 7,
      cabin = b === 9,
      park = b === 5
    const W = park ? 6.64 : barn ? 4.54 : 3.75,
      D = park ? 4.84 : barn ? 5.42 : 3.46
    const H = park ? 4.22 : barn ? 4.86 : 3.16,
      Rise = park ? 2.23 : barn ? 3.68 : 3.21
    const wall = park ? '#d4c7a6' : barn ? '#a72c1e' : '#7a4227',
      border = cabin ? '#b7824e' : neutral
    const roof = world.frozen ? '#e6eff4' : park ? '#22433d' : '#37404b'
    box(0, -1.27, 0, W * 2, 3.26, D * 2, '#65574b')
    box(0, H * 0.5 + 0.14, 0, W * 2, H - 0.18, D * 2, wall)
    for (const side of [-1, 1]) {
      const z = side * D
      tri(V(-W, H, z), V(W, H, z), V(0, H + Rise, z), wall)
      const edge = (Z, w, dy = 0) => V(side * W * w, H + Rise * (1 - w) + dy, Z)
      for (const dz of [-D - 0.53, D + 0.61]) {
        beam(edge(dz, 0), edge(dz, 1.114), 0.22, 0.2, border)
      }
      for (let j = 0; j < 19; j++) {
        const w = (j * 1.117) / 19,
          next = ((j + 1) * 1.117) / 19
        face(
          edge(-D - 0.54, w),
          edge(-D - 0.54, next),
          edge(D + 0.6, next),
          edge(D + 0.6, w),
          lit(roof, 0.92 + R() * 0.127),
        )
      }
      beam(edge(-D - 0.54, 1.11), edge(D + 0.6, 1.11), 0.24, 0.19, border)
      for (const x of [-W, W]) box(x, H * 0.5, z, 0.196, H + 0.02, 0.177, border)
      if (cabin || park) {
        for (let i = 0; i < 16; i++) {
          box(0, 0.31 + (i * (H - 0.32)) / 16, z, 2 * W, 0.024, 0.068, lit(wall, 0.57))
          box(side * W, 0.31 + (i * (H - 0.32)) / 16, 0, 0.068, 0.024, D * 2, lit(wall, 0.57))
        }
      } else {
        for (let i = 0; i < 26; i++)
          box(side * W, H / 2, (i / 13 - 1) * D, 0.074, H, 0.059, lit(wall, 0.55))
      }
    }
    beam(V(0, H + Rise, -D - 0.58), V(0, H + Rise, D + 0.65), 0.27, 0.24, roof)
    const front = D + 0.117
    if (!barn) {
      box(0, 1.69, front + 0.104, 1.137, 1.76, 0.088, cabin ? '#ffbe67' : '#48676c')
      box(0, 1.69, front + 0.176, 0.084, 1.79, 0.052, iron)
      for (let i = 0; i < 3; i++) box(0, 1.151 + i * 0.546, front + 0.154, 1.177, 0.063, 0.058, iron)
      box(0.51, 1.22, front + 0.24, 0.085, 0.294, 0.096, '#cf9e5c')
      for (const s of [-1, 1]) {
        box(s * 1.08, 2.02, front + 0.114, 0.222, 0.384, 0.226, iron)
        box(s * 1.08, 2.025, front + 0.152, 0.188, 0.261, 0.234, '#ffd68a')
      }
      // Timber truss and glazed clerestory below the gable.
      const z = D + 0.229
      const apex = V(0, H + Rise * 0.817, z),
        a = V(-W * 0.754, H + 0.164, z),
        c = V(W * 0.754, H + 0.164, z)
      tri(a, c, apex, cabin ? '#ebb16a' : '#4e6c76')
      for (let i = -3; i <= 3; i++) {
        const x = i * W * 0.18
        beam(
          V(x, H + 0.163, z + 0.026),
          V(x, H + Rise * (0.828 - 0.186 * abs(i)), z + 0.026),
          0.139,
          0.118,
          border,
        )
      }
      beam(a, apex, 0.13, 0.141, border)
      beam(apex, c, 0.13, 0.141, border)
      beam(a, c, 0.117, 0.16, border)
    }
    box(0, 1.51, front, barn ? 3.59 : 1.41, 2.94, 0.147, barn ? '#672e24' : iron)
    if (barn) {
      for (let i = -1; i <= 1; i++) box(i * 1.75, 1.56, front + 0.125, 0.124, 3, 0.112, neutral)
      for (const s of [-1, 1]) {
        box(0, 1.56 + 1.45 * s, front + 0.125, 3.64, 0.116, 0.14, neutral)
        beam(V(s * 1.77, 0.16, front + 0.134), V(0, 2.94, front + 0.134), 0.137, 0.098, neutral)
        beam(V(s * 1.77, 2.94, front + 0.134), V(0, 0.16, front + 0.134), 0.137, 0.098, neutral)
      }
      box(0, H + 0.21, front, 1.55, 1.38, 0.134, neutral)
      box(0, H + 0.21, front + 0.074, 1.36, 1.19, 0.061, slate)
      for (let j = -3; j <= 3; j++) box(0, H + 0.21 + j * 0.14, front + 0.129, 1.32, 0.069, 0.097, cedar)
    } else {
      box(0, 0.31, D + 0.773, W * 2 + 0.56, 0.22, 2.17, cedar)
      box(0, H - 0.22, D + 0.892, W * 2 + 1.03, 0.25, 2.24, roof)
      for (let i = -3; i <= 3; i++)
        if (i !== 0) {
          const x = (i * W) / 3
          box(x, H / 2, D + 1.65, 0.205, H - 0.29, 0.211, border)
          collider(V(x, 0, D + 1.65), V(x, H - 0.19, D + 1.65), 0.131)
        }
      for (let i = 0; i < 4; i++)
        box(0, 0.321 - i * 0.136, D + 1.91 + i * 0.316, 2.22, 0.153, 0.322, border)
      box(W * 0.61, H + 0.48, -1, 0.89, 4.48, 0.81, '#805445')
      box(W * 0.61, H + 2.722, -1, 1.09, 0.189, 1.01, slate)
    }
    for (const s of [-1, 1]) {
      const count = park ? 3 : 1
      for (let i = 0; i < count; i++) {
        const x = s * (1.18 + ((W - 1.18) * (i + 0.5)) / count),
          y = H * 0.51
        box(x, y, front, 1.49, 1.78, 0.129, border)
        box(x, y, front + 0.082, 1.24, 1.54, 0.083, cabin ? '#ffbc5c' : '#304d57')
        box(x, y, front + 0.141, 0.072, 1.62, 0.064, border)
        box(x, y, front + 0.141, 1.28, 0.075, 0.095, border)
      }
      for (let i = -1; i <= 1; i++) {
        box(s * W, H * 0.53, i * D * 0.63, 0.15, 1.62, 1.65, border)
        box(s * (W + 0.101), H * 0.53, i * D * 0.63, 0.076, 1.38, 1.42, cabin ? '#d09e62' : '#355057')
      }
      for (let y = -1; y <= H; y += 0.72) {
        collider(V(-W, y, s * D), V(W, y, s * D), 0.391)
        collider(V(s * W, y, -D), V(s * W, y, D), 0.391)
      }
      for (let i = 0; i < 9; i++) {
        const x = (s * W * i) / 8,
          y = H + Rise * (1 - i / 8)
        collider(V(x, y, -D - 0.33), V(x, y, D + 0.33), W / 15)
      }
    }
    if (barn) {
      let last
      for (let i = 0; i < 11; i++) {
        let x = -W - 1.78,
          z = D + 1.2 - 2.21 * i
        const p = point(V(x, 0, z))
        if (world.detail(p.x, p.z).clearance < 1) {
          last = null
          continue
        }
        const y = height(x, z)
        box(x, y + 0.53, z, 0.154, 1.24, 0.176, '#775135')
        for (const dy of [0.47, 0.93])
          if (last) {
            const a = last.clone().add(V(0, dy, 0)),
              next = V(x, y + dy, z)
            beam(a, next, 0.126, 0.12, cedar)
            collider(a, next, 0.101)
          }
        last = V(x, y, z)
      }
    }
  }
  if (b === 1 || b === 6) falls()
  if (b === 2) dock()
  if (b === 3) lighthouse()
  if (b === 4) arch()
  if (b === 5 || b === 7 || b === 9) house()
  if (b === 8) {
    // A small, open-sided trailside shelter tucked into the autumn woodland.
    profile(
      0,
      0,
      [
        [-2, 3, 3, slate],
        [0.088, 2.95, 2.95, cedar],
      ],
      8,
    )
    profile(
      0,
      0,
      [
        [2.77, 3.37, 3.37, cedar],
        [2.99, 3.44, 3.44, cedar],
        [4.73, 0.14, 0.14, '#4c6553'],
      ],
      8,
    )
    for (let i = 0; i < 8; i++) {
      const x = sin((i * PI) / 4) * 2.42,
        z = cos((i * PI) / 4) * 2.42
      box(x, 1.56, z, 0.188, 3.08, 0.188, cedar)
      collider(V(x, 0, z), V(x, 3.1, z), 0.118)
    }
    collider(V(0, 2.92, 0), V(0, 4.47, 0), 1.18)
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geom.computeVertexNormals()
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    side: T.DoubleSide,
  })
  const mesh = new T.Mesh(geom, material)
  if (b === 1 || b === 6) {
    geom.setAttribute('fall', new T.Float32BufferAttribute(flow, 1))
    const clock = { value: 0 }
    material.onBeforeCompile = (s) => {
      s.uniforms.fallsTime = clock
      s.vertexShader =
        'attribute float fall; varying vec3 jet;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n jet=vec3(position.xy,fall);',
        )
      s.fragmentShader =
        'uniform float fallsTime; varying vec3 jet;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        if(jet.z>.5){
          float d=jet.y*4.7+fallsTime*11.+sin(jet.x*16.);
          float foam=smoothstep(.13,1.,sin(d)*.47+sin(1.62*d+jet.x*35.)*.62);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),foam*.69);
        }`,
        )
    }
    mesh.onBeforeRender = () => {
      clock.value = performance.now() * 0.001
    }
  }
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  return root
}
