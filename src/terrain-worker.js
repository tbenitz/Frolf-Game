import { createCourse } from './course.js'
import { sampleTile } from './terrain.js'
let world
self.onmessage = ({ data }) => {
  const { cfg, a, b, key, count } = data
  if (cfg) {
    world = createCourse(cfg)
    return
  }
  if (count > world.holes.length) world.extend(count)
  const tile = sampleTile(world, a, b)
  self.postMessage(
    { a, b, key, count, tile },
    Object.values(tile).map((v) => v.buffer),
  )
}
