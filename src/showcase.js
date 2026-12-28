import { Vector3 } from 'three'
import { releasePoint } from './athlete.js'
import { bearing } from './course.js'
import { discs, simulate } from './physics.js'

export const showcases = [
  'Straight drive',
  'Hyzer around a tree',
  'Low forehand under branches',
  'Trunk deflection',
  'Downhill drive',
  'Putt into the chains',
]

// FOX RUN · Woodland · Standard · Hole 1, clear summer. Only the release
// settings are stored. Every replay runs the same collision queries as a round.
// The two shots from the left bank show the difference a hyzer makes.
const releases = [
  // x, z, disc index, technique, yaw (null aims at the pole), pitch, power, added tilt
  [0, 0, 12, 'Backhand', 0, 0.15, 0.72],
  [-10.6, -25.5, 12, 'Hyzer', 0.67, 0.15, 0.66, -0.23],
  [9.4, -25, 12, 'Forehand', 0.06, 0, 0.58],
  [-10.6, -25.5, 12, 'Backhand', null, 0.15, 0.66],
  [-5, 4, 9, 'Backhand', 0.026, 0, 0.79],
  [0, -72, 24, 'Putt', -0.025, 0.312, 0.54],
]
const up = new Vector3(0, 1, 0)
export function example(world, hole, index) {
  const [x, z, mold, technique, angle, pitch, power, tilt = 0] = releases[index]
  const pos = { x, y: world.height(x, z), z }
  const yaw = angle ?? bearing(pos, hole.basket)
  const settings = { disc: discs[mold], technique, yaw, pitch, power, tilt, time: 0 }
  const start = releasePoint(technique, false).applyAxisAngle(up, -yaw).add(pos)
  const result = simulate({ world, hole, start, ...settings })
  return { pos, ...settings, result }
}
