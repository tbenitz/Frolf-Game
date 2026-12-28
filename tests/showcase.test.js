import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createCourse, dist } from '../src/course.js'
import { createFlora } from '../src/flora.js'
import { reserve } from '../src/landmarks.js'
import { makePark } from '../src/park.js'
import { simulate } from '../src/physics.js'
import { validateHole } from '../src/routes.js'
import { showcases, example } from '../src/showcase.js'

// Geometry test only. Skip CPU texture painting in Node while keeping the real
// seeded stems, foliage, branch capsules, terrain, signs and bridge rails.
function fixture(biome, seed, difficulty, weather) {
  const cfg = { biome, difficulty, seed, count: 9, season: 'Summer', weather }
  const world = createCourse(cfg)
  reserve(world)
  const scene = new THREE.Scene()
  const flora = createFlora(scene, world, 0)
  const park = makePark(scene, world, new THREE.BufferGeometry())
  world.near = (x, z) => flora.near(x, z).concat(world.structures.get(x, z))
  return { world, flora, park }
}
function skipTextureDrawing(t) {
  const context = new Proxy({}, { get: () => () => context })
  globalThis.Image = class {}
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  t.after(() => {
    delete globalThis.Image
    delete globalThis.document
  })
}

test('Six live examples interact with real FOX RUN geometry', (t) => {
  skipTextureDrawing(t)
  const { world, flora, park } = fixture(0, 'FOX RUN', 2, 'Clear')
  t.after(() => flora.dispose())
  const hole = world.holes[0]
  park.select(hole)
  const shots = showcases.map((_, i) => example(world, hole, i))
  assert.equal(shots.length, 6)
  const [drive, curve, low, tree, long, putt] = shots
  assert.ok(drive.result.caught && drive.result.distance > 75)
  assert.deepEqual(curve.pos, tree.pos)
  assert.equal(tree.result.events[0].type, 'trunk')
  assert.ok(dist(curve.result.end, hole.basket) < 1)
  assert.ok(dist(tree.result.end, hole.basket) > 30)
  assert.ok(!curve.result.events.some((e) => e.type === 'trunk'))
  assert.ok(low.result.distance > 25 && !low.result.events.some((e) => e.type === 'branch'))
  // Two extra hundredths of a radian clips the branch above the forehand line.
  const higher = simulate({ ...low, start: low.result.frames[0], world, hole, pitch: low.pitch + 0.02 })
  assert.equal(higher.events[0].type, 'branch')
  assert.ok(long.result.distance > 80 && long.result.end.y < long.pos.y - 2)
  assert.ok(putt.result.caught)
  assert.equal(putt.result.events[0].type, 'chains')
  assert.equal(putt.result.events.at(-1).type, 'catch')
})

// Opt into the slow, full 180-hole matrix with DISC_WILD_STRESS=1 npm test.
test(
  'Both route matrices reach the basket in all ten biomes',
  { skip: !process.env.DISC_WILD_STRESS },
  (t) => {
    skipTextureDrawing(t)
    for (const [seed, difficulty, weather] of [
      ['FOX RUN', 2, 'Clear'],
      ['BARELY', 4, 'Strong wind'],
    ]) {
      for (let biome = 0; biome < 10; biome++) {
        const { world, flora, park } = fixture(biome, seed, difficulty, weather)
        for (const hole of world.holes) {
          park.select(hole)
          const route = validateHole(world, hole)
          assert.ok(route.valid, seed + ' biome ' + biome + ' hole ' + hole.num)
          assert.ok(route.shots.every((s) => !s.result.penalty))
        }
        flora.dispose()
      }
    }
  },
)
