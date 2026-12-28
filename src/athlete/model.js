// DISC WILD – original club kit. Dimensions in metres. The ring hems, joints,
// footwear, hand details and embroidered clothing share a single skinned draw.
import * as T from 'three'
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const tau = Math.PI * 2,
  white = '#faf6e8',
  black = '#121a23',
  navy = '#1b2a35'
const kit = [
  ['#cb8a61', '#342423', '#0e5352', '#ffbc46', navy, 1],
  ['#e6a87c', '#68341f', '#b4412e', '#f5c887', '#202337', 0.955],
  ['#874f35', '#221919', '#204dac', '#ffe058', '#192845', 1.023],
]

export function decal(draw, w = 1024, h = w) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.wrapS = T.RepeatWrapping
  return map
}

function jersey(base, accent) {
  return decal(
    (c) => {
      c.fillStyle = base
      c.fillRect(0, 0, 2048, 1024)
      c.fillStyle = black + '51'
      c.beginPath()
      c.moveTo(0, 550)
      c.lineTo(1100, 890)
      c.lineTo(2048, 550)
      c.lineTo(2048, 1024)
      c.lineTo(0, 1024)
      c.fill()
      for (let i = 0; i < 45; i++) {
        c.beginPath()
        c.strokeStyle = i === 13 ? accent : '#ecffe8' + (i % 5 ? '23' : '44')
        c.lineWidth = i === 13 ? 6 : 2
        for (let x = 0; x <= 2050; x += 5) {
          let y =
            960 - i * 11 + 120 * Math.sin(x * 0.006 + i * 0.04) + 55 * Math.sin(x * 0.011 + i * 0.06)
          c.lineTo(x, y)
        }
        c.stroke()
      }
      for (let x of [512, 1536]) {
        c.strokeStyle = white
        c.lineWidth = 3
        c.beginPath()
        c.moveTo(x - 210, 150)
        c.lineTo(x - 289, 322)
        c.lineTo(x - 299, 690)
        c.lineTo(x - 268, 1010)
        c.stroke()
        c.strokeStyle = white + '7f'
        c.beginPath()
        c.moveTo(x + 210, 150)
        c.lineTo(x + 289, 322)
        c.lineTo(x + 299, 690)
        c.lineTo(x + 268, 1010)
        c.stroke()
      }
      c.fillStyle = accent
      c.fillRect(0, 58, 2048, 14)
      c.fillRect(0, 81, 2048, 5)
      c.textAlign = 'center'
      c.fillStyle = white
      c.font = 'italic 1000 94px Arial,sans-serif'
      c.fillText('DISC', 512, 268)
      c.fillText('WILD', 512, 343)
      c.fillStyle = accent
      c.font = 'bold 22px Arial,sans-serif'
      c.fillText('F I E L D   T E A M', 512, 382)
      for (const [x, y, scale] of [
        [512, 430, 1],
        [1675, 266, 1.4],
      ]) {
        c.save()
        c.translate(x, y)
        c.scale(scale, scale)
        c.beginPath()
        c.moveTo(-58, 3)
        c.lineTo(-17, -28)
        c.lineTo(-22, -10)
        c.lineTo(15, -31)
        c.lineTo(57, 3)
        c.lineTo(26, -9)
        c.lineTo(32, 4)
        c.fill()
        c.restore()
      }
      let state = 1488
      for (let i = 0; i < 70000; i++) {
        state = (state * 16807) % 2147483647
        c.fillStyle = i % 2 ? '#ffffff15' : '#0000002a'
        c.fillRect(state % 2048, Math.floor(state / 2048) % 1024, 1.5, 2.5)
      }
      c.fillStyle = '#fff'
      c.fillRect(0, 0, 36, 36)
    },
    2048,
    1024,
  )
}

