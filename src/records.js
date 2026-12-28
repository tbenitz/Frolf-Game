let db,
  backup = new Map()
export let persistent = false
export async function storage() {
  try {
    db = await new Promise((resolve, reject) => {
      let req = indexedDB.open('disc-wild', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('scores')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    persistent = true
  } catch {
    persistent = false
  }
}
export function read(k) {
  if (!db || backup.has(k)) return Promise.resolve(backup.get(k))
  return new Promise((resolve) => {
    const r = db.transaction('scores').objectStore('scores').get(k)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => {
      persistent = false
      resolve()
    }
  })
}
export function save(k, v) {
  backup.set(k, v)
  if (!db) return
  try {
    let tx = db.transaction('scores', 'readwrite')
    tx.objectStore('scores').put(v, k)
    tx.onabort = () => {
      persistent = false
    }
  } catch {
    persistent = false
  }
}
export const pool = (c) => [c.difficulty, c.assist, c.control, c.winter ? 'winter' : 'casual'].join('/')
export const courseKey = (c) => [c.biome, c.seed, c.mode, c.count, c.weather, c.season].join('/')
export function emptyRecords() {
  return {
    holes: 0,
    courses: 0,
    strokes: 0,
    aces: 0,
    birdies: 0,
    eagles: 0,
    drives: 0,
    length: 0,
    longest: 0,
    hits: 0,
    putts: 0,
    made: 0,
    longPutts: 0,
    trees: 0,
    water: 0,
    ob: 0,
    best: {},
    places: {},
  }
}
export function logShot(stats, shot, score, putting, d, world) {
  score.throws++
  score.metres += shot.distance
  if (shot.penalty) {
    score.penalties++
    if (shot.penalty === 'water') stats.water++
    if (shot.penalty === 'ob') stats.ob++
  }
  if (putting) {
    stats.putts++
    if (shot.caught) {
      stats.made++
      if (d >= 10) stats.longPutts++
    }
  } else if (score.throws === 1) {
    stats.drives++
    stats.length += shot.distance
    stats.longest = Math.max(stats.longest, shot.distance)
    if (!shot.penalty && world.detail(shot.end.x, shot.end.z).fairway <= 0) stats.hits++
  }
  stats.trees += shot.events.filter((e) => ['trunk', 'branch', 'root', 'log'].includes(e.type)).length
  if (shot.caught) {
    let total = score.throws + score.penalties
    score.done = true
    stats.holes++
    stats.strokes += total
    if (total === 1) stats.aces++
    if (total === score.par - 1) stats.birdies++
    if (total === score.par - 2) stats.eagles++
  }
}
export function logRound(stats, cfg, total) {
  stats.courses++
  const key = courseKey(cfg),
    prev = stats.best[key]
  stats.best[key] = Math.min(total, prev ?? Infinity)
  stats.places[cfg.biome] = Math.min(total, stats.places[cfg.biome] ?? Infinity)
  return prev === undefined || total < prev
}
