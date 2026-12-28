import * as T from 'three'
import { Tailor, V, decal } from './model.js'

function foil(c, disc, color) {
  const N = 256,
    L = Math.PI * 2
  c.translate(N, N)
  c.fillStyle = '#fff'
  c.fillRect(-N, -N, 512, 512)
  const ink = new T.Color(color)
  const dark = ink.r + ink.b + ink.g > 0.4 ? '#162433' : '#ecefe0'
  const light = dark === '#162433' ? '#fffce1' : '#d9f264'
  const ring = (r, w, a, b, shade) => {
    c.strokeStyle = shade
    c.lineWidth = w
    c.beginPath()
    c.arc(0, 0, r, a, b)
    c.stroke()
  }
  ring(236, 5, 0, L, dark)
  ring(229, 3, 0, L, light)
  ring(198, 2, 0, L, dark)
  const count = disc.speed ?? 7
  for (let i = 0; i < count; i++) ring(210, 9, (i * L) / count, ((i + 0.903) * L) / count, dark)
  for (let i = 0; i < 26; i++) ring(177 - i * 3, 1.6, -2.61 + i * 0.012, -0.47 - i * 0.012, dark)
  c.fillStyle = dark
  c.beginPath()
  c.moveTo(-167, -29)
  c.lineTo(-68, -104)
  c.lineTo(-79, -68)
  c.lineTo(14, -141)
  c.lineTo(97, -73)
  c.lineTo(93, -92)
  c.lineTo(165, -29)
  c.fill()
  c.beginPath()
  c.moveTo(-51, -78)
  c.lineTo(12, -129)
  c.lineTo(42, -95)
  c.lineTo(16, -106)
  c.lineTo(20, -89)
  c.fillStyle = light
  c.fill()
  c.textAlign = 'center'
  c.font = 'italic bold 71px Arial'
  c.fillStyle = dark
  c.fillText((disc.name ?? 'Wild').toUpperCase(), 0, 36, 356)
  c.fillRect(-133, 54, 266, 4)
  c.font = 'bold 30px Arial'
  c.fillText([disc.speed, disc.glide, disc.turn, disc.fade].join('   '), 0, 96, 265)
  c.font = 'bold 18px Arial'
  c.fillText('D I S C   W I L D', 0, 142)
  ring(186, 3, 0.81, 2.34, dark)
}