// Cross sections are [height, half width, half depth, sagittal offset,
// lateral offset]. Multiple shapes may share a skeleton and an atlas.
export class Tailor {
  constructor() {
    this.p = []
    this.c = []
    this.u = []
    this.i = []
    this.w = []
    this.b = []
    this.rest = []
  }
  bone(x, y, z = 0) {
    this.rest.push(V(x, y, z))
    return this.rest.length - 1
  }
  loft(id, color, rows, n = 16, skin = null, deform = null, tex = false) {
    let start = this.p.length / 3
    let C = new T.Color(color),
      origin = this.rest[id]
    for (let j = 0; j < rows.length; j++) {
      let [y, w, d, z = 0, x = 0] = rows[j]
      const [other, k, primary = id] = skin ? skin(y) : [id, 0]
      for (let a = 0; a <= n; a++) {
        let u = a / n,
          angle = tau * (u - 0.25)
        let px = w * Math.sin(angle),
          pz = d * Math.cos(angle)
        let q = deform ? deform(px, y, pz, angle, j) : [px, y, pz]
        this.p.push(q[0] + x + origin.x, q[1] + origin.y, q[2] + z + origin.z)
        let shade = q[3] ?? 1
        this.c.push(C.r * shade, C.g * shade, C.b * shade)
        this.u.push(...(tex ? [u, (y - rows[0][0]) / (rows.at(-1)[0] - rows[0][0])] : [0.007, 0.984]))
        this.b.push(primary, other, 0, 0)
        this.w.push(1 - k, k, 0, 0)
        if (j && a) {
          const A = start + j * (n + 1) + a,
            B = A - n - 1
          this.i.push(B - 1, B, A, A, A - 1, B - 1)
        }
      }
    }
  }
  oval(id, col, x, y, z, w, h, d, n = 10) {
    this.loft(
      id,
      col,
      [-90, -60, -30, 0, 30, 60, 90].map((t) => {
        let s = (t * Math.PI) / 180
        return [y + h * Math.sin(s), w * Math.cos(s), d * Math.cos(s), z, x]
      }),
      n,
    )
  }
  geometry(rig = true) {
    const g = new T.BufferGeometry()
    for (const [name, arr, size] of [
      ['position', this.p, 3],
      ['color', this.c, 3],
      ['uv', this.u, 2],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(arr, size))
    if (rig) {
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.b, 4))
      g.setAttribute('skinWeight', new T.Float32BufferAttribute(this.w, 4))
    }
    g.setIndex(this.i)
    g.computeVertexNormals()
    // Join the UV seam without merging differently mapped vertices.
    const norms = g.attributes.normal,
      averages = new Map()
    for (let i = 0; i < norms.count; i++) {
      const key = this.p
        .slice(i * 3, i * 3 + 3)
        .map((v) => Math.round(v * 1e6))
        .join(',')
      const list = averages.get(key)
      if (list) list.push(i)
      else averages.set(key, [i])
    }
    averages.forEach((list) => {
      if (list.length < 2) return
      const normal = V()
      for (const i of list) normal.add(V().fromBufferAttribute(norms, i))
      normal.normalize()
      for (const i of list) norms.setXYZ(i, normal.x, normal.y, normal.z)
    })
    return g
  }
}

