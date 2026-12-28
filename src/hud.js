import { dist, random, clamp } from './course.js'
export const $ = (id) => document.getElementById(id)
export const displayScore = (n) => (!n ? 'E' : n > 0 ? '+' + n : String(n))
export const scoreName = (n, p) =>
  n === 1
    ? 'Ace!'
    : {
        '-3': 'Albatross',
        '-2': 'Eagle',
        '-1': 'Birdie',
        0: 'Par',
        1: 'Bogey',
        2: 'Double bogey',
        3: 'Triple bogey',
      }[n - p] || displayScore(n - p) + ' over par'
const symbols = {
  sound: 'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 5q6 7 0 14',
  muted: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6M22 9l-6 6',
  settings: 'M5 4h14M5 20h14M3 12h18M8 2v4M15 10v4M10 18v4',
  camera: 'M2 7h5l2-3h6l2 3h5v13H2ZM12 9a4 4 0 1 0 .01 0',
  pause: 'M8 6v12M16 6v12',
  flag: 'M5 21V3c5-3 9 4 15 0v10c-6 4-10-3-15 0',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  close: 'M5 5l14 14M19 5L5 19',
  curve: 'M3 19Q13 20 20 5M11 7l9-2 1 9',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0ZM5 10h14M12 2v8',
  move: 'M3 12h18M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4M7 8l-4 4 4 4M17 8l4 4-4 4',
  expand: 'M14 4h6v6M20 4l-7 7M4 14v6h6M4 20l7-7',
  play: 'M6 3l14 9L6 21Z',
  next: 'M3 12h17m-6-6 6 6-6 6',
  replay: 'M4 12a8 8 0 1 1 2 6M4 5v7h7',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16',
  card: 'M3 4h18v16H3ZM3 9h18M3 14h18M9 4v16',
}
export const icon = (k) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
  (k === 'pause' ? 3.8 : 1.8) +
  '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  symbols[k] +
  '"/></svg>'
