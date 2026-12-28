import * as T from 'three'
import { createFinish } from './finish.js'
import { createCourse, dist, bearing, step, assess, clamp, biomes, difficulties } from './course.js'
import { reserve } from './landmarks.js'
import { makeRenderer, loadArt, makeView, cameraModes, flightModes, sample } from './render.js'
import { releasePoint } from './athlete.js'
import { discs, techniques, suggest, simulate, solvePutt } from './physics.js'
import { validateHole } from './routes.js'
import { times, weathers } from './land.js'
import {
  storage,
  read,
  save,
  persistent,
  pool,
  courseKey,
  logShot,
  logRound,
  emptyRecords,
} from './records.js'
import { Soundscape } from './audio.js'
import { $, icon, discArt, displayScore, scoreName, drawMap } from './hud.js'
const PI = Math.PI,
  rad = PI / 180,
  vec = (p) => new T.Vector3(p.x, p.y, p.z)
const up = new T.Vector3(0, 1, 0)
const modes = [
  'Quick round',
  'Seeded challenge',
  'Practice',
  'Explore',
  'Local multiplayer',
  'Distance',
  'Putting',
  'Endless',
]
const initial = {
  biome: 0,
  seed: 'FOX RUN',
  mode: 'Quick round',
  count: 9,
  difficulty: 2,
  weather: 'Partly cloudy',
  season: 'Summer',
  time: 'Afternoon',
  cycle: false,
  quality: 1,
  adaptive: true,
  look: 0,
  left: false,
  control: 'Arcade',
  assist: 'Full',
  imperial: true,
  auto: true,
  winter: true,
  ambient: 0.44,
  fx: 0.74,
  music: 0.5,
  mute: false,
  players: 2,
  highlights: true,
  bindings: {},
}
let cfg = { ...initial }
const keys = new Set(),
  audio = new Soundscape(),
  canvas = $('view'),
  dialog = $('panel')
const renderer = makeRenderer(canvas),
  processing = createFinish(canvas),
  assetTask = loadArt()
let world,
  view,
  g,
  art,
  players,
  stats,
  roundTime,
  recordKey,
  history = [],
  roundBest = false,
  idx = 0,
  player = 0,
  notice,
  press,
  clean = false,
  pendingKey,
  loading = false,
  highlight
const units = (m) =>
  cfg.imperial
    ? (m * 3.28084).toFixed(Math.abs(m) < 3 ? 1 : 0) + ' ft'
    : m.toFixed(Math.abs(m) < 10 ? 1 : 0) + ' m'