export function rig(look) {
  const [skin, hair, base, accent, shorts, stature] = kit[look] || kit[0]
  const m = new Tailor(),
    slim = look === 1 ? 0.91 : 1
  const band = (id, col, y, w, d, h = 0.012, z = 0, x = 0) =>
    m.loft(
      id,
      col,
      [
        [y, w, d, z, x],
        [y + h, w, d, z, x],
      ],
      20,
    )
  const hips = m.bone(0, 0.958),
    chest = m.bone(0, 1.25),
    head = m.bone(0, 1.565)
  const tint = (color, v) => new T.Color(color).multiplyScalar(v)
  const falloff = (v, w) => Math.exp((-v * v) / (w * w))
  const blend = (bone, weight) => [bone, T.MathUtils.clamp(weight, 0, 1)]
  function wrinkle(x, y, z, a, j) {
    let curl = Math.sin(7 * a + 0.3 * y) + 0.7 * Math.cos(13 * a - 5 * y) + 0.35 * Math.sin(17 * a + j)
    let size = 1 + 0.016 * curl
    let shadow = 0.22 * falloff(y - 0.125, 0.08) * falloff(Math.abs(Math.sin(a)) - 1, 0.3)
    return [x * size, y + 0.004 * curl, z * size, 1 + curl * 0.081 - shadow]
  }
  // Soft shoulder yoke, folded hem, compression collar.
  m.loft(
    chest,
    '#ffffff',
    [
      [-0.273, 0.171, 0.134, 0.012],
      [-0.269, 0.186, 0.14, 0.011],
      [-0.252, 0.184, 0.143, 0.01],
      [-0.21, 0.174, 0.135, 0.006],
      [-0.197, 0.18, 0.138, 0.003],
      [-0.154, 0.163, 0.133, 0.004],
      [-0.117, 0.165, 0.129],
      [-0.09, 0.169, 0.123],
      [-0.04, 0.166, 0.118, -0.004],
      [0.037, 0.182, 0.127, -0.01],
      [0.108, 0.201, 0.14, -0.01],
      [0.161, 0.214, 0.141, -0.01],
      [0.197, 0.23, 0.13, -0.003],
      [0.23, 0.226, 0.117],
      [0.249, 0.202, 0.108],
      [0.274, 0.152, 0.097],
      [0.285, 0.084, 0.078],
      [0.285, 0, 0],
    ].map(([y, w, ...rest]) => [y, w * slim, ...rest]),
    48,
    (y) => blend(hips, (-y + 0.08) / 0.31),
    wrinkle,
    true,
  )
  m.loft(
    chest,
    skin,
    [
      [0.26, 0.077, 0.074],
      [0.29, 0.066, 0.066],
      [0.354, 0.059, 0.066, -0.015],
      [0.403, 0.058, 0.059, -0.019],
    ],
    24,
    (y) => blend(head, (y - 0.28) * 10),
  )
  m.loft(
    chest,
    base,
    [
      [0.274, 0.106, 0.099],
      [0.289, 0.091, 0.083],
      [0.302, 0.078, 0.074],
    ],
    28,
  )
  band(chest, accent, 0.296, 0.081, 0.078, 0.005)
  // Chino waist, seat & crotch.
  m.loft(
    hips,
    shorts,
    [
      [-0.109, 0.095, 0.076],
      [-0.08, 0.151, 0.109, 0.012],
      [-0.048, 0.17, 0.126, 0.017],
      [0.012, 0.179, 0.129, 0.019],
      [0.087, 0.166, 0.112],
    ],
    32,
    null,
    wrinkle,
  )
  // Head with tapered jaw, cheeks and brow ridge.
  m.loft(
    head,
    skin,
    [
      [-0.009, 0, 0, -0.081],
      [0, 0.039, 0.047, -0.077],
      [0.021, 0.062, 0.074, -0.05],
      [0.052, 0.072, 0.087, -0.036],
      [0.081, 0.077, 0.093, -0.03],
      [0.094, 0.078, 0.092, -0.028],
      [0.1, 0.079, 0.092, -0.027],
      [0.119, 0.078, 0.098, -0.026],
      [0.155, 0.077, 0.095, -0.026],
      [0.184, 0.064, 0.079, -0.021],
      [0.205, 0.026, 0.026, -0.021],
      [0.209, 0, 0],
    ],
    48,
    null,
    (x, y, z, a) => {
      const front = Math.max(0, -Math.cos(a))
      const socket = falloff(Math.abs(x) - 0.031, 0.022) * falloff(y - 0.099, 0.012) * front
      const cheek = falloff(Math.abs(x) - 0.043, 0.021) * falloff(y - 0.074, 0.018) * front
      const visor = falloff(y - 0.127, 0.036) * front
      return [x, y, z + 0.005 * socket - 0.003 * cheek, 1 - 0.29 * socket + 0.046 * cheek - 0.21 * visor]
    },
  )
  m.loft(
    head,
    skin,
    [
      [0.057, 0.005, 0.007, -0.12],
      [0.065, 0.017, 0.016, -0.124],
      [0.074, 0.012, 0.016, -0.13],
      [0.103, 0.009, 0.011, -0.119],
      [0.124, 0.008, 0.007, -0.116],
    ],
    16,
  )
  m.oval(head, tint(skin, 0.51), 0, 0.037, -0.123, 0.024, 0.003, 0.002, 16)
  m.oval(head, tint(skin, 0.81), 0, 0.033, -0.122, 0.02, 0.004, 0.003, 16)
  for (const s of [-1, 1]) {
    m.oval(head, skin, s * 0.078, 0.075, -0.012, 0.014, 0.033, 0.018)
    m.oval(head, tint(skin, 0.6), s * 0.086, 0.077, -0.021, 0.006, 0.021, 0.009)
    m.oval(head, hair, s * 0.031, 0.111, -0.119, 0.018, 0.0037, 0.003)
    m.oval(head, tint(skin, 0.35), s * 0.032, 0.097, -0.109, 0.0163, 0.006, 0.006)
    m.oval(head, white, s * 0.031, 0.096, -0.11, 0.015, 0.005, 0.006)
    m.oval(head, hair, s * 0.031, 0.096, -0.116, 0.0049, 0.005, 0.002)
    m.oval(head, black, s * 0.031, 0.096, -0.118, 0.003, 0.003, 0.001)
    m.oval(head, white, s * 0.031 + 0.001, 0.097, -0.119, 0.0009, 0.0009, 0.0005)
    m.oval(head, hair, s * 0.075, 0.111, -0.037, 0.006, 0.034, 0.015)
  }
  if (look === 0)
    m.loft(
      head,
      tint(hair, 1.55),
      [
        [-0.013, 0, 0, -0.081],
        [-0.006, 0.045, 0.051, -0.078],
        [0.018, 0.066, 0.079, -0.048],
        [0.028, 0.07, 0.074, -0.042],
        [0.047, 0.072, 0.066, -0.036],
      ],
      24,
    )
  if (look === 0)
    for (const s of [-1, 1]) {
      m.oval(head, hair, s * 0.069, 0.058, -0.049, 0.006, 0.037, 0.017)
      m.oval(head, hair, s * 0.014, 0.048, -0.121, 0.016, 0.005, 0.003)
    }
  m.loft(
    head,
    hair,
    [
      [0.061, 0.051, 0.035, 0.036],
      [0.084, 0.069, 0.055, 0.02],
      [0.125, 0.08, 0.07, 0.01],
      [0.163, 0.074, 0.077, -0.014],
      [0.189, 0.05, 0.061, -0.016],
    ],
    28,
  )
  for (let i = 0; i < 19; i++) {
    let a = i * 0.157
    m.oval(
      head,
      tint(hair, 1 + 0.3 * Math.cos(i * 4)),
      0.072 * Math.cos(a),
      0.088 + 0.021 * Math.cos(a) ** 2,
      0.061 * Math.sin(a) + 0.011,
      0.009,
      0.03 + 0.012 * Math.sin(i * 3),
      0.011,
      7,
    )
  }
  if (look === 1) {
    m.oval(head, hair, 0, 0.111, 0.098, 0.041, 0.041, 0.055)
    m.oval(head, accent, 0, 0.089, 0.132, 0.034, 0.016, 0.027)
    m.loft(
      head,
      hair,
      [
        [-0.143, 0.008, 0.008, 0.17],
        [-0.077, 0.042, 0.031, 0.152],
        [-0.01, 0.046, 0.035, 0.132],
        [0.062, 0.04, 0.03, 0.14],
        [0.093, 0.025, 0.025, 0.132],
      ],
      24,
      null,
      wrinkle,
    )
  }
  // Six-panel cap with piped bill, adjustment strap and stitched seams.
  const hat = look === 0 ? navy : base
  m.loft(
    head,
    hat,
    [
      [0.1, 0.088, 0.107, -0.024],
      [0.154, 0.094, 0.117, -0.024],
      [0.194, 0.083, 0.104, -0.022],
      [0.216, 0.061, 0.08, -0.021],
      [0.23, 0.032, 0.038, -0.018],
      [0.234, 0, 0, -0.019],
    ],
    36,
    null,
    (x, y, z, a) => [x, y - 0.011 * Math.cos(a), z, 0.95 - 0.09 * Math.cos(6 * a)],
  )
  m.oval(head, accent, 0, 0.235, -0.018, 0.012, 0.006, 0.012)
  m.oval(head, hair, 0, 0.115, 0.086, 0.046, 0.023, 0.005)
  band(head, base, 0.104, 0.094, 0.117, 0.013, -0.024)
  m.oval(head, accent, 0.031, 0.111, 0.089, 0.008, 0.008, 0.003)
  m.oval(head, accent, 0, 0.181, -0.133, 0.022, 0.015, 0.003)
  for (let i = -1; i <= 1; i++)
    m.oval(
      head,
      white,
      i * 0.013,
      0.146,
      0.089 - 0.002 * Math.abs(i),
      0.004,
      0.01 - 0.002 * Math.abs(i),
      0.002,
    )
  for (const [col, y] of [
    [accent, 0.123],
    [hat, 0.126],
  ]) {
    m.loft(
      head,
      col,
      [
        [y, 0.083, 0.066, -0.141],
        [y + 0.004, 0.083, 0.066, -0.141],
        [y + 0.004, 0, 0, -0.141],
      ],
      38,
      null,
      (x, y, z) => [x, y - x * x * 3 + z * 0.19, z],
    )
  }
  const limbs = []
  for (const s of [1, -1]) {
    const arm = m.bone(0.205 * slim * s, 1.463),
      fore = m.bone(0.205 * slim * s, 1.156),
      palm = m.bone(0.205 * slim * s, 0.883),
      thigh = m.bone(0.092 * s, 0.938),
      shin = m.bone(0.092 * s, 0.51),
      foot = m.bone(0.092 * s, 0.08)
    limbs.push({ arm, fore, palm, thigh, shin, foot, s })
    m.loft(
      arm,
      skin,
      [
        [-0.59, 0.029, 0.023],
        [-0.56, 0.032, 0.025],
        [-0.52, 0.032, 0.025],
        [-0.477, 0.038, 0.033],
        [-0.417, 0.049, 0.045],
        [-0.378, 0.05, 0.048],
        [-0.325, 0.044, 0.04],
        [-0.305, 0.044, 0.044],
        [-0.27, 0.048, 0.046],
        [-0.23, 0.055, 0.054],
        [-0.167, 0.061, 0.059],
        [-0.094, 0.054, 0.063],
        [-0.022, 0.053, 0.062],
      ].map(([y, w, d]) => [y, w * slim, d * slim]),
      20,
      (y) => (y < -0.51 ? [palm, (-y - 0.51) * 10, fore] : blend(fore, (-y - 0.24) * 7.5)),
    )
    // wrist band and watch
    if (s < 0) {
      band(fore, black, -0.26, 0.038, 0.033, 0.029)
      m.oval(fore, black, -0.033, -0.247, 0, 0.012, 0.024, 0.023)
      m.oval(fore, base, -0.043, -0.247, 0, 0.004, 0.018, 0.018)
    }
    m.loft(
      arm,
      base,
      [
        [-0.194, 0.062, 0.064],
        [-0.167, 0.064, 0.065],
        [-0.121, 0.071, 0.075],
        [-0.074, 0.077, 0.08],
        [-0.018, 0.082, 0.087],
        [0.027, 0.074, 0.083],
        [0.051, 0.056, 0.064],
        [0.062, 0.029, 0.046],
        [0.065, 0, 0],
      ],
      28,
      (y) => blend(chest, (y + 0.043) * 7.25),
      wrinkle,
    )
    band(arm, white, -0.194, 0.068, 0.069, 0.023)
    band(arm, accent, -0.167, 0.069, 0.07, 0.008)
    band(arm, base, -0.193, 0.069, 0.07, 0.006)
    for (let i = -1; i <= 1; i++)
      m.oval(
        arm,
        i === 0 ? accent : white,
        s * 0.077,
        -0.061,
        i * 0.012,
        0.003,
        0.017 - 0.005 * Math.abs(i),
        0.003,
      )
    // Palm axis points down locally; fingers curl around the underside of rim.
    m.loft(
      palm,
      skin,
      [
        [-0.11, 0.014, 0.033],
        [-0.091, 0.018, 0.041],
        [-0.069, 0.023, 0.043],
        [-0.032, 0.022, 0.035],
        [0, 0.025, 0.026],
        [0.015, 0.024, 0.022],
      ],
      16,
    )
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.019,
        l = 0.151 - 0.005 * (i - 1) ** 2
      m.loft(
        palm,
        skin,
        [
          [-l - 0.009, 0, 0, z, -0.044 * s],
          [-l, 0.009, 0.009, z, -0.043 * s],
          [-l + 0.013, 0.01, 0.01, z, -0.018 * s],
          [-0.106, 0.01, 0.01, z, -0.002 * s],
          [-0.087, 0.009, 0.009, z, 0],
        ],
        9,
      )
    }
    m.loft(
      palm,
      skin,
      [
        [-0.099, 0, 0, -0.021, -0.064 * s],
        [-0.092, 0.01, 0.011, -0.028, -0.061 * s],
        [-0.072, 0.014, 0.014, -0.037, -0.041 * s],
        [-0.044, 0.017, 0.016, -0.03, -0.016 * s],
        [-0.023, 0.014, 0.015, -0.015, 0],
      ],
      10,
    )
    // Legs, cloth shorts, articulated knees and anatomical calves
    m.loft(
      thigh,
      skin,
      [
        [-0.84, 0.026, 0.022],
        [-0.78, 0.031, 0.028],
        [-0.73, 0.031, 0.034, 0.004],
        [-0.663, 0.045, 0.048, 0.013],
        [-0.603, 0.056, 0.06, 0.015],
        [-0.552, 0.059, 0.06, 0.015],
        [-0.511, 0.055, 0.057, 0.011],
        [-0.468, 0.05, 0.054, 0.004],
        [-0.433, 0.055, 0.062, -0.004],
        [-0.413, 0.055, 0.063, -0.005],
        [-0.382, 0.059, 0.063],
        [-0.346, 0.067, 0.072],
        [-0.29, 0.078, 0.08],
        [-0.21, 0.082, 0.086],
      ],
      24,
      (y) => blend(shin, (-y - 0.361) * 7.45),
    )
    m.loft(
      thigh,
      shorts,
      [
        [-0.322, 0.091, 0.095],
        [-0.311, 0.092, 0.096],
        [-0.287, 0.09, 0.097],
        [-0.251, 0.096, 0.098],
        [-0.181, 0.097, 0.102],
        [-0.095, 0.099, 0.108, 0.008],
        [-0.031, 0.093, 0.118, 0.015],
        [0.018, 0.078, 0.1, 0.018],
        [0.067, 0.056, 0.082, 0.017],
      ],
      28,
      (y) => blend(hips, (y + 0.16) * 5),
      wrinkle,
    )
    band(thigh, tint(shorts, 1.38), -0.322, 0.093, 0.098, 0.011)
    m.oval(thigh, tint(shorts, 1.42), s * 0.094, -0.22, 0.002, 0.004, 0.082, 0.003)
    for (const i of [-1, 1]) {
      m.oval(thigh, tint(shorts, 2.06), s * 0.093, -0.249, i * 0.011, 0.004, 0.054, 0.002)
      m.oval(thigh, white, s * 0.087, -0.269 + i * 0.006, -0.043, 0.004, 0.003, 0.014)
    }
    m.loft(
      shin,
      white,
      [
        [-0.43, 0.036, 0.036],
        [-0.37, 0.039, 0.038],
        [-0.315, 0.037, 0.036, 0.001],
        [-0.272, 0.042, 0.043, 0.005],
        [-0.268, 0.041, 0.042, 0.005],
      ],
      18,
    )
    band(shin, base, -0.29, 0.042, 0.044, 0.01, 0.005)
    band(shin, accent, -0.303, 0.041, 0.043, 0.006, 0.005)
    // Shoes with tread, foam stack, toe box, heel clip, lacing & tongue
    for (const [col, y, h, w] of [
      [black, -0.08, 0.009, 0.055],
      [white, -0.071, 0.026, 0.056],
    ]) {
      m.loft(
        foot,
        col,
        [
          [y, 0, 0, -0.058],
          [y, w, 0.148, -0.058],
          [y + h, w, 0.149, -0.058],
        ],
        28,
        null,
        (x, y, z) => [x * (1 - z * 1.22), y + 0.014 * (Math.max(0, -z) / 0.15) ** 4, z],
      )
    }
    m.loft(
      foot,
      base,
      [
        [-0.046, 0.055, 0.147, -0.058],
        [-0.025, 0.053, 0.145, -0.058],
        [-0.006, 0.052, 0.134, -0.053],
        [0.009, 0.052, 0.098, -0.024],
        [0.045, 0.046, 0.064, 0.002],
        [0.057, 0.035, 0.048, 0.007],
      ],
      28,
      null,
      (x, y, z) => [x * (1 - z), y, z],
    )
    m.oval(foot, accent, 0, 0.016, 0.063, 0.03, 0.021, 0.011)
    m.oval(foot, base, 0, 0.029, 0.068, 0.012, 0.027, 0.006)
    m.oval(foot, accent, 0, 0.042, 0.073, 0.009, 0.003, 0.002)
    m.oval(foot, white, s * 0.049, -0.015, -0.063, 0.008, 0.013, 0.062)
    for (let i = 0; i < 5; i++)
      m.oval(foot, white, 0, 0.004 + 0.011 * i, -0.132 + i * 0.02, 0.039, 0.004, 0.005, 8)
  }
  const material = new T.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    map: jersey(base, accent),
    side: T.DoubleSide,
  })
  const mesh = new T.SkinnedMesh(m.geometry(), material)
  const bones = m.rest.map((p) => {
    const b = new T.Bone()
    b.position.copy(p)
    mesh.add(b)
    return b
  })
  mesh.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  mesh.castShadow = mesh.receiveShadow = true
  mesh.boundingSphere = new T.Sphere(V(0, 1, 0.65), 2.5)
  return { mesh, bones, hips, chest, head, limbs, slim, stature }
}
