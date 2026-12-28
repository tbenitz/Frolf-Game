import test from 'node:test'
import assert from 'node:assert/strict'
import { discs, techniques, suggest, solvePutt, simulate } from '../src/physics.js'
import { createCourse, dist } from '../src/course.js'
import { validateHole } from '../src/routes.js'

const world = {
  height: () => 0,
  surface: () => 'grass',
  near: () => [],
  wind: () => ({ x: 0, y: 0, z: 0 }),
}
const basket = (distance) => ({ basket: { x: 0, y: 0, z: -distance } })
const tee = {
  world,
  start: { x: 0, y: 1.15, z: 0 },
  hole: basket(1000),
  disc: discs[12],
  technique: 'Backhand',
  pitch: 0.15,
  power: 0.8,
}
const shot = (options) => simulate({ ...tee, ...options })
const kinds = (r) => r.events.map((e) => e.type)

test('Thirty physical molds produce distinct trajectories', () => {
  assert.equal(discs.length, 30)
  assert.equal(new Set(discs.map((d) => d.name)).size, 30)
  const ranges = discs.map((disc) => shot({ disc }).distance.toFixed(3))
  assert.equal(new Set(ranges).size, 30)
  assert.ok(shot({ disc: discs[0] }).distance > shot({ disc: discs[24] }).distance)
  assert.ok(shot({ disc: discs[2] }).end.x < 0 && shot({ disc: discs[5] }).end.x > 0)
})

test('Preview matches throw and frames remain continuous through a heading wrap', () => {
  const args = { disc: discs[3], yaw: Math.PI - 0.05 }
  const r = shot(args)
  assert.deepEqual(r, shot(args))
  assert.equal(r.frames.at(-1).t, r.duration)
  assert.equal(r.frames.at(-1).x, r.end.x)
  for (let i = 1; i < r.frames.length; i++) {
    const a = r.frames[i - 1],
      b = r.frames[i]
    assert.ok(b.t > a.t && b.t - a.t < 0.017)
    assert.ok(Math.abs(b.yaw - a.yaw) < 0.2)
  }
})

test('Release, spin direction and weather affect the flight', () => {
  for (const technique of techniques) {
    const disc = discs[0],
      o = { technique, disc, ...suggest(60, 0, technique, disc) }
    const a = shot(o),
      b = shot({ ...o, left: true })
    assert.ok(a.distance > 1 && a.duration < 18)
    assert.ok(Math.abs(a.end.x + b.end.x) < 0.001)
    assert.equal(a.frames[1].spin, -b.frames[1].spin)
  }
  assert.ok(shot({ technique: 'Forehand' }).end.x > 0 && shot({}).end.x < 0)
  assert.ok(shot({ technique: 'Hyzer' }).end.x < shot({ technique: 'Anhyzer' }).end.x)
  assert.ok(shot({ world: { ...world, wind: () => ({ x: 5, y: 0, z: 0 }) } }).end.x > 0)
  for (const change of [{ wet: true }, { spin: 0.4 }, { nose: -0.08 }, { power: 0.6 }, { tilt: 0.22 }])
    assert.notEqual(shot(change).distance, shot({}).distance)
})

test('Capsule impacts impede the drive without adding penalty strokes', () => {
  const obstacle = (kind, r) =>
    shot({
      world: { ...world, near: () => [{ a: { x: 0, y: 0, z: -5 }, b: { x: 0, y: 7, z: -5 }, r, kind }] },
    })
  for (const kind of ['trunk', 'rock', 'wood', 'root', 'log', 'branch']) {
    const r = obstacle(kind, 0.17)
    assert.equal(kinds(r)[0], kind)
    assert.equal(r.penalty, '')
    assert.ok(r.distance < 10)
  }
  const twig = obstacle('branch', 0.015),
    leaves = obstacle('leaves', 0.4)
  assert.ok(twig.distance > 10 && twig.distance < leaves.distance && leaves.distance < shot({}).distance)
})

test('Roll, skip, surface friction, winter toggle and dry relief', () => {
  const surface = (mat, winter = true) => shot({ world: { ...world, surface: () => mat }, winter })
  assert.ok(kinds(shot({ technique: 'Roller', pitch: 0.03 })).includes('roll'))
  assert.ok(kinds(surface('rock')).includes('skip'))
  assert.ok(surface('sand').distance < surface('dirt').distance)
  assert.ok(surface('snow').distance < surface('ice').distance)
  assert.equal(surface('ice', false).distance, surface('grass').distance)
  const r = shot({ world: { ...world, surface: (x, z) => (z < -30 ? 'water' : 'grass') } })
  assert.equal(r.penalty, 'water')
  assert.ok(r.lie.z >= -29 && r.lie.z < -28 && r.end.z < -30)
})

test('The solver hits real chains, slows, drops and settles in the tray', () => {
  for (let d = 0.5; d <= 15; d += 0.5) {
    const o = {
      ...tee,
      hole: basket(d),
      technique: 'Putt',
      disc: discs[24],
      world: { ...world, wind: () => ({ x: 3.5, y: 0, z: -1.6 }) },
    }
    const aim = solvePutt(o)
    const r = simulate({ ...o, ...aim })
    assert.ok(aim.caught && r.caught, 'distance ' + d)
    assert.equal(kinds(r)[0], 'chains')
    assert.equal(kinds(r).at(-1), 'catch')
    assert.ok(r.events.at(-1).t - r.events[0].t > 0.1)
    assert.ok(r.end.y > 0.62 && r.end.y < 0.65)
    assert.ok(Math.hypot(r.end.x, r.end.z + d) < 0.28)
  }
})

test('Glancing chain contact and low metal strikes can miss', () => {
  const technique = 'Putt',
    disc = discs[24]
  const o = { technique, disc, hole: basket(6), ...suggest(6, 0, technique, disc) }
  const glancing = shot({ ...o, yaw: Math.atan(0.29 / 6) })
  assert.ok(kinds(glancing).includes('chains') && !glancing.caught)
  const low = shot({ ...o, pitch: o.pitch - 0.09 })
  assert.ok(kinds(low).includes('metal') && !low.caught)
})

test('FOX RUN routes obey generated hazards, start at the last lie and finish in the tray', () => {
  const course = createCourse({
    seed: 'FOX RUN',
    biome: 0,
    difficulty: 2,
    weather: 'Clear',
    season: 'Summer',
    count: 9,
  })
  for (const hole of course.holes) {
    const route = validateHole(course, hole)
    assert.ok(route.valid && route.checked >= route.shots.length)
    assert.equal(route.legs.length, route.shots.length)
    let last = hole.tee
    for (const { start, result } of route.shots) {
      assert.equal(dist(start, last), 0)
      assert.equal(result.penalty, '')
      last = result.lie
    }
    assert.ok(route.shots.at(-1).result.caught)
  }
})

test('A sealed flight corridor is rejected', () => {
  const course = createCourse({
    seed: 'FOX RUN',
    biome: 0,
    difficulty: 2,
    weather: 'Clear',
    season: 'Summer',
    count: 1,
  })
  const y = course.holes[0].tee.y + 1.15
  const wall = { a: { x: -5, y, z: -1 }, b: { x: 5, y, z: -1 }, r: 0.88, kind: 'wood' }
  course.near = () => [wall]
  const r = validateHole(course, course.holes[0])
  assert.ok(!r.valid && r.checked > 1)
})