document.querySelectorAll('[data-icon]').forEach((e) => {
  e.innerHTML = icon(e.dataset.icon)
  if (e.title) e.setAttribute('aria-label', e.title)
})
export function discArt(color) {
  return `<svg viewBox="0 0 100 100"><defs><radialGradient id="d" cx="39%" cy="27%" r="75%"><stop stop-color="#fff" stop-opacity=".4"/><stop offset=".63" stop-color="#fff" stop-opacity="0"/><stop offset=".91" stop-opacity=".24"/><stop offset=".96" stop-color="white" stop-opacity=".35"/><stop offset="1" stop-opacity=".28"/></radialGradient></defs><circle cx="50" cy="50" r="49" fill="${color}"/><circle cx="50" cy="50" r="49" fill="url(#d)"/><g transform="rotate(-15 50 50)" fill="#182424"><circle cx="50" cy="50" r="41" stroke="#0e1619" fill="none" opacity=".28"/><path d="M11 56 37 33 44 40 61 23 87 54 60 34 52 46 63 43 85 58 50 51 30 58 43 45 37 40Z"/><path d="M15 63q36-14 73 1Q52 58 15 63m16 5 43-2-25 6Z"/><text x="50" y="82" text-anchor="middle" font-size="10" font-family="Fast" font-style="italic">DISC WILD</text></g></svg>`
}
export function drawMap(canvas, world, hole, pos, yaw, path, large = false) {
  const ctx = canvas.getContext('2d'),
    size = canvas.width
  let holes = large ? world.holes : [hole],
    pts = holes.flatMap((h) => [h.basket, h.tee]).concat(pos)
  let range = (k) => {
    let axis = pts.map((p) => p[k])
    return [Math.min(...axis), Math.max(...axis)]
  }
  let [l, r] = range('x'),
    [t, b] = range('z'),
    cx = (r + l) / 2,
    cz = (b + t) / 2
  let scale =
    size / (large ? Math.max(54, r - l, b - t) * 1.13 : Math.max(43, Math.hypot(r - l, b - t) * 1.29))
  const toScreen = (p) => [size / 2 + (p.x - cx) * scale, size / 2 + (p.z - cz) * scale]
  const line = (a, color, w, dash = []) => {
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.setLineDash(dash)
    for (const p of a) ctx.lineTo(...toScreen(p))
    ctx.stroke()
    ctx.setLineDash([])
  }
  const circle = (p, color, r) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(...toScreen(p), r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#213f34'
  ctx.fillRect(0, 0, size, size)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const rnd = random(world.seed)
  for (let i = 0; i < 1200; i++) {
    const x = rnd() * size,
      z = rnd() * size
    ctx.fillStyle = ['#2c503e', '#193c32', '#264937', '#335741'][i % 4]
    ctx.beginPath()
    ctx.arc(x, z, 4 + rnd() * 16, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const h of holes) {
    if (large && h.num > 1) line([world.holes[h.num - 2].basket, h.tee], '#d4c4a4', 3, [3, 6])
    line(h.line, '#172e25', h.width * scale * 2.42 + 1)
    line(h.line, h === hole ? '#779456' : '#4f744b', h.width * scale * 2.16)
    line(h.line, h === hole ? '#95ac61' : '#5e8052', h.width * scale * 1.65)
    for (let i = 0; i < 58; i++) {
      const p = h.line[Math.floor(rnd() * 13)]
      circle(
        { x: p.x + (i % 2 === 0 ? -1 : 1) * (h.width + 1 + rnd() * 3), z: p.z + rnd() * 7 - 3.5 },
        i % 2 ? '#365939' : '#315434',
        (1 + rnd()) * scale,
      )
    }
    if (h.river) {
      const p = h.river
      ctx.beginPath()
      for (let j = 0; j <= 80; j++) {
        let a = (j * Math.PI) / 40
        ctx.lineTo(
          ...toScreen({
            x: p.x + p.rx * Math.cos(a),
            z: p.z + p.rz * Math.sin(a) + p.wave * Math.sin(Math.cos(a) * 5),
          }),
        )
      }
      ctx.fillStyle = world.frozen ? '#bfdacf' : '#458d98'
      ctx.fill()
      line(
        [
          { x: p.bridge, z: p.z - p.rz - 1 },
          { x: p.bridge, z: p.z + p.rz + 1 },
        ],
        '#daaf77',
        Math.max(2, scale * 2),
      )
    }
    if (h.ob !== null)
      line(
        [
          { x: h.ob, z: h.tee.z },
          { x: h.ob, z: h.basket.z },
        ],
        '#fa8862',
        4,
        [5, 6],
      )
    if (h.mando)
      for (let side of [-1, 1])
        circle({ x: h.mando.x + side * h.mando.gate, z: h.mando.z }, '#ff7546', 6)
    circle(h.tee, '#e2e8b6', large ? 4 : 9)
    if (large) {
      circle(h.basket, h === hole ? '#caff5c' : 'white', 15)
      ctx.fillStyle = '#132b1c'
      ctx.font = 'bold 18px Body'
      ctx.textAlign = 'center'
      ctx.fillText(h.num, ...toScreen(h.basket).map((v, i) => v + i * 6))
    }
  }
  if (!large) {
    for (let k = 0; k < 36; k++) {
      ctx.save()
      ctx.translate(204, 204)
      ctx.rotate((k * Math.PI) / 18)
      ctx.fillStyle = '#ffffff85'
      ctx.fillRect(-1.4, 188, 2.8, k % 9 ? 7 : 13)
      ctx.restore()
    }
    ctx.fillStyle = 'white'
    ctx.font = 'bold 24px Body'
    ctx.fillText('N', 195, 33)
    line([pos, hole.basket], '#f5f5ecb0', 3, [6, 10])
    if (path) line(path, '#ddff73', 4)
    const [x, z] = toScreen(hole.basket)
    circle(hole.basket, '#152b24', 19)
    circle(hole.basket, '#d3ff63', 14)
    circle(hole.basket, '#213b28', 7)
    ctx.fillStyle = '#fff'
    ctx.fillRect(x - 1.5, z - 26, 3, 28)
    ctx.fillStyle = '#f47343'
    ctx.fillRect(x, z - 26, 17, 12)
  }
  ctx.save()
  ctx.translate(...toScreen(pos))
  ctx.rotate(yaw)
  ctx.fillStyle = 'white'
  ctx.strokeStyle = '#142516'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(0, -21)
  ctx.lineTo(15, 15)
  ctx.lineTo(0, 10)
  ctx.lineTo(-15, 15)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
  ctx.restore()
}
