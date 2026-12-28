import test from 'node:test'
import assert from 'node:assert/strict'
import { createCourse, assess, dist } from '../src/course.js'
import { sampleTile, span } from '../src/terrain.js'
import { emptyRecords, logShot, logRound, pool, courseKey } from '../src/records.js'
const config = {
  seed: 'FOX RUN',
  count: 9,
  weather: 'Clear',
  season: 'Summer',
  difficulty: 2,
  biome: 0,
  mode: 'Quick round',
  assist: 'Full',
  control: 'Arcade',
  winter: true,
}
test('Endless course extension keeps existing holes and follows the seed', () => {
  const w = createCourse(config),
    a = structuredClone(w.holes)
  w.extend(27)
  assert.deepEqual(w.holes.slice(0, 9), a)
  assert.deepEqual(w.holes, createCourse({ ...config, count: 27 }).holes)
  assert.notDeepEqual(w.holes.slice(0, 9), createCourse({ ...config, seed: 'RANDOM' }).holes)
  for (const h of w.holes) {
    assert.ok(h.distance >= 60)
    for (const p of [h.tee, h.basket]) {
      assert.notEqual(w.surface(p.x, p.z), 'water')
      assert.ok(w.detail(p.x, p.z).clearance < 0)
    }
    if (h.num > 1) {
      const previous = w.holes[h.num - 2].basket
      assert.ok(dist(h.tee, previous) < 90)
      assert.ok(w.detail((previous.x + h.tee.x) / 2, (previous.z + h.tee.z) / 2).trail < 0)
    }
  }
})
test('Adjacent terrain chunks agree at all edge samples', () => {
  for (let biome = 0; biome < 10; biome++) {
    const w = createCourse({ ...config, biome }),
      a = sampleTile(w, 0, -1),
      b = sampleTile(w, 1, -1)
    for (let j = 0; j <= span; j++) {
      const i = j * (span + 1)
      assert.equal(a.heights[i + span], b.heights[i])
      assert.equal(a.soil[i + span], b.soil[i])
      assert.deepEqual(
        a.colors.slice((i + span) * 3, (i + span + 1) * 3),
        b.colors.slice(i * 3, (i + 1) * 3),
      )
    }
  }
})
test('Mandatory gates and marked boundary crossings apply one penalty', () => {
  const { holes } = createCourse(config)
  for (let n of [1, 2]) {
    const h = holes[n],
      fail = { x: h.ob !== null ? h.ob + 2 : h.mando.x + h.mando.gate + 1, z: h.basket.z }
    const s = assess(h, h.tee, { caught: true, frames: [h.tee, fail] })
    assert.equal(s.caught, false)
    assert.equal(s.penalty, n === 1 ? 'mando' : 'ob')
    if (n === 1) assert.ok((s.lie.z - h.mando.z) * h.sign < 0)
    else assert.ok(s.lie.x < h.ob)
  }
})
test('Scoring counts relief strokes and separates seed and assistance records', () => {
  const world = createCourse(config),
    s = emptyRecords(),
    row = { throws: 0, penalties: 0, par: 3, metres: 0 }
  logShot(s, { distance: 70, penalty: 'water', events: [{ type: 'branch' }] }, row, false, 77, world)
  logShot(s, { distance: 11, caught: true, events: [{ type: 'chains' }] }, row, true, 11, world)
  assert.equal(s.water, 1)
  assert.equal(s.trees, 1)
  assert.equal(s.longPutts, 1)
  assert.equal(s.strokes, 3)
  assert.equal(s.birdies, 0)
  assert.equal(s.holes, 1)
  assert.equal(logRound(s, config, -2), true)
  assert.equal(logRound(s, config, 3), false)
  assert.equal(s.best[courseKey(config)], -2)
  assert.notEqual(courseKey(config), courseKey({ ...config, seed: 'Other' }))
  assert.notEqual(pool(config), pool({ ...config, assist: 'Off' }))
})
