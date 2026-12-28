import test from 'node:test'
import assert from 'node:assert/strict'
import { specimen } from '../src/nursery.js'

test('seeded specimens keep the same branches and capsules between visits', () => {
  for (const name of ['oak', 'birch', 'fir', 'jungle', 'palm', 'cactus', 'dead', 'log', 'stone']) {
    const a = specimen(name, 1, 'Summer', false),
      b = specimen(name, 1, 'Summer', false)
    assert.deepEqual(a.capsules, b.capsules, name)
    assert.deepEqual(a.mesh.attributes.position.array, b.mesh.attributes.position.array, name)
    assert(a.capsules.length > 0)
    a.mesh.computeBoundingBox()
    for (const body of a.capsules) {
      assert(body.r > 0 && Number.isFinite(body.r))
      for (const point of [body.a, body.b]) {
        assert(a.mesh.boundingBox.distanceToPoint(point) <= body.r + 0.06, name)
      }
    }
    a.mesh.dispose()
    b.mesh.dispose()
  }
})

test('branches, trunks, roots, leaves, logs and boulders have physical representations', () => {
  const kinds = new Set()
  for (const name of ['fir', 'oak', 'log', 'stone']) {
    const tree = specimen(name, 0, 'Summer', false)
    tree.capsules.forEach((c) => kinds.add(c.kind))
    tree.mesh.dispose()
  }
  for (const k of ['branch', 'trunk', 'leaves', 'root', 'log', 'rock']) assert(kinds.has(k), k)
})

test('winter fir snow cover changes the visible geometry while preserving solid branches', () => {
  const summer = specimen('fir', 0, 'Summer', false),
    winter = specimen('fir', 0, 'Winter', false)
  assert(winter.mesh.index.count > summer.mesh.index.count)
  const solids = (t) => t.capsules.filter((c) => c.kind !== 'leaves')
  assert.deepEqual(solids(winter), solids(summer))
  summer.mesh.dispose()
  winter.mesh.dispose()
})
