import { smooth, clamp } from './course.js'
// Sample in world space so adjacent chunks share the same positions and UVs.
// The simulation always reads the continuous ground function directly.
export const span = 32
export function sampleTile(world, i, j) {
  const b = world.biome,
    wet = /rain|storm/i.test(world.weather)
  const count = (span + 1) ** 2
  const heights = new Float32Array(count),
    soil = new Float32Array(count),
    colors = new Float32Array(3 * count)
  for (let v = 0; v < count; v++) {
    const x = i * span + (v % (span + 1)) - span / 2,
      z = j * span + Math.floor(v / (span + 1)) - span / 2
    heights[v] = world.ground(x, z)
    const { fairway: f, trail } = world.detail(x, z)
    const n =
      Math.sin(x * 0.34 + z * 0.27) * 0.39 +
      Math.sin(z * 0.56 - x * 0.24) * 0.22 +
      Math.sin(x * 1.62) * Math.cos(z * 1.1) * 0.15
    const rough = smooth(-2, 2, f + n * 2),
      path = smooth(0.68, -0.38, trail + n * 0.4)
    let r = (0.87 - 0.55 * rough) * (1 - path) + 1.6 * path
    let g = (0.96 - 0.52 * rough) * (1 - path) + 1.48 * path
    let blue = (0.66 - 0.39 * rough) * (1 - path) + 1.28 * path
    let dirt = clamp(rough * 0.88 + path + n * 0.11)
    if (b === 4 || (b === 3 && x < -9)) {
      r = 2.9
      g = 1.94
      blue = 1.08
      dirt = 0.89
    }
    if (world.frozen) {
      r = 4.8
      g = 4.4
      blue = 7.5
      dirt = 0.55
    }
    if (world.pond(x, z)) {
      r = 0.29
      g = 0.34
      blue = 0.31
      dirt = 1
    }
    let weight = (1 + 0.17 * n) * (wet ? 0.77 : 1)
    if (b === 5) weight *= 1 + 0.086 * Math.sin(z * 1.7)
    colors[3 * v] = r * weight
    colors[3 * v + 1] = g * weight
    colors[3 * v + 2] = blue * weight
    soil[v] = dirt
  }
  return { heights, colors, soil }
}
