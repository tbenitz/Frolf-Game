/* A seeded nursery. Twigs and needles are drawn at load time and packed into
   one cutout atlas. UVs use a small inset to avoid bleeding at distance. */
import * as T from 'three'

export function rng(n) {
  return () => {
    n |= 0
    n = (n + 0x6d2b79f5) | 0
    let x = Math.imul(n ^ (n >>> 15), 1 | n)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
export function canvasTexture(canvas) {
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 2
  return map
}
let cachedCanvas
export function plantMap(quality) {
  if (cachedCanvas && cachedCanvas.quality === quality) return canvasTexture(cachedCanvas)
  const tile = [256, 384, 512, 512, 512][quality],
    atlas = document.createElement('canvas')
  atlas.width = atlas.height = 4 * tile
  const c = atlas.getContext('2d', { willReadFrequently: true })
  const R = rng(403624)
  function begin(i) {
    c.restore()
    c.save()
    c.setTransform(tile / 512, 0, 0, tile / 512, (i % 4) * tile, Math.floor(i / 4) * tile)
    c.beginPath()
    c.rect(0, 0, 512, 512)
    c.clip()
  }
  function gray(x) {
    const n = Math.min(255, Math.max(0, x | 0))
    return 'rgb(' + n + ',' + n + ',' + n + ')'
  }
  function stroke(x, y, X, Y, w, col) {
    c.strokeStyle = col
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.stroke()
  }
  function dot(x, y, a, b, angle, col) {
    c.fillStyle = col
    c.beginPath()
    c.ellipse(x, y, a, b, angle, 0, Math.PI * 2)
    c.fill()
  }
  // Scale plates, pale birch lenticels, speckled stone and palm scars.
  for (let i of [0, 1, 2, 3, 11, 14, 15]) {
    begin(i)
    c.fillStyle = gray(i === 1 ? 230 : i === 15 ? 255 : 178)
    c.fillRect(0, 0, 512, 512)
    if (i === 15) continue
    if (i === 0 || i === 1 || i === 3 || i === 11) {
      for (let k = 0; k < 1600; k++) {
        const x = R() * 512,
          y = R() * 512,
          w = 2 + R() ** 4 * 35,
          h = R() * 90 + 8
        if (i === 0) {
          const a = (R() - 0.5) * 0.28
          dot(x, y, w * 0.5, h * 0.62, a, gray(45 + 105 * R()))
          dot(x + 3, y + 1, w * 0.43, h * 0.57, a, gray(130 + 115 * R()))
        } else if (i === 1) {
          const col = R() < 0.05 ? gray(35 + R() * 90) : gray(185 + R() * 63)
          dot(x, y, 8 + R() * 35, 1 + R() ** 6 * 9, R() * 0.23 - 0.13, col)
        } else if (i === 3) {
          dot(x, y, w + 18, h * 0.085 + 0.3, -0.08, gray(62 + 177 * R()))
        } else {
          stroke(x, y, x, y + h, w * 0.25, gray(115 + R() * 125))
        }
      }
    }
    for (let s = 32; s >= 2; s >>= 1) {
      c.globalAlpha = i === 2 || i === 14 ? 0.33 : 0.16
      for (let k = 0; k < 5200 / s / s; k++) {
        const x = R() * 512,
          y = R() * 512
        dot(x, y, (0.3 + R() * 1.9) * s, (R() + 0.3) * s * (i === 0 ? 2 : 1), R() * 2, gray(R() * 255))
      }
    }
  }
  // Oak branch with branching vein, sunlit edges and many individual leaves.
  begin(4)
  function oak(x, y, h, a, d) {
    const X = x + Math.sin(a) * h,
      Y = y - Math.cos(a) * h
    stroke(x, y, X, Y, 1.5 + d * 1.4, '#836b4e')
    if (d) {
      for (let j = 0; j < 5; j++) {
        const t = 0.38 + j * 0.15
        oak(
          x + (X - x) * t,
          y + (Y - y) * t,
          h * (0.39 + R() * 0.27),
          a + (j === 4 ? 0.08 : (j % 2 ? 1 : -1) * (0.55 + 0.57 * R())),
          d - 1,
        )
      }
    } else {
      for (let j = 0; j < 5; j++) {
        const t = 0.13 + j * 0.21,
          px = x + (X - x) * t,
          py = y + (Y - y) * t
        const A = a + (R() - 0.5) * 0.8 + (j % 2 ? 1 : -1) * (0.55 + R() * 0.7)
        const v = R() * 14 + 9
        dot(
          px + Math.sin(A) * v * 0.58,
          py - Math.cos(A) * v * 0.58,
          v * 0.35,
          v * 0.72,
          A,
          gray(121 + R() * 134),
        )
      }
    }
  }
  oak(253, 512, 201, 0, 3)
  oak(253, 512, 159, -0.76, 3)
  oak(253, 512, 149, 0.73, 3)
  // Fir sprays and the finely divided leaflets of ferns and palms.
  for (let i of [5, 6, 7]) {
    begin(i)
    const pine = i === 5,
      palm = i === 7
    for (let j = 0; j < 48; j++) {
      const f = j / 48
      const x = 256 + Math.sin(f * 6) * 7,
        y = 504 - f * 481
      const s = j % 2 ? 1 : -1
      const span = palm
        ? Math.sin(0.26 + f * 2.8)
        : Math.pow(1 - f, 0.58) * (0.68 + 0.4 * Math.sin(f * 4))
      const w = (170 + R() * 60) * span * s,
        h = (palm ? 58 : 82) + (pine ? R() * 109 : R() * 50)
      const X = x + w,
        Y = y - h * Math.min(1, (1 - f) * 3.25)
      if (pine || i === 6) {
        stroke(x, y, X, Y, pine ? 4 : 2, gray(140 + R() * 100))
        for (let k = 1; k < (pine ? 62 : 34); k++) {
          const f = k / (pine ? 62 : 34),
            e = k % 2 ? 1 : -1
          const u = x + w * f,
            v = y + (Y - y) * f
          const m = (pine ? 15 + R() * 32 : 14 + R() * 7) * (1 - 0.52 * f)
          stroke(u, v, u + m * s * 0.55, v + e * m, pine ? 2 + R() * 2 : 5, gray(120 + R() * 133))
        }
      } else {
        c.fillStyle = gray(133 + R() * 119)
        c.beginPath()
        c.moveTo(x, y)
        c.quadraticCurveTo(x + w * 0.7, Y - 24, X, Y + 61)
        c.quadraticCurveTo(x + w * 0.66, Y + 5, x, y + 17)
        c.fill()
      }
    }
    stroke(256, 512, 256, 9, 5, gray(223))
  }
  for (let i of [8, 9]) {
    begin(i)
    for (let k = 0; k < (i === 8 ? 140 : 24); k++) {
      const x = 90 + R() * 332,
        y = 520,
        dx = (x - 256) * 0.43 + (R() - 0.5) * 135,
        h = 195 + R() * 283 - Math.abs(dx) * 0.53
      c.fillStyle = gray(110 + R() * 145)
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + dx * 0.13, y - h * 0.74, x + dx, y - h)
      c.quadraticCurveTo(x + dx * 0.17 + 3, y - h * 0.69, x + R() * 11 + 4, y)
      c.fill()
      if (i === 9) {
        const col = ['#ffbf31', '#f8e5a7', '#b4a0ed', '#e49258'][k % 4]
        for (let n = 0; n < 17; n++)
          dot(x + dx + (R() - 0.5) * 24, y - h + R() * 52, R() * 9 + 2, 6, R(), col)
      }
    }
  }
  // Fine meadow blades. The long transparent gaps between blades preserve
  // texture from the underlying terrain rather than forming clumps.
  begin(10)
  for (let n = 0; n < 81; n++) {
    const x = 13 + R() * 486,
      dx = (R() - 0.5) * 46,
      h = 145 + R() * 355
    c.fillStyle = gray(189 + R() * 66)
    c.beginPath()
    c.moveTo(x, 518)
    c.quadraticCurveTo(x + dx * 0.22, 520 - h * 0.79, x + dx, 520 - h)
    c.quadraticCurveTo(x + dx * 0.22 + R() * 3, 520 - h * 0.79, x + 2 + R() * 2, 518)
    c.fill()
  }
  begin(12)
  for (let i = 0; i < 65; i++)
    dot(30 + R() * 452, 30 + R() * 452, 8 + R() * 8, 16 + R() * 14, 6 * R(), gray(100 + R() * 155))
  begin(13)
  for (let i = 0; i < 10; i++) {
    const x = R() * 470 + 21
    for (let k = 0; k < 100; k++) {
      const y = k * 5.2,
        px = x + Math.sin(k * 0.18) * 9
      stroke(px, y, x + Math.sin((k + 1) * 0.18) * 9, y + 5.2, 3, gray(151))
      if (R() > 0.42) dot(px + (k % 2 ? 9 : -9), y, 6, 15, k % 2 ? -0.47 : 0.47, gray(150 + R() * 105))
    }
  }
  c.restore()
  atlas.quality = quality
  cachedCanvas = atlas
  const bark = new Image()
  const texture = canvasTexture(atlas)
  bark.onload = () => {
    c.drawImage(bark, 0, 0, tile, tile)
    texture.needsUpdate = true
  }
  bark.src = new URL('../assets/textures/bark.webp', import.meta.url)
  return texture
}
