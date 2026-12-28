import * as T from 'three'
import { V, rig } from './model.js'

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const mix = T.MathUtils.lerp
const ease = (a, b, p) => {
  const u = clamp((p - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const wave = (a, b, p) => Math.sin(Math.PI * clamp((p - a) / (b - a)))
const vq = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'))
const { cos, sin, PI } = Math
const release = {
  Forehand: [0.52, 1.105, -0.595],
  Overhand: [0.2, 1.97, -0.38],
  Roller: [0.47, 1.25, -0.609],
  Hyzer: [0.32, 1.16, -0.685],
  Anhyzer: [0.213, 1.39, -0.705],
  Approach: [0.203, 1.203, -0.712],
  Putt: [0.11, 1.12, -0.68],
  Straddle: [0.04, 1.035, -0.624],
  'Jump putt': [0.106, 1.27, -0.725],
  Backhand: [0.24, 1.26, -0.74],
}
const bank = { Hyzer: -0.34, Anhyzer: 0.33, Overhand: -1.32, Roller: 1.24 }
export function releasePoint(technique = 'Backhand', left = false) {
  const [x, y, z] = release[technique] || release.Backhand
  return V(left ? -x : x, y, z)
}

// Analytic two-link IK. Compute joint rotation from the bend plane, then
// constrain segment reach. Both soles and the throwing wrist use this solver.
function limb(a, b, start, goal, pole, lenA, lenB, reach) {
  const line = goal.clone().sub(start)
  let dist = Math.max(0.065, line.length())
  line.normalize()
  if (!reach && dist > lenA + lenB - 0.001) {
    dist = lenA + lenB - 0.001
    goal.copy(start).addScaledVector(line, dist)
  }
  const along = (lenA ** 2 - lenB ** 2 + dist ** 2) / (2 * dist)
  const radius = Math.sqrt(Math.max(0.000005, lenA ** 2 - along ** 2))
  const perp = pole.addScaledVector(line, -pole.dot(line)).normalize()
  const joint = start.clone().addScaledVector(line, along).addScaledVector(perp, radius)
  const link = (bone, p, q, l) => {
    bone.position.copy(p)
    const up = p.clone().sub(q)
    bone.scale.y = up.length() / l
    bone.quaternion.setFromUnitVectors(V(0, 1, 0), up.normalize())
  }
  link(a, start, joint, lenA)
  link(b, joint, goal, lenB)
}

function step(foot, from, to, t0, t1, p, lift) {
  if (p < t0) return
  foot.lerpVectors(from, to, ease(t0, t1, p))
  foot.y += lift * wave(t0, t1, p)
}
function footwork(s, p, run, putt, straddle, jump, walkCycle, walkWeight, pace, offset) {
  const spread = straddle ? 0.37 : putt ? 0.179 : 0.187
  const z = straddle ? 0 : putt ? 0.12 : 0.131
  const start = V(s * spread, 0, offset - s * z)
  const foot = start.clone()
  const end = V(s * (straddle ? 0.37 : 0.178), 0, -s * (straddle ? 0 : putt ? 0.118 : 0.232) + 0.061)
  if (run) {
    const cross = V(s * 0.063, 0, s > 0 ? 0.368 : 0.28)
    if (s > 0) {
      step(foot, start, cross, 0.015, 0.275, p, 0.115)
      step(foot, cross, end, 0.504, 0.849, p, 0.159)
    } else {
      step(foot, start, cross, 0.253, 0.56, p, 0.143)
      step(foot, cross, end, 0.87, 1.016, p, 0.04)
    }
  } else step(foot, start, end, 0.166, 0.747, p, 0.02)
  const pivot = V(-0.332, 0, -0.121)
  if (s < 0 && !putt) {
    step(foot, end, pivot, 0.964, 1.334, p, 0.252)
    step(foot, pivot, start, 1.334, 1.776, p, 0.13)
  } else step(foot, end, start, s < 0 ? 1.314 : 1.526, s < 0 ? 1.701 : 1.954, p, 0.122)
  if (jump) foot.y += 0.138 * wave(0.888, 1.199, p)
  const cycle = (walkCycle / (2 * PI) + (s < 0 ? 0.5 : 0) + 10) % 1
  const swing = cycle < 0.5 ? cycle * 2 : 0
  const travel = cycle < 0.5 ? 0.375 - 0.75 * ease(0, 1, swing) : 1.5 * cycle - 1.125
  return foot.lerp(V(s * 0.114, sin(PI * swing) * (0.132 + 0.061 * pace), travel), walkWeight)
}

// Swing guide poses in the pelvis frame. The wrist follows the same path as
// the disc through the pocket, then unwraps during the follow-through.
const paths = {
  Backhand: [
    [0.313, 0.227, 0.408],
    [0.376, 0.352, -0.164],
    [0.363, 0.312, -0.428],
    [-0.416, 0.406, -0.412],
  ],
  Forehand: [
    [0.61, 0.237, 0.282],
    [0.652, 0.176, 0.07],
    [0.665, 0.163, -0.237],
    [-0.193, 0.27, -0.464],
  ],
  Overhand: [
    [0.21, 0.748, 0.327],
    [0.222, 0.957, 0.236],
    [0.214, 1.05, 0.027],
    [0.151, 0.139, -0.557],
  ],
  Roller: [
    [0.532, 0.413, 0.268],
    [0.55, 0.456, -0.034],
    [0.568, 0.396, -0.291],
    [-0.174, 0.064, -0.43],
  ],
  Putt: [
    [0.033, 0.011, -0.212],
    [0.065, 0.068, -0.341],
    [0.114, 0.121, -0.482],
    [0.127, 0.472, -0.521],
  ],
  Straddle: [
    [0.01, -0.166, -0.132],
    [0.03, 0.009, -0.311],
    [0.06, 0.083, -0.465],
    [0.066, 0.469, -0.551],
  ],
  'Jump putt': [
    [0.021, -0.075, -0.138],
    [0.044, 0.106, -0.362],
    [0.09, 0.229, -0.509],
    [0.127, 0.593, -0.54],
  ],
  Approach: [
    [0.261, 0.12, 0.206],
    [0.348, 0.252, -0.198],
    [0.292, 0.26, -0.44],
    [-0.237, 0.342, -0.505],
  ],
  Hyzer: [
    [0.345, 0.213, 0.381],
    [0.412, 0.226, -0.143],
    [0.407, 0.221, -0.393],
    [-0.34, 0.463, -0.443],
  ],
  Anhyzer: [
    [0.329, 0.385, 0.326],
    [0.417, 0.428, -0.113],
    [0.348, 0.431, -0.412],
    [-0.423, 0.128, -0.407],
  ],
}

export function createAthlete(look = 0) {
  const { mesh, bones, hips, chest, head, limbs, slim, stature } = rig(look)
  const root = new T.Group(),
    hand = new T.Object3D(),
    soles = [V(), V()]
  const pelvis = bones[hips],
    torso = bones[chest],
    face = bones[head]
  root.add(mesh, hand)
  root.name = 'Club player'
  let movement = 0,
    standOff,
    mirrored = false
  function update({
    time = 0,
    dt = 1 / 60,
    walk = 0,
    speed = 0,
    phase = -1,
    power = 0.75,
    technique = 'Backhand',
    left = false,
    tilt = 0,
    pitch = 0,
    height,
  } = {}) {
    if (mirrored !== left) {
      mirrored = left
      const uv = mesh.geometry.attributes.uv
      for (let i = 0; i < uv.count; i++)
        if (Math.abs(uv.getX(i) - 0.007) > 0.00001) uv.setX(i, 0.5 - uv.getX(i))
      uv.needsUpdate = true
    }
    const sign = left ? -1 : 1,
      p = clamp(phase, 0, 2),
      pace = clamp(speed / 5)
    const putt = ['Putt', 'Straddle', 'Jump putt'].includes(technique)
    const run = !putt && technique !== 'Approach',
      fore = technique === 'Forehand',
      over = technique === 'Overhand'
    const straddle = technique === 'Straddle',
      jump = technique === 'Jump putt'
    const roll = technique === 'Roller'
    const stand = run ? 0.845 : 0.165
    standOff = standOff == null ? stand : mix(standOff, stand, 1 - Math.exp(-dt * 8))
    movement = phase >= 0 ? 0 : mix(movement, clamp(speed * 2), 1 - Math.exp(-dt * 12))
    const gait = walk * 4.18
    const stretch = ease(0.02, 0.702, p),
      drive = ease(0.746, 1.013, p),
      recover = ease(1.212, 2, p)
    const load = stretch * (1 - drive),
      finish = ease(0.976, 1.194, p) * (1 - recover)
    const atRelease = ease(0.91, 0.998, p) * (1 - ease(1.01, 1.127, p))
    const stride = ease(0, 0.937, p) * (1 - ease(1.382, 1.925, p))
    const sway = 0.008 * sin(time * 2.17) * (1 - stride)
    const arc = run ? 0.37 : putt ? 0.064 : 0.2
    const coil = putt ? -0.132 : fore ? 0.89 : over ? 0.77 : run ? -1.696 : -0.89
    const yaw = mix(
      arc * (1 - stride) + coil * load + 0.281 * drive * (1 - recover) + (putt ? 0.102 : 1.02) * finish,
      0.233 * sin(gait),
      movement,
    )
    const lean = mix(
      -0.125 - 0.104 * load - (putt ? 0.073 : 0.14) * finish + 0.157 * over * load,
      -0.124 - 0.144 * pace,
      movement,
    )
    const rollBody =
      load * (straddle ? 0 : fore ? -0.155 : 0.067) +
      finish * 0.098 +
      drive * (1 - recover) * (technique === 'Hyzer' ? -0.127 : technique === 'Anhyzer' ? 0.133 : 0)
    const feet = limbs.map(({ s }) =>
      footwork(s, p, run, putt, straddle, jump, gait, movement, pace, standOff),
    )
    const ground = (v) => {
      if (!height) return 0
      const w = V(v.x * sign * stature, 0, v.z * stature)
        .applyQuaternion(root.quaternion)
        .add(root.position)
      return clamp((height(w.x, w.z) - root.position.y) / stature, -0.325, 0.325)
    }
    const offsetY = feet.map(ground)
    const lift = jump ? 0.139 * wave(0.886, 1.199, p) : 0
    const baseHeight =
      0.923 - (straddle ? 0.052 : 0) + sway - 0.105 * load * (0.5 + power * 0.5) - 0.033 * finish + lift
    const base = V(
      mix(-0.089 * load + 0.088 * drive * (1 - recover) + 0.022 * finish, -0.036 * sin(gait), movement),
      mix(baseHeight, 0.916 - 0.044 * cos(2 * gait), movement) +
        mix((offsetY[0] + offsetY[1]) * 0.5, 0, atRelease),
      mix(standOff * (1 - stride) - 0.054 * drive * (1 - recover), 0, movement),
    )
    mesh.scale.set(sign * stature, stature, stature)
    pelvis.position.copy(base)
    pelvis.quaternion.copy(vq(0.36 * lean, 0.58 * yaw + 0.09 * drive * (1 - recover), rollBody * 0.42))
    torso.position
      .copy(base)
      .add(V(0, 0.292, 0).applyQuaternion(vq(lean * 0.7, yaw * 0.67, rollBody * 0.62)))
    torso.quaternion.copy(vq(lean, yaw, rollBody))
    face.position.copy(torso.position).add(V(0, 0.315, -0.014).applyQuaternion(torso.quaternion))
    face.quaternion.copy(
      vq(
        0.052 +
          0.18 * load +
          0.13 * putt * stride -
          0.226 * over * drive * (1 - recover) +
          0.03 * sin(time * 1.114),
        yaw * 0.37,
        -0.032 * load,
      ),
    )
    const path = paths[technique] || paths.Backhand
    const disc = V(putt ? 0.129 : 0.452, putt ? 0.122 : 0.068, putt ? -0.303 : -0.111)
    const rest = disc.clone()
    disc
      .lerp(V(...path[0]), ease(0.014, 0.697, p))
      .lerp(V(...path[1]), ease(0.682, 0.894, p))
      .lerp(V(...path[2]), ease(0.87, 0.967, p))
      .add(base)
    const point = releasePoint(technique).multiplyScalar(1 / stature)
    disc.lerp(point, ease(0.942, 1, p))
    disc.lerp(V(...path[3]).add(base), ease(1, 1.222, p))
    disc.lerp(rest.add(base), ease(1.237, 2, p))
    disc.lerp(V(0.329, 0.035 + 0.061 * sin(gait) ** 2, -0.104 + 0.279 * sin(gait)).add(base), movement)
    const aim = ease(0.451, 0.997, p) * (1 - ease(1.01, 1.374, p))
    const inclination = mix(-0.146 + 0.068 * sin(time * 2.08), pitch, aim)
    const heldBank = mix(
      0.675 + movement * 0.31,
      clamp((bank[technique] || 0) + tilt * sign, -1.52, 1.52),
      aim,
    )
    const wristYaw =
      (-(putt ? 0 : 1.295) * (1 - stretch + recover) +
        load * (fore ? -1.36 : over ? 0.64 : -1.29) +
        finish * 1.31) *
      (1 - atRelease)
    const snap = fore || over ? -1.31 * aim : 0
    const orientation = vq(inclination, wristYaw, -heldBank)
    const wristRotation = orientation.clone().multiply(vq(0, snap))
    const grip = V(0.113, -0.016, 0.118).applyQuaternion(wristRotation)
    for (let i = 0; i < 2; i++) {
      const { s, thigh, shin, foot, arm, fore: elbow, palm } = limbs[i]
      const rootJoint = base.clone().add(V(0.092 * s, -0.02, 0).applyQuaternion(pelvis.quaternion))
      const ankle = feet[i].clone()
      ankle.y += offsetY[i] + 0.078
      const bearing = -s * (0.16 + 0.37 * stride * (run ? 1 : 0)) * (1 - movement) + yaw * 0.35
      const toe = V(-sin(bearing) * 0.145, 0, -cos(bearing) * 0.145)
      const slope = ground(feet[i].clone().add(toe)) - offsetY[i]
      soles[i].copy(feet[i]).addScaledVector(toe, 0.38)
      soles[i].x *= sign
      soles[i].y += offsetY[i] + slope * 0.38
      soles[i].multiplyScalar(stature)
      limb(
        bones[thigh],
        bones[shin],
        rootJoint,
        ankle,
        V(-sin(bearing), 0.14, -cos(bearing)),
        0.428,
        0.43,
        true,
      )
      bones[foot].position.copy(ankle)
      bones[foot].quaternion.copy(vq(clamp(slope * 6, -0.36, 0.36) - feet[i].y * 1.37, bearing, 0))
      const shoulder = torso.position
        .clone()
        .add(V(s * 0.205 * slim, 0.213, 0).applyQuaternion(torso.quaternion))
      let wrist
      if (s > 0) {
        wrist = disc.clone().add(grip)
        // The clavicle follows the wrist on very steep or banked releases.
        const reach = wrist.distanceTo(shoulder)
        if (reach > 0.548) shoulder.lerp(wrist, Math.min(0.074, 0.8 * (reach - 0.548)) / reach)
        const bend = V(0.776, -1 + 0.84 * load * run, 0.624)
        if (over) bend.lerp(V(0.97, -0.346, 0.61), aim)
        limb(bones[arm], bones[elbow], shoulder, wrist, bend, 0.307, 0.273, atRelease > 0.05)
        bones[palm].quaternion.copy(wristRotation).multiply(vq(PI * 0.5))
        hand.position.copy(wrist).sub(grip).multiplyScalar(stature)
        hand.position.x *= sign
        hand.quaternion.copy(vq(inclination, wristYaw * sign, -heldBank * sign))
      } else {
        wrist = V(-0.263 - 0.19 * load, -0.012 + 0.19 * load, -0.087 + 0.329 * load)
          .lerp(V(-0.499, 0.253, 0.026), finish)
          .lerp(V(-0.277, 0.039 + 0.104 * sin(gait) ** 2, -0.037 - 0.366 * sin(gait)), movement)
          .applyQuaternion(vq(0, yaw))
          .add(base)
        limb(bones[arm], bones[elbow], shoulder, wrist, V(-0.338, -0.356, 1), 0.307, 0.273, false)
        bones[palm].quaternion
          .copy(bones[elbow].quaternion)
          .slerp(vq(0.312 - 0.424 * sin(gait) * movement), 0.69)
      }
      bones[palm].position.copy(wrist)
    }
  }
  update()
  return {
    root,
    hand,
    soles,
    update,
    dispose() {
      mesh.skeleton.dispose()
      mesh.geometry.dispose()
      mesh.material.map?.dispose()
      mesh.material.dispose()
    },
  }
}