const elevation = (m) => (m >= 0 ? '+' : '') + units(m)
const clock = (t) => Math.floor(t / 60) + 'm ' + Math.floor(t % 60) + 's'
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const current = () => players[player][idx]
const scoreOf = (p) => players[p].reduce((a, c) => a + (c.done ? c.throws + c.penalties - c.par : 0), 0)
const isPutt = () => /utt|Straddle/.test(g.technique)
const defaults = (d) => (d < 16 ? 24 : d < 38 ? 18 : d < 91 ? 12 : d < 114 ? 6 : 0)
const blank = (h) => ({ par: h.par, throws: 0, penalties: 0, metres: 0, done: false })
function toast(message, ms = 2700) {
  clearTimeout(notice)
  $('toast').hidden = false
  $('toast').textContent = message
  notice = setTimeout(() => ($('toast').hidden = true), ms)
}
function volume() {
  audio.volume(cfg.mute ? 0 : cfg.ambient, cfg.mute ? 0 : cfg.fx)
  $('music').volume = cfg.mute ? 0 : cfg.music
  $('sound').innerHTML = icon(cfg.mute ? 'muted' : 'sound')
  $('sound').title = cfg.mute ? 'Unmute audio' : 'Mute audio'
}
function newState() {
  return {
    t: 0,
    walk: 0,
    speed: 0,
    look: cfg.look,
    left: cfg.left,
    assist: cfg.assist,
    state: 'aim',
    practice: false,
    view: 'Player',
    flyView: 'Disc follow',
    cameraPitch: 0,
    tilt: 0,
    spin: 1,
    nose: 0,
    phase: -1,
    shot: null,
    flyTime: 0,
    arrowTime: 0,
    previewTime: -1,
    dirty: true,
    replay: false,
  }
}
async function start(options, showcase = -1) {
  loading = true
  window.ready = false
  cfg = options
  if (showcase === -1 && !suspended) save('config', cfg)
  $('loading').hidden = false
  $('status').textContent = 'Preparing ' + biomes[cfg.biome] + '…'
  $('hud').hidden = true
  close()
  press = null
  view?.dispose()
  world = createCourse(cfg)
  reserve(world)
  view = makeView(renderer, world, cfg, art)
  idx = 0
  player = 0
  roundTime = 0
  roundBest = false
  history = []
  g = newState()
  players = Array.from({ length: cfg.mode === 'Local multiplayer' ? cfg.players : 1 }, () =>
    world.holes.map(blank),
  )
  recordKey = pool(cfg)
  stats = (await read(recordKey)) || emptyRecords()
  highlight = await read('highlight-' + recordKey)
  volume()
  if (cfg.mode === 'Practice' && showcase < 0) idx = clamp((cfg.practiceHole || 1) - 1, 0, cfg.count - 1)
  loadHole()
  if (showcase >= 0) {
    const { example, showcases } = await import('./showcase.js')
    const s = example(world, g.hole, showcase)
    Object.assign(g, s, {
      pos: vec(s.pos),
      demo: showcase,
      lie: vec(s.pos),
      left: false,
      look: 0,
      t: s.time || 0,
      tilt: s.tilt || 0,
      color: s.disc.color,
      shot: s.result,
      state: 'windup',
      phase: 0,
      replay: true,
      rate: 1,
      elapsed: 0,
      eventIndex: 0,
    })
    g.demoName = showcases[showcase]
    sync()
  }
  $('hud').hidden = false
  $('loading').hidden = true
  loading = false
  window.ready = true
}
function loadHole() {
  const h = world.holes[idx]
  g.hole = h
  view.park.select(h)
  g.route = validateHole(world, h)
  // Keep an unsolved generated hole playable with a drop-zone option.
  if (!g.route.valid && cfg.mode !== 'Explore')
    toast('No clear route found · A drop zone is available in Pause')
  g.look = players.length > 1 ? (cfg.look + player) % 3 : cfg.look
  g.view = 'Player'
  g.cameraPitch = 0
  g.next = false
  g.speed = 0
  g.arrowTime = 0
  setup(h.tee)
  if (cfg.mode === 'Explore') toast('Explore freely · Space returns to the tee')
  else if (h.mando) toast('Mandatory route · Pass between the red posts')
  else if (h.ob !== null) toast('Red stakes mark out of bounds')
}
function setup(at) {
  g.lie = vec(at)
  g.lie.y = world.height(at.x, at.z)
  const b = g.hole.basket,
    d = dist(at, b)
  let pos = vec(g.lie)
  if (d < 1.35) {
    let back = step(b, bearing(b, at), 1.35)
    pos.set(back.x, world.height(back.x, back.z), back.z)
  }
  Object.assign(g, {
    pos,
    shot: null,
    tilt: 0,
    spin: 1,
    nose: 0,
    state: 'aim',
    phase: -1,
    speed: 0,
    replay: false,
    rate: 1,
    flyTime: 0,
    cameraPitch: 0,
    preview: null,
    walkingTo: false,
    off: false,
    elapsed: 0,
  })
  if (['Free camera', 'Basket', 'Overhead'].includes(g.view)) g.view = 'Player'
  let leg =
    dist(at, g.hole.tee) < 0.2 &&
    current().throws === 0 &&
    g.route.valid &&
    cfg.assist !== 'Off' &&
    cfg.mode !== 'Distance'
      ? g.route.shots[0]
      : null
  let type = d < 16 ? 'Putt' : d < 38 ? 'Approach' : 'Backhand'
  selectDisc(leg?.disc || discs[defaults(d)], leg?.technique || type, true, leg)
  view.snap()
}
function selectDisc(disc, technique = g.technique, reset = false, leg) {
  g.disc = disc
  g.color = cfg.colors?.[disc.name] || disc.color
  g.technique = technique
  const b = g.hole.basket,
    d = dist(g.pos, b)
  if (reset) g.yaw = bearing(g.pos, b)
  g.tilt = 0
  const hint = suggest(d, b.y - g.pos.y, technique, disc)
  g.pitch = leg?.pitch ?? hint.pitch
  g.power = leg?.power ?? hint.power
  if (reset && leg) g.yaw = leg.yaw
  if (cfg.mode === 'Distance') g.power = 1
  if (cfg.assist === 'Full' && cfg.control === 'Arcade' && isPutt() && d <= 18) {
    for (let j = 0; j < 3; j++) {
      const a = solvePutt(options())
      g.power = a.power
      g.pitch = a.pitch
      g.yaw = a.yaw
    }
  }
  g.recommended = g.power
  g.dirty = true
  sync()
}
function options() {
  const { technique, disc, pos, yaw, power, pitch, tilt, spin, nose, left, t, hole } = g
  const start = releasePoint(technique, left).applyAxisAngle(up, -yaw).add(pos)
  return {
    world,
    hole,
    start,
    yaw,
    power,
    pitch,
    tilt,
    spin,
    nose,
    left,
    disc,
    technique,
    time: t,
    wet: /rain|storm/i.test(cfg.weather),
    winter: cfg.winter,
  }
}
function trial() {
  let o = options()
  return assess(g.hole, g.pos, simulate(o))
}
function sync() {
  const h = g.hole,
    c = current(),
    n = players.length > 1 ? 'P' + (player + 1) + ' · ' : ''
  $('place').innerHTML = n + biomes[cfg.biome] + icon('down')
  $('hole').textContent = String(h.num).padStart(2, '0')
  $('par').textContent = h.par
  $('throws').textContent = c.throws + (c.penalties ? ' +' + c.penalties : '')
  $('score').textContent = cfg.mode === 'Explore' ? '—' : displayScore(scoreOf(player))
  $('discType').textContent =
    g.disc.type + (['Fairway', 'Distance'].includes(g.disc.type) ? ' driver' : '')
  $('discName').textContent = g.disc.name
  $('discArt').innerHTML = discArt(g.color)
  $('ratings').innerHTML = ['speed', 'glide', 'turn', 'fade']
    .map((k) => '<b title="' + k + '">' + g.disc[k] + '</b>')
    .join('')
  $('style').textContent = g.technique
  $('result').hidden = g.state !== 'result'
  $('actions').hidden = g.state !== 'aim' || g.off
  $('loadout').hidden = g.state !== 'aim'
  $('reticle').hidden = g.state !== 'aim' || cfg.assist === 'Off' || g.off
  $('mapbutton').hidden = cfg.assist === 'Off'
  $('wind').hidden = cfg.assist === 'Off'
  $('meter').classList.toggle('on', !!press || cfg.control !== 'Arcade')
  $('mode').textContent =
    g.demoName ||
    (g.off
      ? g.next
        ? 'Walk to next tee · Space to skip'
        : g.walkingTo
          ? 'Walk to disc · Space to skip'
          : 'Exploring · Space to return to lie'
      : g.replay
        ? 'Replay · ' + g.rate + '×'
        : g.state === 'flight'
          ? g.flyView
          : g.view === 'Player'
            ? ''
            : g.view)
}
function hud(point) {
  const b = g.next ? world.holes[idx + 1].tee : g.off ? g.lie : g.hole.basket,
    p = point || g.pos
  let aim = view.project({ ...b, y: b.y + (g.next ? 1.9 : 1.76) }),
    pin = $('pin')
  pin.hidden =
    cfg.assist === 'Off' ||
    aim.behind ||
    g.state !== 'aim' ||
    (dist(p, b) < 5 && !g.next) ||
    g.view === 'Basket'
  pin.style.left = clamp(aim.x, 83, innerWidth - 83) + 'px'
  pin.style.top = clamp(aim.y - 8, 135, innerHeight - 145) + 'px'
  $('distance').textContent = (g.next ? 'Tee · ' : g.off ? 'Lie · ' : '') + units(dist(p, b))
  $('rise').textContent = elevation(b.y - p.y)
  const w = world.wind(p.x, p.y + 1, p.z, g.t),
    speed = Math.hypot(w.x, w.z)
  $('arrow').style.transform = 'rotate(' + (Math.atan2(w.x, -w.z) - g.yaw) + 'rad)'
  $('windSpeed').textContent =
    (speed * (cfg.imperial ? 2.237 : 3.6)).toFixed(1) + (cfg.imperial ? ' mph' : ' km/h')
  const ret = view.project(step3d(g.pos, g.yaw, 14, 1.25 + Math.tan(g.pitch) * 14))
  $('reticle').style.left = ret.x + 'px'
  $('reticle').style.top = ret.y + 'px'
  if (g.state === 'aim') {
    $('tilt').textContent = Math.round(g.tilt / rad) + '°'
    $('fill').style.width = g.power * 100 + '%'
    $('percent').textContent = Math.round(g.power * 100) + '%'
    $('suggested').style.left = g.recommended * 100 + '%'
    $('suggested').hidden = cfg.assist === 'Off'
    const hit = g.preview?.events.find((e) =>
      ['trunk', 'branch', 'log', 'rock', 'wood', 'water'].includes(e.type),
    )
    $('predicted').textContent = g.preview
      ? (hit ? hit.type + ' · ' : '') + '≈ ' + units(g.preview.distance)
      : ''
  }
  if (g.t - g.arrowTime > 0.16 || g.arrowTime === 0) {
    g.arrowTime = g.t
    drawMap($('radar'), world, g.hole, p, g.yaw, g.preview?.frames || g.shot?.frames)
  }
  const river = g.hole.river
  audio.update({
    time: g.t,
    wind: w,
    biome: cfg.biome,
    weather: cfg.weather,
    surface: world.surface(p.x, p.z),
    speed: g.speed,
    flight: g.state === 'flight' ? dist(sample(g.shot, g.flyTime + 0.03), p) / 0.03 : 0,
    water: river ? Math.max(0, world.pondRange(river, p.x, p.z) - 1) * 6 : 100,
  })
}
function step3d(p, a, d, y) {
  return { ...step(p, a, d), y: p.y + y }
}
function throwDisc() {
  if (g.state !== 'aim' || g.off || dialog.open || loading) return
  if (
    cfg.control === 'Arcade' &&
    cfg.assist === 'Full' &&
    isPutt() &&
    Math.abs(g.power - g.recommended) < 0.06
  )
    g.power = g.recommended
  const shot = trial()
  Object.assign(g, {
    shot,
    state: 'windup',
    phase: 0,
    elapsed: 0,
    eventIndex: 0,
    replay: false,
    rate: 1,
    speed: 0,
    preview: null,
  })
  const { pos, yaw, pitch, technique, disc, power, left, look, tilt, nose, spin, color } = g
  const clip = {
    pos: pos.clone(),
    yaw,
    pitch,
    technique,
    disc,
    power,
    left,
    look,
    tilt,
    nose,
    spin,
    color,
    shot,
    idx,
  }
  history.unshift(clip)
  history.length = Math.min(history.length, 8)
  sync()
}
function finish() {
  g.state = 'result'
  g.phase = -1
  const shot = g.shot,
    c = current(),
    d = dist(g.pos, g.hole.basket)
  if (!g.replay && cfg.mode !== 'Explore') {
    let scored = cfg.mode !== 'Practice' && cfg.mode !== 'Distance'
    logShot(scored && player === 0 ? stats : emptyRecords(), shot, c, isPutt(), d, world)
    if (shot.caught && scored && player === 0 && idx === cfg.count - 1 && cfg.mode !== 'Endless') {
      roundBest = logRound(stats, cfg, scoreOf(player))
    }
    if (scored && player === 0) save(recordKey, stats)
    if (scored && player === 0 && cfg.highlights && shot.caught && (c.throws === 1 || d >= 10)) {
      highlight = { cfg, clip: history[0] }
      save('highlight-' + recordKey, highlight)
    }
  }
  sync()
  let message = shot.penalty
    ? { water: 'Water', ob: 'Out of bounds', mando: 'Missed gate' }[shot.penalty] + ' · +1'
    : shot.caught
      ? scoreName(c.throws + c.penalties, c.par)
      : shot.events.some((e) => e.type === 'trunk')
        ? 'Tree hit'
        : shot.events.some((e) => e.type === 'chains')
          ? 'Chain out'
          : 'On the ground'
  let distance = units(shot.distance) + ' thrown'
  if (!shot.caught) distance += ' · ' + units(dist(shot.lie, g.hole.basket)) + ' left'
  if (g.demo !== undefined || g.saved) {
    message = shot.caught ? 'In the basket' : message
  }
  if (cfg.mode === 'Distance') {
    if (!g.replay) {
      stats.bestDrive = Math.max(stats.bestDrive || 0, shot.distance)
      save(recordKey, stats)
    }
    message = 'Best drive · ' + units(stats.bestDrive || shot.distance)
  }
  if (cfg.mode === 'Putting' && shot.caught) message = c.throws === 1 ? 'First try!' : 'Putt made'
  const canWalk =
    !g.saved &&
    g.demo === undefined &&
    !['Practice', 'Distance'].includes(cfg.mode) &&
    (!shot.caught || (player === players.length - 1 && (idx < cfg.count - 1 || cfg.mode === 'Endless')))
  const label =
    g.demo !== undefined
      ? 'More shots'
      : g.saved
        ? 'Return'
        : cfg.mode === 'Practice' || cfg.mode === 'Distance'
          ? 'Throw again'
          : shot.caught
            ? player < players.length - 1
              ? 'Next player'
              : idx === cfg.count - 1 && cfg.mode !== 'Endless'
                ? 'Finish round'
                : 'Next hole'
            : 'Next lie'
  $('result').innerHTML =
    '<small>' +
    distance +
    '</small><strong>' +
    message +
    '</strong><div>' +
    btn('replay', icon('replay') + ' Replay') +
    (canWalk ? btn('nextWalk', 'Walk') : '') +
    btn('advance', label + icon('next'), true) +
    '</div>'
  g.wait = 0
  g.resultHTML = $('result').innerHTML
}
function replay(rate = 0.5) {
  if (!g.shot) return
  Object.assign(g, {
    elapsed: 0,
    flyTime: 0,
    eventIndex: 0,
    phase: 0,
    state: 'windup',
    speed: 0,
    replay: true,
    rate,
  })
  view.snap()
  sync()
}
function advance(walk = false) {
  if (g.state === 'flight' || g.state === 'windup') {
    g.flyTime = g.shot.duration
    g.eventIndex = g.shot.events.length
    finish()
    return
  }
  if (g.state === 'aim') {
    if (g.next) {
      idx++
      loadHole()
    } else if (g.off) {
      g.pos.copy(g.lie)
      g.off = false
      setup(g.lie)
    } else if (history.length && history[0].idx === idx) toast('Press P to replay your last throw')
    return
  }
  if (g.demo !== undefined) return panel('demo')
  if (g.saved) return restoreRound()
  if (cfg.mode === 'Practice' || cfg.mode === 'Distance') {
    players[player][idx] = blank(g.hole)
    setup(g.hole.tee)
    return
  }
  if (!g.shot.caught) {
    let next = { ...g.shot.lie }
    if (world.surface(next.x, next.z) === 'water') next = g.lie
    if (walk) {
      let from = vec(g.pos)
      setup(next)
      g.pos.copy(from)
      g.off = true
      g.walkingTo = true
      g.yaw = bearing(from, next)
      sync()
    } else setup(next)
    return
  }
  if (player < players.length - 1) {
    player++
    loadHole()
    return
  }
  if (idx === cfg.count - 1 && cfg.mode !== 'Endless') {
    panel('finish')
    return
  }
  if (idx >= world.holes.length - 2 && cfg.mode === 'Endless') {
    world.extend(world.holes.length + 9)
    view.land.waterBodies()
    for (let a of players) while (a.length < world.holes.length) a.push(blank(world.holes[a.length]))
  }
  player = 0
  if (walk) {
    g.pos = vec(g.hole.basket)
    g.lie = vec(world.holes[idx + 1].tee)
    g.off = true
    g.next = true
    g.state = 'aim'
    g.shot = null
    g.yaw = bearing(g.pos, g.lie)
    g.view = 'Player'
    sync()
  } else {
    idx++
    loadHole()
  }
}
function tickShot(dt) {
  g.elapsed += dt * g.rate
  let windup = isPutt() || g.technique === 'Approach' ? 0.71 : 1.09
  if (g.elapsed < windup) {
    g.phase = g.elapsed / windup
    return
  }
  if (g.state === 'windup') {
    audio.hit({ type: 'release', speed: 30 * g.power })
    g.state = 'flight'
    sync()
  }
  const shot = g.shot
  g.flyTime = Math.min(g.elapsed - windup, shot.duration)
  g.phase = 1 + clamp(g.flyTime / 0.86)
  while (g.eventIndex < shot.events.length && shot.events[g.eventIndex].t <= g.flyTime) {
    let e = shot.events[g.eventIndex++]
    if (e.type === 'chains' || e.type === 'catch') view.park.hit(g.t, e)
    audio.hit(e, clamp((e.x - g.pos.x) / 11, -1, 1))
  }
  if (g.elapsed > windup + shot.duration + (shot.caught ? 0.89 : 0.52)) finish()
}
const bindings = {
  forward: 'KeyW',
  back: 'KeyS',
  right: 'KeyD',
  left: 'KeyA',
  jog: 'ShiftLeft',
  bankLeft: 'KeyQ',
  bankRight: 'KeyE',
  technique: 'KeyR',
  disc: 'Tab',
  map: 'KeyM',
  view: 'KeyV',
  hud: 'KeyH',
  advance: 'Space',
  replay: 'KeyP',
  walk: 'KeyF',
  throw: 'Enter',
  reset: 'KeyX',
  scorecard: 'KeyC',
  raise: 'ArrowUp',
  lower: 'ArrowDown',
  turnLeft: 'ArrowLeft',
  turnRight: 'ArrowRight',
}
const binding = (action) => cfg.bindings[action] || bindings[action]
const held = (action) => (keys.has(binding(action)) ? 1 : 0)
function setView() {
  let active = g.state === 'flight' || g.state === 'result',
    k = active ? 'flyView' : 'view',
    l = active ? flightModes : cameraModes
  g[k] = l[(l.indexOf(g[k]) + 1) % l.length]
  if (g[k] === 'Free camera') {
    g.free = view.camera.position.clone()
    g.off = true
  } else if (g.view !== 'Free camera' && dist(g.lie, g.pos) < 1.25) g.off = false
  g.cameraPitch = 0
  sync()
  toast(g[k], 1150)
}
function toggleHud() {
  clean = !clean
  $('hud').classList.toggle('clean', clean)
  $('restore').hidden = !clean
}
function charge(x, y, button = 0) {
  if (dialog.open || g.state !== 'aim') return
  press = {
    x,
    y,
    when: performance.now(),
    drag: button !== 0 || g.off,
    yaw: g.yaw,
    pitch: g.pitch,
    base: g.cameraPitch,
    button,
  }
}
function powerFor(seconds) {
  let u = clamp((seconds - 0.14) / 1.33, 0, 10000)
  if (cfg.control === 'Arcade') return clamp(u, 0.04, 1)
  return clamp(1 - Math.abs(1 - (u % 2)), 0.035, 1)
}
function release() {
  if (!press) return
  const hold = (performance.now() - press.when) / 1000,
    drag = press.drag
  press = null
  if (!drag) {
    g.power = hold < 0.21 && cfg.control === 'Arcade' ? g.recommended : powerFor(hold)
    if (cfg.control !== 'Arcade' && hold > 1.49) g.yaw += Math.sin(hold * 7) * 0.063
    throwDisc()
  } else sync()
}
function aim(dx, dy) {
  if (!press || g.state !== 'aim') return
  let scale = isPutt() ? 0.00105 : 0.0019
  if (Math.abs(dx) + Math.abs(dy) > 6) press.drag = true
  if (press.drag) {
    g.yaw = press.yaw + dx * scale
    if (g.view === 'Free camera' || g.off || press.button === 2)
      g.cameraPitch = clamp(press.base - dy * 0.003, -1.25, 1.18)
    else {
      g.pitch = clamp(press.pitch - dy * 0.0016, -0.65, 1.14)
      g.cameraPitch = clamp(press.base - dy * 0.0008, -0.5, 0.62)
    }
    g.power = g.recommended
    g.dirty = true
    sync()
  }
}
function handle(action) {
  if (action === 'hud') {
    toggleHud()
    return
  }
  if (action === 'advance') {
    advance()
    return
  }
  if (action === 'view') {
    setView()
    return
  }
  if (action === 'map' || action === 'scorecard') {
    panel(action === 'map' ? 'map' : 'scores')
    return
  }
  if (action === 'replay') {
    if (g.state === 'result') {
      replay(0.5)
      return
    }
    if (g.state === 'aim' && history[0]?.idx === idx) showClip(history[0])
    else if (!history.length) toast('Throw a disc to record a replay')
  }
  if (action === 'walk' && g.state === 'result') {
    advance(true)
    return
  }
  if (g.state !== 'aim' || g.next) return
  if (action === 'technique')
    selectDisc(g.disc, techniques[(techniques.indexOf(g.technique) + 1) % techniques.length])
  if (action === 'disc') panel('bag')
  if (action === 'reset') setup(g.lie)
  if (action === 'throw') charge(0, 0)
}
canvas.addEventListener('pointerdown', (e) => {
  if (loading || !g || g.state !== 'aim' || e.button === 1) return
  canvas.setPointerCapture(e.pointerId)
  charge(e.clientX, e.clientY, e.button)
})
canvas.addEventListener('pointermove', (e) => {
  if (press && e.buttons) aim(e.clientX - press.x, e.clientY - press.y)
})
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', () => {
  press = null
  sync()
})
canvas.addEventListener('contextmenu', (e) => e.preventDefault())
canvas.addEventListener('wheel', (e) => {
  if (g.state !== 'aim' || dialog.open) return
  g.pitch = clamp(g.pitch - Math.sign(e.deltaY) * rad, -0.65, 1.24)
  g.dirty = true
  toast('Release ' + Math.round(g.pitch / rad) + '°', 900)
})
window.addEventListener(
  'pointerdown',
  () => {
    audio.start()
    volume()
  },
  { capture: true },
)
window.addEventListener('keydown', (e) => {
  if (!g || loading) return
  if (pendingKey) {
    e.preventDefault()
    if (e.code !== 'Escape') {
      const other = Object.keys(bindings).find((k) => binding(k) === e.code)
      if (other) cfg.bindings[other] = binding(pendingKey)
      cfg.bindings[pendingKey] = e.code
      save('config', cfg)
    }
    pendingKey = null
    panel('keys')
    return
  }
  if (dialog.open) return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'Escape') {
    if (clean) toggleHud()
    else panel('pause')
    return
  }
  const action = Object.keys(bindings).find((k) => binding(k) === e.code)
  if (!action) return
  e.preventDefault()
  if (e.repeat) return
  audio.start()
  keys.add(e.code)
  handle(action)
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
  if (!dialog.open && e.code === binding('throw')) release()
})
window.addEventListener('blur', () => {
  keys.clear()
  press = null
})
window.addEventListener('resize', () => view?.resize())
document.addEventListener('visibilitychange', () => {
  if (document.hidden && g && !dialog.open) panel('pause')
})
let padPrev = []
function gamepad() {
  const pad = navigator.getGamepads?.()[0]
  if (!pad) return [0, 0, 0, 0]
  const buttons = pad.buttons.map((b) => b.pressed)
  for (let [n, action] of [
    [0, 'throw'],
    [1, 'advance'],
    [2, 'technique'],
    [3, 'view'],
    [8, 'map'],
  ]) {
    if (buttons[n] && !padPrev[n]) handle(action)
    if (!buttons[n] && padPrev[n] && action === 'throw') release()
  }
  padPrev = buttons
  return pad.axes.map((k) => (Math.abs(k) > 0.19 ? k : 0))
}
function move(dt, axes) {
  const dx = held('right') - held('left') + (axes[0] || 0),
    dz = held('forward') - held('back') - (axes[1] || 0)
  const dyaw = held('turnRight') - held('turnLeft') + (axes[2] || 0),
    dpitch = held('raise') - held('lower') - (axes[3] || 0)
  let bank = held('bankRight') - held('bankLeft')
  if (dyaw || dpitch || bank) {
    g.yaw += dyaw * dt * (g.off ? 1.6 : isPutt() ? 0.18 : 0.42)
    if (g.off) g.cameraPitch = clamp(g.cameraPitch + dpitch * dt, -1.3, 1.2)
    else {
      g.pitch = clamp(g.pitch + dpitch * dt * 0.32, -0.7, 1.24)
      g.cameraPitch = clamp(g.cameraPitch + dpitch * dt * 0.17, -0.54, 0.66)
      g.tilt = clamp(g.tilt + bank * dt * 0.69, -1.45, 1.45)
    }
    g.dirty = true
  }
  if (press && !press.drag) {
    let duration = (performance.now() - press.when) * 0.001
    if (duration > 0.15) {
      g.power = powerFor(duration)
      $('meter').classList.add('on')
      g.dirty = true
    }
  }
  g.speed = 0
  if (!dx && !dz) return
  press = null
  let speed = held('jog') ? 6.2 : 2.68,
    m = (speed * dt) / Math.max(1, Math.hypot(dx, dz))
  if (g.view === 'Free camera') {
    const p = step(g.free, g.yaw, dz * m * 3, dx * m * 3)
    g.free.set(
      p.x,
      Math.max(world.height(p.x, p.z) + 0.45, g.free.y + dz * m * 3 * Math.sin(g.cameraPitch)),
      p.z,
    )
    return
  }
  const p = step(g.pos, g.yaw, dz * m, dx * m),
    y = world.height(p.x, p.z)
  if (
    world.surface(p.x, p.z) === 'water' ||
    world
      .near(p.x, p.z)
      .some(
        (o) => ['rock', 'trunk'].includes(o.kind) && dist(o.a, p) < o.r + 0.21 && o.r + o.a.y > y + 0.23,
      )
  )
    return
  g.speed = speed
  g.walk += m
  g.pos.set(p.x, y, p.z)
  const distance = dist(p, g.lie)
  if (g.next && distance < 1.75) {
    idx++
    loadHole()
    return
  }
  if (g.off && distance < 0.83) {
    setup(g.lie)
    return
  }
  if (!g.off && distance > 1.35) {
    g.off = true
    sync()
  }
  g.dirty = true
}
let prev = performance.now()
function frame(now) {
  const elapsed = (now - prev) * 0.001,
    dt = clamp(elapsed, 0, 0.095)
  prev = now
  if (dialog.open || loading) {
    requestAnimationFrame(frame)
    return
  }
  const axes = gamepad()
  g.t += dt
  if (!(g.shot?.caught && g.state === 'result') && !g.saved && g.demo === undefined) roundTime += dt
  if (g.state === 'aim') {
    move(dt, axes)
    if (
      g.assist === 'Full' &&
      !g.off &&
      ((g.dirty && g.t - g.previewTime > 0.085) || g.t - g.previewTime > 0.94)
    ) {
      g.preview = trial()
      g.previewTime = g.t
      g.dirty = false
    }
    if (g.off || g.assist !== 'Full') g.preview = null
  } else if (g.state === 'result') {
    g.wait += dt
    if (
      g.wait > 3.4 &&
      cfg.auto &&
      !g.replay &&
      !g.shot.caught &&
      cfg.mode !== 'Distance' &&
      cfg.mode !== 'Practice'
    )
      advance()
  } else tickShot(dt)
  let point = view.render(g, dt, elapsed)
  processing.draw(cfg.quality >= 2)
  hud(point)
  requestAnimationFrame(frame)
}
function close() {
  if (dialog.open) dialog.close()
  audio.pause(false)
  keys.clear()
  press = null
  pendingKey = null
  document.activeElement?.blur()
  if (g) sync()
}
const btn = (action, text, main = false) =>
  '<button class="btn ' +
  (main ? 'primary' : '') +
  '" data-action="' +
  action +
  '">' +
  text +
  '</button>'
