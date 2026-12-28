import { assess, bearing, clamp, dist } from './course.js'
import { discs, simulate, solvePutt, suggest } from './physics.js'

const { sin, cos, abs, min, max, hypot, round } = Math
const blocked = new Set(['trunk', 'branch', 'root', 'wood', 'log', 'rock'])

// Check an actual sequence of attainable lies, not just a straight line between pads.
// Each leg starts where the previous simulation stopped. This remains a reference
// route, as gusts, tee offset, handedness and the player's release can all differ.
export function validateHole(world, hole) {
  const { tee, basket, line, mando, width, sign } = hole
  const legs = [],
    shots = []
  const wet = /rain|thunder/i.test(world.weather)
  let checked = 0,
    valid = false,
    lie = tee
  const probe = (settings) => {
    const { start } = settings
    checked++
    const result = assess(hole, start, simulate({ world, hole, wet, ...settings }))
    if (result.penalty || result.events.some((e) => blocked.has(e.type))) return null
    const p = result.lie
    if (!result.caught) {
      const h = world.height,
        gradient = hypot(h(p.x + 0.5, p.z) - h(p.x - 0.5, p.z), h(p.x, p.z + 0.5) - h(p.x, p.z - 0.5))
      if (!Number.isFinite(gradient) || gradient > 0.53 || world.surface(p.x, p.z) === 'water')
        return null
      if (world.clearance(p.x, p.z) > 1.25) return null
    }
    return { ...settings, wet, result }
  }
  // Bound retries even if a custom world has no legal corridor.
  for (let leg = 0; leg < 8 && checked < 42; leg++) {
    const start = { ...lie, y: lie.y + 1.15 }
    const remaining = dist(lie, basket)
    let best,
      score = Infinity
    if (remaining <= 15.5) {
      const settings = { start, technique: 'Putt', disc: discs[24] }
      const { yaw, pitch, power } = solvePutt({ world, hole, wet, ...settings })
      const candidate = probe({ ...settings, yaw, pitch, power })
      if (candidate?.result.caught) best = candidate
    }
    if (!best) {
      const u = clamp((lie.z - tee.z) / (basket.z - tee.z))
      const gateAhead = mando && (mando.z - lie.z) * sign > 0
      // The corridor widths are measured on the course centerline. A dogleg, a
      // mandatory gate or a blind uphill drive may need a shorter intermediate lie.
      let target = basket
      if (gateAhead || remaining > 102 || (u < 0.34 && abs(hole.bend) > 0.78 * width)) {
        target = line[gateAhead ? 6 : min(12, round((u + 0.57) * 12))]
      }
      const spots = [
        target,
        basket,
        line[min(12, round((u + 0.54) * 12))],
        line[min(12, round((u + 0.3) * 12))],
        line[min(12, round(u * 12) + 2)],
      ]
      // Favor the main corridor, then test a higher line, both sides and a layup.
      const tests = [
        [0, 0, 0],
        [1, 0, 0.055],
        [0, -0.32, 0.055],
        [0, 0.32, 0.074],
        [2, 0, 0.09],
        [3, 0, 0.015],
        [3, -0.35, 0.05],
        [3, 0.35, 0.085],
        [4, 0, 0.025],
        [4, 0.43, 0.055],
        [4, -0.43, 0.055],
      ]
      for (const [index, side, loft] of tests) {
        const source = spots[index]
        const p = hole.ob === null ? source : { ...source, x: min(hole.ob - 1.6, source.x) }
        const d = dist(lie, p)
        if (d < 2 || ((p.z - lie.z) * sign < 0 && source !== basket)) continue
        const disc = discs[index === 4 ? 24 : d > 116 ? 0 : d > 90 ? 6 : d > 37 ? 12 : 18]
        const technique = d <= 37 ? 'Approach' : 'Backhand'
        const rise = world.height(p.x, p.z) - lie.y
        const aim = bearing(lie, p)
        const wind = world.wind(start.x, start.y, start.z, 0)
        const cross = wind.x * cos(aim) + wind.z * sin(aim)
        const yaw = aim + side * min(0.28, width / d) - cross * min(0.019, d * 0.00018)
        const guess = suggest(d, rise, technique, disc)
        const power = clamp(guess.power - (index === 3 ? 0.03 : 0))
        const pitch = guess.pitch + loft
        const candidate = probe({ start, yaw, pitch, power, technique, disc })
        if (!candidate) continue
        const { result } = candidate,
          left = dist(result.lie, basket)
        if (result.caught) {
          best = candidate
          break
        }
        if (left > remaining - max(0.65, remaining * 0.08)) continue
        const cost =
          left +
          0.31 * dist(result.lie, target) +
          max(world.clearance(result.lie.x, result.lie.z) + 1, 0) * 2
        if (cost < score) {
          score = cost
          best = candidate
        }
        if (
          left < 11 ||
          (left < 0.65 * remaining && dist(result.lie, target) < width) ||
          (index >= 3 && dist(result.lie, p) < width * 0.8)
        )
          break
      }
    }
    if (!best) break
    shots.push(best)
    lie = best.result.caught ? basket : best.result.lie
    legs.push(lie)
    if (best.result.caught) {
      valid = true
      break
    }
  }
  // For a drive reaching the putting circle, the player can aim directly at the pin.
  const aim = legs.length && dist(legs[0], basket) > 11 ? legs[0] : basket
  return { aim, distance: dist(tee, aim), legs, checked, valid, shots }
}
