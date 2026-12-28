export const biomes = [
  'Woodland Preserve',
  'Rocky Mountain',
  'Lakeside Retreat',
  'Coastal Links',
  'Desert Canyon',
  'Championship Park',
  'Tropical Jungle',
  'Countryside Estate',
  'Autumn Forest',
  'Alpine Winter',
]
export const difficulties = ['Beginner', 'Easy', 'Standard', 'Advanced', 'Professional']
export const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z)
export const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export function hash(s) {
  let h = 17797
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
const { sin, cos, abs, max, min, sqrt, floor } = Math
export function smooth(a, b, x) {
  let t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function step(p, angle, d, l = 0) {
  return { x: p.x + sin(angle) * d + cos(angle) * l, z: p.z - cos(angle) * d + sin(angle) * l }
}
function index() {
  const cells = new Map(),
    empty = []
  const key = (a, b) => a * 100000 + b
  function add(obj, x, z, w, h = w) {
    for (let i = floor((x - w) / 16); i <= floor((x + w) / 16); i++)
      for (let j = floor((z - h) / 16); j <= floor((z + h) / 16); j++) {
        let k = key(i, j)
        if (!cells.has(k)) cells.set(k, [])
        cells.get(k).push(obj)
      }
  }
  return { add, get: (x, z) => cells.get(key(floor(x / 16), floor(z / 16))) || empty }
}
export function createCourse(cfg) {
  const { biome, season, weather, difficulty: d } = cfg,
    seed = hash(cfg.seed),
    rng = random(seed),
    holes = [],
    segments = index(),
    pads = index(),
    ponds = index(),
    water = [],
    structures = index()
  const alpine = biome === 1 || biome === 9,
    desert = biome === 4,
    coast = biome === 3,
    frozen = season === 'Winter' || biome === 9
  const phase = (seed % 614) / 100,
    slope = alpine ? 1.85 : biome === 5 ? 0.47 : 1
  function raw(x, z) {
    return (
      slope *
        (2.9 * sin(z * 0.042 + phase * 0.4) +
          2.6 * cos(0.031 * x + 0.013 * z + phase) +
          1.6 * sin(0.057 * x + 0.019 * z + phase) +
          0.65 * sin(0.092 * z - 0.071 * x + phase) +
          0.31 * cos(0.16 * x + 0.13 * z)) +
      0.07 * sin(0.61 * x + 0.34 * z) * cos(0.43 * z)
    )
  }
  function detail(x, z) {
    let fairway = 50,
      trail = 50,
      pad = 50
    for (const s of segments.get(x, z)) {
      let dx = x - s.x,
        dz = z - s.z,
        u = clamp((dx * s.dx + dz * s.dz) * s.inv)
      let k = sqrt((dx - s.dx * u) ** 2 + (dz - s.dz * u) ** 2)
      if (s.trail) trail = min(trail, k - s.width)
      else fairway = min(fairway, k - s.width - s.delta * u)
    }
    for (const p of pads.get(x, z)) pad = min(pad, sqrt((x - p.x) ** 2 + (z - p.z) ** 2))
    return { fairway, trail, pad, clearance: min(fairway, trail - 1, pad - 5.6) }
  }
  function addPath(a, b, width, trail = false, end = width) {
    const dx = b.x - a.x,
      dz = b.z - a.z
    segments.add(
      { ...a, dx, dz, inv: 1 / (dx * dx + dz * dz || 1), width, trail, delta: end - width },
      a.x + dx / 2,
      a.z + dz / 2,
      abs(dx) / 2 + width + 9,
      abs(dz) / 2 + width + 9,
    )
  }
  function pondRange(p, x, z) {
    const dx = (x - p.x) / p.rx
    const dz = (z - p.z - p.wave * sin(dx * 5)) / p.rz
    return sqrt(dx * dx + dz * dz)
  }
  function ground(x, z) {
    let y = raw(x, z)
    if (coast) y = y + (-4 - y) * smooth(-12, -27, x)
    for (const p of ponds.get(x, z)) {
      let r = pondRange(p, x, z)
      if (r < 1.75)
        y +=
          (p.y + 0.24 * smooth(0.93, 1.15, r) - 0.58 * smooth(1.04, 0.68, r) - y) *
          (1 - smooth(1.06, 1.75, r))
    }
    for (const p of pads.get(x, z)) {
      const k = (x - p.x) ** 2 + (z - p.z) ** 2
      if (k < 61) y += (p.y - y) * smooth(61, 12, k)
    }
    return y
  }
  function pond(x, z) {
    for (const p of ponds.get(x, z)) if (pondRange(p, x, z) < 1) return p
  }
  function height(x, z) {
    let p = pond(x, z)
    if (p) return p.y + (abs(x - p.bridge) < 0.95 ? 0.23 : 0)
    return coast && x < -22 ? max(-3.1, ground(x, z)) : ground(x, z)
  }
  function surface(x, z) {
    const p = pond(x, z)
    if (p && abs(x - p.bridge) < 0.95) return 'dirt'
    if (p || (coast && x < -22 && ground(x, z) < -3.1)) return frozen ? 'ice' : 'water'
    if (frozen) return 'snow'
    const { trail, fairway } = detail(x, z)
    if (desert) return sin(x * 0.39 + z * 0.16) > 0.48 ? 'rock' : 'sand'
    if (trail < 0) return biome === 5 ? 'gravel' : 'dirt'
    if (coast && x < -9) return 'sand'
    if (fairway > -1 && (biome === 8 || season === 'Autumn')) return 'leaves'
    if (fairway > 2) return alpine ? 'rock' : 'dirt'
    return 'grass'
  }
  const direction = phase + 0.42,
    windSpeed =
      (0.6 + rng() * 1.5 + d * 0.32) *
      (coast ? 1.75 : 1) *
      (weather === 'Strong wind' || weather === 'Thunderstorm' ? 2.3 : 1)
  function wind(x, y, z, t) {
    let w = windSpeed * (1 + 0.17 * sin(t * 0.96 + x * 0.021) + 0.09 * cos(z * 0.13 - t * 2.36))
    if (biome === 0 || biome === 6 || biome === 8) w *= 0.66 + 0.36 * smooth(0, 13, y - raw(x, z))
    const a = direction + 0.28 * sin(0.02 * z + t * 0.37) + 0.1 * cos(0.05 * x)
    return {
      x: w * sin(a),
      z: -w * cos(a),
      y: alpine ? 0.55 * cos(0.06 * z + t * 0.43) : 0.02 * sin(x * 0.08 + t),
    }
  }
  function addPond(x, z, rx, rz, bridge, wave = 1) {
    const p = { x, z, rx, rz, bridge, wave, y: raw(x, z) - 0.38 }
    water.push(p)
    ponds.add(p, x, z, rx * 1.8, rz * 1.8 + wave)
    addPath({ x: bridge, z: z - rz - 4 }, { x: bridge, z: z + rz + 4 }, 1.05, true)
    return p
  }
  function extend(count) {
    while (holes.length < count) {
      const i = holes.length,
        lane = floor(i / 3),
        sign = lane % 2 ? 1 : -1,
        turn = i > 0 && i % 3 === 0,
        prev = holes.at(-1)?.basket
      let x = lane * 61
      const tee = !i ? { x: 0, z: 0 } : { x: x + (rng() - 0.5) * 7, z: prev.z + (turn ? 0 : sign * 13) }
      const putting = cfg.mode === 'Putting',
        driving = cfg.mode === 'Distance'
      let len = putting
        ? 4 + i * 1.65
        : driving
          ? 166
          : !i
            ? 76 + (d - 2) * 11 + floor(rng() * 14)
            : floor((64 + rng() * 80) * (0.68 + d * 0.17))
      let basket = { x: x + (i ? (rng() - 0.5) * 19 : 0), z: tee.z + sign * len }
      if (putting) basket.x = tee.x
      let bend = !i ? 1.6 : (rng() - 0.5) * 2 * (6 + d * 3.5)
      if (putting || driving) bend = 0
      const width = (driving ? 18 : [12.8, 10.4, 8.2, 6.9, 5.4][d]) * (biome === 7 ? 1.3 : 1)
      // Reserve a continuous throwing lane. Reject acute bends and extreme gradients.
      for (let tries = 0; tries < 8; tries++) {
        let grade = 0,
          last = raw(tee.x, tee.z)
        for (let j = 1; j <= 10; j++) {
          let u = j * 0.1,
            v = raw(tee.x + (basket.x - tee.x) * u + bend * sin(Math.PI * u), tee.z + sign * len * u)
          grade = max(grade, (abs(v - last) * 10) / len)
          last = v
        }
        if (abs(bend) < 0.19 * len && grade < 0.32 + 0.13 * d) break
        bend *= 0.7
        basket.x = (tee.x + 3 * basket.x) * 0.25
      }
      const line = []
      for (let j = 0; j <= 12; j++) {
        let u = j / 12
        line.push({
          x: tee.x + (basket.x - tee.x) * u + bend * sin(Math.PI * u),
          z: tee.z + sign * len * u,
          w: width * (0.86 + 0.22 * sin(Math.PI * u) + 0.065 * cos(u * 9)),
        })
        if (j) addPath(line[j - 1], line[j], line[j - 1].w, false, line[j].w)
      }
      if (prev) addPath(prev, tee, 1.25, true)
      const causeway =
        !putting && !driving && !desert && (i % 3 === 0 || biome === 2 || biome === 6 || rng() < 0.24)
      let river
      if (causeway) {
        let mid = line[5],
          lake = biome === 2 || biome === 5 || biome === 9
        river = addPond(
          mid.x,
          mid.z,
          lake ? 23 : 17,
          lake ? min(len * 0.12, 10) : 2.3,
          mid.x + width * 0.64,
          lake ? 0.7 : 1.25,
        )
      }
      for (const p of [tee, basket]) {
        p.y = raw(p.x, p.z)
        pads.add(p, p.x, p.z, 14)
      }
      const distance = dist(tee, basket),
        rise = basket.y - tee.y
      const mando =
        i > 0 && !putting && !driving && i % 3 === 1 && d > 0 ? { ...line[4], gate: width * 0.82 } : null
      const ob = i % 3 === 2 && !putting && !driving ? x + width + 8 + rng() * 4 : null
      const par = putting
        ? 1
        : 3 +
          Number(distance + rise * 2 + abs(bend) * 1.55 + (mando ? 9 : 0) > 116) +
          Number(distance + rise * 2 > 181)
      holes.push({
        tee,
        basket,
        line,
        bend,
        sign,
        width,
        river,
        mando,
        ob,
        par,
        distance,
        rise,
        num: i + 1,
        angle: bearing(tee, basket),
      })
    }
  }
  extend(cfg.count)
  function add(a, b, r, kind = 'wood') {
    structures.add(
      { a, b, r, kind },
      (a.x + b.x) / 2,
      (a.z + b.z) / 2,
      abs(a.x - b.x) / 2 + r + 2,
      abs(a.z - b.z) / 2 + r + 2,
    )
  }
  return {
    seed,
    biome,
    season,
    weather,
    holes,
    extend,
    water,
    ground,
    pond,
    pondRange,
    wind,
    detail,
    height,
    surface,
    clearance: (x, z) => detail(x, z).clearance,
    near: () => [],
    add,
    structures,
    frozen,
  }
}
export function assess(hole, start, shot) {
  let last = start,
    prev = start
  for (const f of shot.frames) {
    const gate = hole.mando,
      side = hole.sign
    let missed = false
    if (gate && (prev.z - gate.z) * side <= 0 && (f.z - gate.z) * side > 0)
      missed = abs(f.x - gate.x) > gate.gate
    if (missed || (hole.ob !== null && f.x > hole.ob)) {
      shot.penalty = missed ? 'mando' : 'ob'
      shot.caught = false
      shot.lie = missed ? { x: gate.x, z: gate.z - side * 2 } : { x: hole.ob - 1, z: last.z }
      break
    }
    last = prev
    prev = f
  }
  return shot
}
