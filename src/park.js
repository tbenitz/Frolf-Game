import { dress } from './landmarks.js'
import * as T from 'three'
import { dist, step, bearing } from './course.js'
import { makeBag } from './athlete.js'
const V = T.Vector3,
  PI = Math.PI
const mat = (color, roughness = 0.78, metalness = 0) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })
function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const v = new T.Mesh(g, m)
  v.position.set(x, y, z)
  v.castShadow = true
  v.receiveShadow = true
  parent.add(v)
  return v
}
function group(parent, p, angle = 0) {
  const g = new T.Group()
  g.position.copy(p)
  g.rotation.y = -angle
  parent.add(g)
  return g
}
function label(parent, text, w, h, x, y, z, bg = '#153932', fg = '#eeffc2', size = 90) {
  let el = document.createElement('canvas')
  el.width = 512
  el.height = Math.round((512 * h) / w)
  const c = el.getContext('2d')
  c.fillStyle = bg
  c.fillRect(0, 0, 512, el.height)
  c.font = '700 ' + size + 'px Sport, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = fg
  c.fillText(text, 256, el.height / 2, 474)
  let tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return mesh(
    parent,
    new T.PlaneGeometry(w, h),
    new T.MeshStandardMaterial({ map: tex, side: T.DoubleSide }),
    x,
    y,
    z,
  )
}
export async function targetAsset() {
  let buf = await (await fetch('./models/target.bin')).arrayBuffer()
  let data = new Int16Array(buf),
    n = data[0],
    g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from(data.slice(4, 4 + n), (v) => v * 0.0001),
      3,
    ),
  )
  g.setIndex(new T.BufferAttribute(new Uint16Array(buf, (4 + n) * 2), 1))
  for (let i = 0, start = 0; i < 3; i++) {
    g.addGroup(start, data[i + 1], i)
    start += data[i + 1]
  }
  g.computeVertexNormals()
  return g
}
export function makePark(scene, world, model) {
  const steel = mat(0xd2d9df, 0.29, 0.76),
    gold = mat(0xffb21b, 0.38, 0.27),
    charcoal = mat(0x202833),
    wood = mat(0x92633e),
    plank = mat(0xc09465),
    pine = mat(0x184637),
    chalk = mat(0xdde7ca),
    lime = mat(0xcafa54),
    red = mat(0xf55228)
  const unit = new T.BoxGeometry(),
    root = new T.Group()
  scene.add(root)
  let fixed = []
  function box(parent, w, h, d, m, x = 0, y = 0, z = 0) {
    const o = mesh(parent, unit, m, x, y, z)
    o.scale.set(w, h, d)
    fixed.push(o)
    return o
  }
  const baskets = [],
    stations = []
  const ring = new T.TorusGeometry(0.009, 0.0026, 4, 9).scale(1, 1.68, 1)
  const dummy = new T.Object3D(),
    links = new T.InstancedMesh(ring, steel, 24 * 23)
  links.frustumCulled = false
  links.castShadow = true
  root.add(links)
  const flagGeo = new T.PlaneGeometry(0.42, 0.26, 10, 3).translate(0.21, 0, 0)
  let active,
    impact = -10,
    hitAngle = 0
  function chains(t = 0) {
    const u = t - impact
    for (let n = 0; n < 24; n++) {
      const a = (n * PI) / 12,
        outer = n % 2 === 0,
        r = outer ? 0.273 : 0.218
      const amp =
        Math.exp(-u * 3.1) *
        (0.065 + 0.12 * Math.max(0, Math.cos(a - hitAngle))) *
        Math.sin(u * 19 + n * 0.42)
      for (let j = 0; j < 23; j++) {
        const v = j / 22,
          rad = r + (0.11 - r) * v - 0.023 * Math.sin(v * PI) + amp * Math.sin(v * PI * 0.8)
        dummy.position.set(
          rad * Math.sin(a),
          1.435 - 0.65 * v + 0.14 * Math.abs(amp) * v,
          rad * Math.cos(a),
        )
        dummy.rotation.set(0.19, a + ((j % 2) * PI) / 2, 0, 'YXZ')
        dummy.updateMatrix()
        links.setMatrixAt(n * 23 + j, dummy.matrix)
      }
    }
    links.instanceMatrix.needsUpdate = true
  }
  function basket(h) {
    const g = group(root, h.basket, h.angle)
    mesh(g, model, [steel, gold, charcoal])
    mesh(g, new T.CylinderGeometry(0.009, 0.012, 0.53, 8), steel, 0, 1.8, 0)
    label(g, String(h.num).padStart(2, '0'), 0.146, 0.114, 0, 1.484, 0.304, '#ffb700', '#182d20', 320)
    const flag = label(
      g,
      'DW   ' + String(h.num).padStart(2, '0'),
      0.42,
      0.26,
      0.21,
      1.932,
      0,
      '#cafa39',
      '#10251f',
      158,
    )
    flag.geometry.dispose()
    flag.geometry = flagGeo
    flag.position.x = 0
    const proxy = mesh(
      g,
      new T.CylinderGeometry(0.26, 0.12, 0.63, 12, 2, true),
      new T.MeshStandardMaterial({ wireframe: true, color: 0xbfcbd0 }),
      0,
      1.105,
      0,
    )
    baskets.push({ g, flag, proxy })
  }
  function structure(p, angle = 0) {
    return group(root, { ...p, y: world.height(p.x, p.z) }, angle)
  }
  function post(p, height, width, material = wood) {
    let obj = structure(p)
    box(obj, width, height + 0.19, width, material, 0, height / 2 - 0.095, 0)
    world.add(obj.position.clone(), obj.position.clone().add(new V(0, height, 0)), width * 0.65)
    return obj
  }
  // Hole furniture is built on demand. Each static obstruction also goes into the collision grid.
  function station(h) {
    dress(root, world, h)
    const t = h.tee,
      g = group(root, t, h.angle)
    let start = bearing(h.tee, h.basket)
    const el = document.createElement('canvas')
    el.width = 256
    el.height = 512
    const c = el.getContext('2d')
    c.fillStyle = '#727572'
    c.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 38000; i++) {
      c.fillStyle = i % 2 ? '#101b1c24' : '#ffffe622'
      c.fillRect((i * 131.8) % 256, Math.sin(i * 11) * 256 + 256, 1, 2)
    }
    c.fillStyle = '#e7eccb'
    c.fillRect(0, 12, 256, 4)
    c.font = '700 15px Sport'
    c.textAlign = 'center'
    c.fillText('D I S C   W I L D     /     ' + String(h.num).padStart(2, '0'), 128, 491)
    const tex = new T.CanvasTexture(el)
    tex.anisotropy = 4
    tex.colorSpace = T.SRGBColorSpace
    box(g, 2.32, 0.17, 4.35, charcoal, 0, -0.083, 1.39)
    for (const side of [-1, 1]) box(g, 0.092, 0.2, 4.47, wood, side * 1.193, -0.084, 1.39)
    mesh(
      g,
      new T.PlaneGeometry(2.3, 4.32),
      new T.MeshStandardMaterial({ map: tex }),
      0,
      0.009,
      1.39,
    ).rotation.x = -PI / 2
    const sign = step(t, start, 0.93, -2.46)
    let board = post(sign, 1.58, 0.14)
    board.rotation.y = -start + 0.23
    box(board, 0.77, 1.06, 0.092, wood, 0, 1.18, 0.091)
    label(board, String(h.num).padStart(2, '0'), 0.696, 0.59, 0, 1.37, 0.144, '#16342a', '#d1fa4c', 380)
    label(
      board,
      'PAR ' + h.par + '    /    ' + Math.round(h.distance) + ' M',
      0.696,
      0.211,
      0,
      0.968,
      0.144,
      '#edf2dc',
      '#17352b',
      94,
    )
    label(board, 'D I S C   W I L D', 0.696, 0.14, 0, 0.793, 0.144, '#16342a', '#f9efcf', 64)
    world.add({ ...sign, y: board.position.y + 0.72 }, { ...sign, y: board.position.y + 1.68 }, 0.35)
    const p = step(t, start, 1.3, 4.55),
      bench = structure(p, start - 0.9)
    for (let s of [-1, 1]) {
      box(bench, 0.12, 0.58, 0.5, charcoal, s * 0.69, 0.13, 0)
      box(bench, 0.075, 0.83, 0.08, charcoal, s * 0.69, 0.5, -0.25)
    }
    for (let i = 0; i < 4; i++) box(bench, 1.88, 0.063, 0.114, plank, 0, 0.454, -0.19 + i * 0.132)
    for (let i = 0; i < 3; i++) box(bench, 1.88, 0.132, 0.053, wood, 0, 0.62 + i * 0.153, -0.226)
    for (let y of [0.4, 0.77])
      world.add(
        { ...step(p, start - 0.9, 0, -0.85), y: bench.position.y + y },
        { ...step(p, start - 0.9, 0, 0.85), y: bench.position.y + y },
        0.21,
      )
    if (h.mando) {
      for (let s of [-1, 1]) {
        let gate = post({ x: h.mando.x + s * h.mando.gate, z: h.mando.z }, 3, 0.105, red)
        gate.rotation.y = -start
        label(
          gate,
          s * h.sign > 0 ? 'MUST   >' : '<   MUST',
          0.98,
          0.38,
          0,
          2.65,
          0.07,
          '#ad3317',
          '#ffffff',
          134,
        )
      }
    }
    if (h.ob !== null) {
      for (let j = 0; j <= h.distance; j += 5)
        post({ x: h.ob, z: h.tee.z + h.sign * j }, 0.88, 0.085, red)
    }
    if (h.river) {
      let p = h.river,
        u = (p.bridge - p.x) / p.rx,
        z = p.z + p.wave * Math.sin(u * 5),
        half = p.rz * Math.sqrt(1 - u * u) + 1.44
      const bridge = group(root, { x: p.bridge, y: p.y, z })
      let n = Math.ceil((half * 2) / 0.23)
      for (let j = 0; j < n; j++)
        box(
          bridge,
          2,
          0.12,
          (2 * half) / n - 0.009,
          j % 3 === 0 ? wood : plank,
          0,
          0.18,
          -half + ((j + 0.5) * 2 * half) / n,
        )
      for (let side of [-1, 1]) {
        let x = p.bridge + side * 0.95
        for (let j = 0; j <= 4; j++)
          box(bridge, 0.104, 1.57, 0.103, wood, side * 0.95, 0.36, half * (0.5 * j - 1))
        for (let y of [0.57, 1.06]) {
          box(bridge, 0.093, 0.09, half * 2 + 0.16, plank, side * 0.95, y, 0)
          world.add({ x, y: p.y + y, z: z - half }, { x, y: p.y + y, z: z + half }, 0.081)
        }
      }
    }
    if (h.num < world.holes.length) {
      const sn = post(step(h.basket, start, 2, 2.5), 1.08, 0.092)
      sn.rotation.y = -start
      label(sn, 'NEXT TEE   ' + (h.num + 1), 0.84, 0.24, 0, 0.94, 0.06, '#103729', '#e2f5c4', 95)
    }
    // All fixed beams in a station share a single instanced draw.
    const batch = new T.InstancedMesh(unit, mat(0xffffff), fixed.length)
    for (const [i, o] of fixed.entries()) {
      o.updateWorldMatrix(true, false)
      batch.setMatrixAt(i, o.matrixWorld)
      batch.setColorAt(i, o.material.color)
      o.removeFromParent()
    }
    fixed = []
    batch.castShadow = batch.receiveShadow = true
    root.add(batch)
    return g
  }
  const bag = makeBag()
  root.add(bag)
  function select(h) {
    for (let i = baskets.length; i < world.holes.length; i++) basket(world.holes[i])
    for (let j = Math.max(0, h.num - 3); j < Math.min(world.holes.length, h.num + 2); j++)
      if (!stations[j]) stations[j] = station(world.holes[j])
    active = h
    let { g } = baskets[h.num - 1]
    links.position.copy(g.position)
    impact = -10
    chains()
    let bp = step(h.tee, h.angle, -0.4, -1.55)
    bag.position.set(bp.x, world.height(bp.x, bp.z) + 0.015, bp.z)
    bag.rotation.y = 0.7 - h.angle
  }
  function update(t, cam, wind) {
    for (let j = 0; j < baskets.length; j++) {
      let obj = baskets[j],
        d = dist(cam, obj.g.position)
      obj.g.visible = d < 146
      obj.proxy.visible = j !== active.num - 1 || d > 25
      if (obj.g.visible) obj.flag.rotation.y = Math.atan2(-wind.z, wind.x) + obj.g.rotation.y * -1
    }
    links.visible = dist(cam, active.basket) <= 25
    if (t - impact < 2.6) chains(t)
    const p = flagGeo.attributes.position
    for (let i = 0; i < p.count; i++)
      p.setZ(i, p.getX(i) * (0.15 * Math.sin(t * 6 - p.getX(i) * 19) + 0.06 * Math.sin(t * 13 + i)))
    p.needsUpdate = true
  }
  return {
    select,
    update,
    hit(t, e) {
      impact = t
      hitAngle = Math.atan2(e.x - active.basket.x, e.z - active.basket.z)
    },
  }
}