export function makeDisc(color = 0xff8938, disc = {}) {
  const radius = (disc.diameter ?? 0.215) * 0.5
  const rim = disc.rim ?? 0.014,
    shoulder = 0.006 + 0.003 * ((disc.speed ?? 5) / 14)
  const profile = [
    [0, 0.006],
    [radius - rim - 0.006, 0.004],
    [radius - rim - 0.002, 0.002],
    [radius - rim - 0.001, -0.007],
    [radius - rim, -0.009],
    [radius - rim + 0.003, -0.009],
    [radius - 0.003, -0.01 + shoulder * 0.6],
    [radius, -0.007 + shoulder * 0.7],
    [radius - 0.001, 0.002],
    [radius - 0.006, 0.0045],
    [radius - 0.019, 0.008],
    [radius - 0.047, 0.0094],
    [0, 0.01],
  ].map(([x, y]) => new T.Vector2(x, y))
  const shape = new T.LatheGeometry(profile, 64)
  const { position, uv } = shape.attributes
  for (let i = 0; i < position.count; i++) {
    const top = i % profile.length >= 8
    if (top) uv.setXY(i, 0.5 + position.getX(i) / (2 * radius), 0.5 - position.getZ(i) / (2 * radius))
    else uv.setXY(i, 0.01, 0.01)
  }
  const tex = decal((c) => foil(c, disc, color), 512)
  const material = new T.MeshStandardMaterial({
    map: tex,
    color,
    roughness: 0.285,
    metalness: 0.07,
    emissive: color,
    emissiveIntensity: 0.19,
  })
  const mesh = new T.Mesh(shape, material)
  mesh.name = disc.name ?? 'Club disc'
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

export function makeBag() {
  const m = new Tailor(),
    id = m.bone(0, 0)
  const dark = '#172938',
    trim = '#e7a542',
    fabric = '#1d5859',
    shadow = '#10151d'
  const section = (x, y, z, a) => {
    const fx = Math.sin(a),
      fz = Math.cos(a)
    return [
      x / Math.pow(Math.max(0.0001, Math.abs(fx)), 0.62),
      y,
      z / Math.pow(Math.max(0.0001, Math.abs(fz)), 0.62),
    ]
  }
  const pack = (col, lo, hi, w, d, x, z, r = 0.014) => {
    m.loft(
      id,
      col,
      [
        [lo, 0, 0, z, x],
        [lo, w - r, d - r, z, x],
        [lo + r, w, d, z, x],
        [hi - r, w, d, z, x],
        [hi, w - r, d - r, z, x],
        [hi, 0, 0, z, x],
      ],
      32,
      null,
      section,
    )
  }
  pack(dark, 0, 0.391, 0.176, 0.098, 0, -0.051, 0.029)
  pack(shadow, 0.014, 0.279, 0.171, 0.036, 0, 0.04)
  pack(dark, 0.274, 0.405, 0.167, 0.092, 0, 0.055, 0.032)
  pack(fabric, 0.293, 0.371, 0.143, 0.025, 0, 0.137)
  pack(trim, 0.293, 0.3, 0.14, 0.026, 0, 0.139, 0.003)
  pack(shadow, 0.004, 0.059, 0.188, 0.155, 0, 0.002)
  pack(fabric, 0.016, 0.123, 0.169, 0.029, 0, 0.139)
  pack(dark, 0.102, 0.122, 0.168, 0.031, 0, 0.142, 0.004)
  for (let s of [-1, 1]) {
    pack(fabric, 0.046, 0.29, 0.036, 0.091, s * 0.176, 0.027)
    pack(dark, 0.09, 0.26, 0.045, 0.06, s * 0.19, 0.06)
    pack(trim, 0.246, 0.252, 0.043, 0.06, s * 0.19, 0.06, 0.002)
    pack(fabric, 0.051, 0.36, 0.036, 0.042, s * 0.091, -0.132)
    m.loft(
      id,
      dark,
      [
        [0.384, 0.013, 0.012, 0, s * 0.063],
        [0.427, 0.013, 0.012, 0, s * 0.055],
        [0.447, 0.016, 0.012, 0, s * 0.042],
      ],
      10,
    )
  }
  pack(trim, 0.431, 0.453, 0.051, 0.016, 0, 0, 0.006)
  m.loft(
    id,
    '#b2b8b2',
    [
      [0.248, 0.029, 0.029, 0.06, 0.19],
      [0.333, 0.029, 0.029, 0.06, 0.19],
      [0.352, 0.018, 0.018, 0.06, 0.19],
    ],
    16,
  )
  m.loft(
    id,
    shadow,
    [
      [0.349, 0.022, 0.022, 0.06, 0.19],
      [0.367, 0.022, 0.022, 0.06, 0.19],
      [0.367, 0, 0, 0.06, 0.19],
    ],
    16,
  )
  for (let i = 0; i < 11; i++) {
    const color = ['#ffe096', '#f26144', '#9cb9bb', '#fff3e0', '#539b99', '#f5b135'][i % 6]
    const start = m.p.length
    m.loft(
      id,
      color,
      [
        [-0.012, 0, 0],
        [-0.009, 0.09, 0.09],
        [0, 0.106, 0.106],
        [0.009, 0.098, 0.098],
        [0.012, 0, 0],
      ],
      28,
    )
    for (let j = start; j < m.p.length; j += 3) {
      const x = m.p[j]
      m.p[j] = m.p[j + 1] + (i - 5) * 0.024
      m.p[j + 1] = 0.154 + x
      m.p[j + 2] += 0.062
    }
  }
  const mesh = new T.Mesh(
    m.geometry(false),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, side: T.DoubleSide }),
  )
  mesh.name = 'Field pack'
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