const select = (key, title, values, value = cfg[key], byIndex = false) =>
  '<label>' +
  title +
  '<select id="s-' +
  key +
  '">' +
  values
    .map(
      (v, i) =>
        '<option value="' +
        esc(byIndex ? i : v) +
        '" ' +
        (value === (byIndex ? i : v) ? 'selected' : '') +
        '>' +
        esc(v) +
        '</option>',
    )
    .join('') +
  '</select></label>'
const checked = (k, title) =>
  '<label class="row">' +
  title +
  '<input type="checkbox" id="s-' +
  k +
  '" ' +
  (cfg[k] ? 'checked' : '') +
  '></label>'
const numeric = (k, title, min, max, step, value = cfg[k]) =>
  '<label class="row">' +
  title +
  '<input type="range" id="s-' +
  k +
  '" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '" value="' +
  value +
  '"></label>'
const option = (a, v, b = false) =>
  '<button class="option" data-action="' + a + '" aria-pressed="' + b + '">' + v + '</button>'
const setting = (k) => $('s-' + k).value
function values(names) {
  let config = { ...cfg }
  for (const key of names.split(' ')) {
    let el = $('s-' + key)
    config[key] =
      el.type === 'checkbox' ? el.checked : typeof cfg[key] === 'number' ? Number(el.value) : el.value
  }
  return config
}
let suspended = null
function capture() {
  if (!suspended)
    suspended = {
      cfg,
      g,
      players,
      stats,
      idx,
      player,
      roundTime,
      roundBest,
      recordKey,
      highlight,
      history,
    }
}
async function restoreRound() {
  const saved = suspended
  if (!saved) return start((await read('config')) || initial)
  suspended = null
  if (saved.cfg !== cfg) {
    await start(saved.cfg)
    if (saved.idx >= world.holes.length) {
      world.extend(saved.idx + 3)
      view.land.waterBodies()
    }
    saved.g.hole = world.holes[saved.idx]
  }
  ;({ cfg, g, players, stats, idx, player, roundTime, roundBest, recordKey, highlight, history } = saved)
  view.park.select(g.hole)
  view.snap()
  close()
  sync()
  if (g.state === 'result') $('result').innerHTML = g.resultHTML
}
function showClip(clip) {
  g.resultHTML = $('result').innerHTML
  capture()
  g = {
    ...g,
    ...clip,
    pos: vec(clip.pos),
    saved: true,
    hole: world.holes[clip.idx],
    off: false,
    view: 'Player',
  }
  view.park.select(g.hole)
  close()
  replay(0.55)
}
function scores() {
  let rows = world.holes
    .map(
      (h, i) =>
        '<tr><td>' +
        (i === idx ? '▸ ' : '') +
        h.num +
        '</td><td>' +
        units(h.distance) +
        '</td><td>' +
        h.par +
        '</td>' +
        players
          .map((cards) => {
            let c = cards[i]
            return (
              '<td>' +
              (c.done || c.throws
                ? c.throws + c.penalties + (c.penalties ? ' (+' + c.penalties + ')' : '')
                : '—') +
              '</td>'
            )
          })
          .join('') +
        '</tr>',
    )
    .join('')
  return (
    '<p>' +
    esc(cfg.seed) +
    ' · ' +
    difficulties[cfg.difficulty] +
    ' · ' +
    clock(roundTime) +
    '</p><table><thead><tr><th>Hole</th><th>Length</th><th>Par</th>' +
    players.map((_, i) => '<th>P' + (i + 1) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows +
    '<tr><td>Total</td><td>' +
    units(world.holes.reduce((s, h) => s + h.distance, 0)) +
    '</td><td>' +
    world.holes.reduce((s, h) => s + h.par, 0) +
    '</td>' +
    players.map((_, p) => '<td><em>' + displayScore(scoreOf(p)) + '</em></td>').join('') +
    '</tr></tbody></table><p>Scores include penalties in parentheses. Total is relative to par on completed holes.</p>'
  )
}
function records() {
  let s = stats,
    ratio = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—'),
    best = Object.values(s.best)
  let list = [
    ['Rounds completed', s.courses],
    ['Holes played', s.holes],
    ['Strokes per hole', s.holes ? (s.strokes / s.holes).toFixed(2) : '—'],
    ['Best round', best.length ? displayScore(Math.min(...best)) : '—'],
    ['Best on this course', s.best[courseKey(cfg)] != null ? displayScore(s.best[courseKey(cfg)]) : '—'],
    ['Aces', s.aces],
    ['Eagles', s.eagles],
    ['Birdies', s.birdies],
    ['Longest drive', units(s.longest)],
    ['Average drive', units(s.length / (s.drives || 1))],
    ['Fairway hits', s.hits + ' / ' + s.drives + ' · ' + ratio(s.hits, s.drives)],
    ['Putting', s.made + ' / ' + s.putts + ' · ' + ratio(s.made, s.putts)],
    ['Putts made from 10 m+', s.longPutts],
    ['Tree impacts', s.trees],
    ['Water penalties', s.water],
    ['Out of bounds', s.ob],
    ...Object.entries(s.places).map(([i, v]) => [biomes[i] + ' best', displayScore(v)]),
  ]
  return (
    '<p>' +
    difficulties[cfg.difficulty] +
    ' · ' +
    cfg.control +
    ' · ' +
    cfg.assist +
    ' assistance · ' +
    (persistent ? 'Saved on this device' : 'Storage unavailable, session only') +
    '</p><table>' +
    list.map(([k, v]) => '<tr><td>' + k + '</td><td>' + v + '</td></tr>').join('') +
    '</table>'
  )
}
const looks = ['Reed · Evergreen', 'Maya · Ember', 'Ellis · Cobalt']
const quality = ['Low', 'Balanced', 'High', 'Ultra', 'Photography']
function panel(name) {
  if (!g || loading) return
  keys.clear()
  press = null
  audio.pause(true)
  pendingKey = null
  if (!dialog.open) dialog.showModal()
  const back = btn('pause', 'Back'),
    resume = btn('close', 'Resume', true)
  let body = '',
    foot = resume,
    title = '',
    subtitle = 'Disc Wild  /  ' + biomes[cfg.biome]
  const grid = (s) => '<div class="grid">' + s + '</div>'
  if (name === 'pause') {
    title = 'Round paused'
    body = grid(
      [
        ['course', 'New round', 'map'],
        ['scores', 'Scorecard', 'card'],
        ['settings', 'Settings', 'settings'],
        ['records', 'Records', 'flag'],
        ['controls', 'How to play', 'mouse'],
        ['demo', 'Shot showcase', 'play'],
        ['map', 'Course map', 'map'],
        ['photo', 'Photo mode', 'camera'],
      ]
        .map(([a, t, k]) => option(a, icon(k) + t))
        .join(''),
    )
    if (!g.route.valid && g.state === 'aim' && !g.next)
      body += '<hr>' + option('relief', 'Take relief near the target (+1)')
    if (history[0] && typeof g.demo === 'undefined' && !g.saved)
      body += '<hr>' + option('last', icon('replay') + 'Last throw · ' + units(history[0].shot.distance))
    if (suspended) body += '<hr>' + option('return', 'Return to round')
    body +=
      '<hr><p>' +
      esc(cfg.seed) +
      ' &nbsp; / &nbsp; ' +
      cfg.mode +
      ' &nbsp; / &nbsp; ' +
      difficulties[cfg.difficulty] +
      ' &nbsp; / &nbsp; ' +
      clock(roundTime) +
      '</p>'
  } else if (name === 'course') {
    title = 'Play a round'
    body =
      grid(
        select('biome', 'Environment', biomes, cfg.biome, true) +
          select('mode', 'Game', modes) +
          select('difficulty', 'Difficulty', difficulties, cfg.difficulty, true) +
          '<label>Holes<input list="sizes" type="number" id="s-count" min="1" max="72" value="' +
          cfg.count +
          '"><datalist id="sizes"><option value="9"><option value="18"><option value="27"></datalist></label>' +
          '<label>Course seed<input id="s-seed" maxlength="30" value="' +
          esc(cfg.seed) +
          '"></label>' +
          btn('roll', 'Random seed') +
          select('season', 'Season', ['Spring', 'Summer', 'Autumn', 'Winter']) +
          select('weather', 'Weather', weathers) +
          select('time', 'Time of day', times) +
          select('players', 'Local players', ['2', '3', '4'], String(cfg.players)),
      ) +
      '<label class="row" id="practice">Practice hole<input id="s-hole" type="number" min="1" max="72" value="' +
      (cfg.practiceHole || 1) +
      '"></label><hr>' +
      checked('cycle', 'Moving sun') +
      checked('winter', 'Snow and ice physics') +
      '<hr><p>Use the same seed, difficulty and conditions to replay a layout. Starting a new round replaces the current scorecard.</p>'
    foot = btn('close', 'Cancel') + btn('start', 'Start round ' + icon('next'), true)
  } else if (name === 'scores' || name === 'finish') {
    title = name === 'finish' ? (roundBest ? 'Personal best!' : 'Round complete') : 'Scorecard'
    body = scores()
    foot = btn('records', 'Records') + (name === 'finish' ? btn('course', 'New round', true) : resume)
  } else if (name === 'records') {
    title = 'Personal records'
    body = records()
    if (highlight)
      body =
        option('highlight', icon('play') + 'Saved highlight · ' + units(highlight.clip.shot.distance)) +
        '<hr>' +
        body
    foot = back + resume
  } else if (name === 'settings') {
    title = 'Settings'
    subtitle = 'Graphics  /  ' + processing.status
    body =
      grid(
        select('control', 'Controls', ['Arcade', 'Standard', 'Simulation']) +
          select('assist', 'Throw assistance', ['Full', 'Direction', 'Off']) +
          select('quality', 'Graphics', quality, cfg.quality, true) +
          select('look', 'Athlete', looks, cfg.look, true) +
          select('view', 'Aim camera', cameraModes, g.view) +
          select('flyView', 'Flight camera', flightModes, g.flyView),
      ) +
      '<hr>' +
      checked('left', 'Left-handed throws') +
      checked('imperial', 'Imperial units') +
      checked('auto', 'Auto-advance to the next lie') +
      checked('adaptive', 'Adaptive resolution') +
      checked('highlights', 'Save latest ace or long putt') +
      '<hr>' +
      numeric('ambient', 'Nature', 0, 1, 0.01) +
      numeric('fx', 'Game audio', 0, 1, 0.01) +
      numeric('music', 'Music', 0, 1, 0.01) +
      '<label class="row">Local music<input type="file" id="trackFile" accept="audio/*"></label><hr>' +
      option('keys', 'Keyboard shortcuts')
    foot = btn('close', 'Cancel') + btn('apply', 'Apply settings', true)
  } else if (name === 'controls') {
    title = 'How to play'
    body =
      '<p>Drag across the course to aim, then hold the left button and release at the mark on the power meter. In Arcade, a quick click or tap uses suggested power. Gusts can change the result.</p><hr><p>Arrow keys adjust aim and height. Use Q and E to bank, R to change technique, Tab for your bag, and X to aim back at the basket. In Standard and Simulation the meter cycles after full power. A late release introduces a timing error. Open the throw panel to change spin and nose angle in Simulation.</p><hr><p>Space skips flight or travels to the next lie. Press F after landing to walk there. Use WASD to explore, Shift to run, and Space to return. V cycles cameras. Right-drag to look up or down. Use P to replay, M for the map and H to hide the HUD.</p><hr><p>Throw through red gates. Red boundary stakes, water and missed gates cost a stroke. Trees simply deflect the disc. Finish by landing inside the tray. The fewest strokes wins. In local play, finish your hole before passing the controls.</p><hr><p>Gamepad sticks move and aim. Use A to charge, B to advance, X for technique and Y for camera.</p>'
    foot = btn('keys', 'Remap keys') + resume
  } else if (name === 'keys') {
    title = 'Keyboard'
    body = grid(
      Object.keys(bindings)
        .map((k) => option('key-' + k, k + ' <kbd>' + binding(k).replace('Key', '') + '</kbd>'))
        .join(''),
    )
    foot = btn('resetKeys', 'Restore defaults') + resume
  } else if (name === 'bag') {
    title = 'Disc bag'
    body =
      '<p>Flight numbers show speed, glide, turn and fade. Color applies to the selected disc.</p><hr><label class="row">' +
      g.disc.name +
      ' color<input type="color" id="color" value="' +
      g.color +
      '"></label><hr>'
    for (let j = 0; j < 30; j += 6) {
      body +=
        '<small>' +
        discs[j].type +
        '</small><div class="grid" style="margin:8px 0 18px">' +
        discs
          .slice(j, j + 6)
          .map((d, i) =>
            option(
              'disc-' + (j + i),
              '<i class="dot" style="background:' +
                (cfg.colors?.[d.name] || d.color) +
                '"></i><span>' +
                d.name +
                '<small>' +
                [d.speed, d.glide, d.turn, d.fade].join(' · ') +
                '</small></span>',
              d === g.disc,
            ),
          )
          .join('') +
        '</div>'
    }
    foot = btn('recommended', 'Suggested disc') + resume
  } else if (name === 'technique') {
    title = 'Throw setup'
    body =
      grid(techniques.map((v, i) => option('tech-' + i, v, g.technique === v)).join('')) +
      '<hr>' +
      numeric('pitch', 'Release elevation', -37, 65, 0.5, g.pitch / rad) +
      numeric('tilt', 'Disc bank', -83, 83, 0.5, g.tilt / rad)
    if (cfg.control === 'Simulation')
      body +=
        numeric('nose', 'Nose angle', -15, 15, 0.5, g.nose / rad) +
        numeric('spin', 'Spin multiplier', 0.4, 1.65, 0.05, g.spin)
    else body += '<hr><p>Simulation adds nose angle and spin adjustments.</p>'
    foot = btn('settings', 'Settings') + btn('tune', 'Set throw', true)
  } else if (name === 'demo') {
    title = 'Shot showcase'
    subtitle = 'FOX RUN  /  Woodland Preserve'
    body =
      '<p>Watch real throws with the wind, terrain and collisions enabled. Press V to change cameras during flight.</p><hr>' +
      grid(
        [
          'Straight drive',
          'Curve around a tree',
          'Low forehand',
          'Trunk deflection',
          'Downhill drive',
          'Chain catch',
        ]
          .map((v, i) => option('demo-' + i, icon('play') + v))
          .join(''),
      )
    foot = suspended ? btn('return', 'Return to round', true) : resume
  } else if (name === 'map') {
    title = 'Course map'
    body =
      '<canvas width="840" height="840" id="bigmap"></canvas><p>North is up. The arrow marks your position. The current target is lime, water is blue, and red marks boundaries or gates.</p><hr>' +
      option('scout', 'View from above')
    foot = btn('scores', 'Scorecard') + resume
  } else if (name === 'photo') {
    title = 'Photography'
    body =
      '<p>Fly with WASD and drag to look around. Hide the HUD with H. Use V to leave free camera or Escape to reopen this menu.</p><hr>' +
      option('free', 'Enter free camera') +
      option('capture', 'Save a clean photo')
  }
  $('eyebrow').textContent = subtitle
  $('title').textContent = title
  $('content').innerHTML = body
  $('footer').innerHTML = foot
  $('content').scrollTop = 0
  if (name === 'map') drawMap($('bigmap'), world, g.hole, g.pos, g.yaw, null, true)
  if (name === 'bag')
    $('color').oninput = (e) => {
      g.color = e.target.value
      cfg.colors = { ...cfg.colors, [g.disc.name]: g.color }
      save('config', cfg)
      sync()
    }
  if (name === 'technique')
    for (let slider of $('content').querySelectorAll('input')) {
      let label = slider.previousSibling
      const title = label.textContent
      slider.oninput = () =>
        (label.textContent = title + ' ' + slider.value + (title.includes('Spin') ? '×' : '°'))
      slider.oninput()
    }
  if (name === 'course') {
    $('s-mode').onchange = () => {
      let m = setting('mode')
      $('practice').hidden = m !== 'Practice'
      $('s-players').disabled = m !== 'Local multiplayer'
      $('s-count').disabled = ['Endless', 'Distance'].includes(m)
    }
    $('s-mode').onchange()
  }
}
async function action(a) {
  if (a === 'close') return close()
  if (a === 'relief' && !g.route.valid && g.state === 'aim') {
    let p = step(g.hole.basket, g.hole.angle, -4)
    current().penalties++
    setup(p)
    return close()
  }
  if (a === 'return') return restoreRound()
  if (a === 'replay') return replay(g.replay && g.rate < 1 ? 1 : 0.5)
  if (a === 'advance') return advance()
  if (a === 'nextWalk') return advance(true)
  if (a === 'last') return showClip(history[0])
  if (a === 'roll') {
    $('s-seed').value = Math.random().toString(36).slice(2, 9).toUpperCase()
    return
  }
  if (a === 'start') {
    const opt = values('biome mode difficulty count seed season time weather cycle winter players')
    opt.count = clamp(Math.round(opt.count) || 9, 1, 72)
    opt.seed = opt.seed.trim() || Math.random().toString(36).slice(2, 9)
    opt.practiceHole = clamp(Math.floor(+setting('hole')) || 1, 1, opt.count)
    if (opt.mode === 'Endless') opt.count = 9
    if (opt.mode === 'Distance') opt.count = 1
    suspended = null
    return start(opt)
  }
  if (a === 'apply') {
    let next = values(
      'quality control assist look auto imperial left adaptive ambient fx music highlights',
    )
    let target = setting('view'),
      flight = setting('flyView')
    const file = $('trackFile').files[0]
    if (file) {
      if ($('music').src) URL.revokeObjectURL($('music').src)
      $('music').src = URL.createObjectURL(file)
      $('music')
        .play()
        .catch(() => toast('Music playback unavailable'))
    }
    if (cfg.quality !== next.quality) {
      view.dispose()
      world = createCourse(next)
      reserve(world)
      view = makeView(renderer, world, next, art)
      if (idx >= world.holes.length) world.extend(idx + 9)
      g.hole = world.holes[idx]
      view.park.select(g.hole)
    }
    cfg = next
    if (!suspended) save('config', cfg)
    g.assist = cfg.assist
    if (g.state === 'aim') {
      g.left = cfg.left
      g.look = (cfg.look + player) % 3
      if (cfg.control !== 'Simulation') {
        g.nose = 0
        g.spin = 1
      }
      if (!g.off) selectDisc(g.disc, g.technique, false)
      if (target === 'Free camera') {
        g.off = true
        g.free = view.camera.position.clone()
      } else if (g.view === 'Free camera' && dist(g.lie, g.pos) < 1.4) g.off = false
      g.view = target
    }
    g.flyView = flight
    volume()
    recordKey = pool(cfg)
    stats = (await read(recordKey)) || emptyRecords()
    highlight = await read('highlight-' + recordKey)
    return close()
  }
  if (a === 'highlight') {
    const h = highlight
    g.resultHTML = $('result').innerHTML
    capture()
    await start({ ...h.cfg, quality: cfg.quality })
    idx = h.clip.idx
    if (idx >= world.holes.length) {
      world.extend(idx + 3)
      view.land.waterBodies()
      for (const a of players) while (a.length < world.holes.length) a.push(blank(world.holes[a.length]))
    }
    showClip(h.clip)
    return
  }
  if (a.startsWith('demo-')) {
    g.resultHTML = $('result').innerHTML
    capture()
    return start(
      { ...initial, quality: cfg.quality, mute: cfg.mute, weather: 'Clear', mode: 'Practice' },
      +a.slice(5),
    )
  }
  if (a.startsWith('key-')) {
    pendingKey = a.slice(4)
    $('title').textContent = 'Press a key'
    return
  }
  if (a === 'resetKeys') {
    cfg.bindings = {}
    save('config', cfg)
    panel('keys')
    return
  }
  if (a === 'scout' || a === 'free') {
    if (g.state === 'aim') {
      g.view = a === 'free' ? 'Free camera' : 'Overhead'
      if (a === 'free') {
        g.off = true
        g.free = view.camera.position.clone()
        toggleHud()
      }
    } else g.flyView = 'Overhead'
    return close()
  }
  if (a === 'capture') {
    close()
    view.render(g, 0, 0)
    canvas.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'DISC-WILD-' + g.hole.num + '.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2500)
    })
    return
  }
  if (a.startsWith('disc-') || a === 'recommended') {
    const d = a === 'recommended' ? defaults(dist(g.pos, g.hole.basket)) : +a.slice(5)
    selectDisc(
      discs[d],
      d >= 24
        ? 'Putt'
        : d >= 18
          ? 'Approach'
          : isPutt() || g.technique === 'Approach'
            ? 'Backhand'
            : g.technique,
    )
    return close()
  }
  if (a.startsWith('tech-')) {
    selectDisc(g.disc, techniques[+a.slice(5)])
    return close()
  }
  if (a === 'tune') {
    g.pitch = +setting('pitch') * rad
    g.tilt = +setting('tilt') * rad
    if (cfg.control === 'Simulation') {
      g.nose = +setting('nose') * rad
      g.spin = +setting('spin')
    }
    g.dirty = true
    return close()
  }
  panel(a)
}
$('close').onclick = close
dialog.oncancel = (e) => {
  e.preventDefault()
  close()
}
$('camera').onclick = setView
$('restore').onclick = toggleHud
$('sound').onclick = () => {
  cfg.mute = !cfg.mute
  volume()
  if (!suspended) save('config', cfg)
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.open) panel(b.dataset.open)
  if (b.dataset.action) action(b.dataset.action)
})
await storage()
cfg = { ...initial, ...(await read('config')) }
art = await assetTask
await start(cfg)
prev = performance.now()
requestAnimationFrame(frame)
