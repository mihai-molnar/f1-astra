// Fixed-step simulation shared by the browser and the leaderboard verifier.
// Distances in metres, angles counterclockwise, speed in metres per second.
import { conditions } from './weather.js'

export const DT = 1 / 120,
  WIDTH = 16,
  MAX_STEPS = 120 * 300
export const seedPattern = /^[A-Z0-9]{6}$/
export function random(seed) {
  let s = 2166136261
  for (const c of seed) s = Math.imul(s ^ c.charCodeAt(0), 16777619)
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let x = Math.imul(s ^ (s >>> 15), 1 | s)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const mod = (x, n) => ((x % n) + n) % n
export const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export function circuit(seed, weather = 'dry') {
  return { ...generate(seed, 0), weather, surface: conditions[weather] }
}
function generate(seed, attempt) {
  const rand = random(seed + '-' + attempt),
    pick = (a) => a[Math.floor(rand() * a.length)]
  const name =
    pick(['Monte', 'Porto', 'Valle', 'Costa', 'Lago', 'Colle', 'Punta', 'Sierra', 'Villa', 'Santa']) +
    ' ' +
    pick([
      'Verde',
      'Rosa',
      'Serena',
      'Marina',
      'Aurora',
      'Corsa',
      'Vista',
      'Azzurra',
      'Riva',
      'Stella',
      'Nova',
      'Luna',
    ])
  // A star-shaped loop with a fixed start straight. Each angular wedge
  // has one anchor. Join the tangents with circular arcs, preserving room for the verges.
  const rx = 330 + rand() * 225,
    ry = 215 + rand() * 165,
    n = 9 + Math.floor(rand() * 6)
  const direction = rand() < 0.5 ? -1 : 1,
    bias = rand() - 0.5
  const anchors = [
    [-180 - rand() * 45, 0],
    [180 + rand() * 60, 0],
  ]
  for (let i = 0; i < n; i++) {
    const a = -0.91 + ((Math.PI + 1.82) * (i + rand() * 0.36)) / (n - 0.64)
    const r = i === 0 || i === n - 1 ? 1 : (i % 2 ? 0.4 : 0.8) + rand() * 0.48
    anchors.push([
      Math.cos(a) * rx * r + ry * bias * (1 + Math.sin(a)),
      direction * ry * (1.12 + Math.sin(a) * r),
    ])
  }
  const turns = []
  const pts = [],
    add = (x, y) => pts.push({ x, y })
  const blend = ([x, y], [u, v], t) => [x + (u - x) * t, y + (v - y) * t]
  function line(a, b) {
    const count = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]))
    for (let i = 0; i < count; i++) add(...blend(a, b, i / count))
  }
  let end = [0, 0]
  for (let i = 1; i <= anchors.length; i++) {
    const p = anchors[i % anchors.length],
      prev = anchors[i - 1],
      next = anchors[(i + 1) % anchors.length]
    const len = (q) => Math.hypot(q[0] - p[0], q[1] - p[1])
    const entry = Math.atan2(p[1] - prev[1], p[0] - prev[0])
    const exit = Math.atan2(next[1] - p[1], next[0] - p[0])
    const delta = angleDiff(exit, entry)
    const tangent = Math.tan(Math.abs(delta) / 2)
    const cut = Math.min(
      i === 1 || i === anchors.length ? 68 : 45 + rand() * 82,
      0.455 * len(prev),
      0.455 * len(next),
    )
    const radius = cut / tangent
    if (radius < 23) return generate(seed, attempt + 1)
    const a = blend(p, prev, cut / len(prev)),
      b = blend(p, next, cut / len(next))
    line(end, a)
    const count = Math.ceil(Math.abs(delta) * radius)
    turns.push({ start: pts.length, end: pts.length + count, radius, delta })
    const signed = radius * Math.sign(delta)
    for (let j = 0; j < count; j++) {
      const angle = entry + (delta * j) / count
      add(
        a[0] + signed * (Math.sin(angle) - Math.sin(entry)),
        a[1] - signed * (Math.cos(angle) - Math.cos(entry)),
      )
    }
    end = b
  }
  line(end, [0, 0])
  let length = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      q = pts[(i + 1) % pts.length],
      r = pts[mod(i - 1, pts.length)]
    p.a = Math.atan2(q.y - r.y, q.x - r.x)
    p.s = length
    p.dx = q.x - p.x
    p.dy = q.y - p.y
    p.len = Math.hypot(p.dx, p.dy)
    length += p.len
  }
  if (pts.some((p, i) => Math.abs(angleDiff(p.a, pts[(i + 1) % pts.length].a)) * 21 > p.len))
    return generate(seed, attempt + 1)
  // Check that no two non-neighbouring pieces of road can overlap.
  for (let i = 0; i < pts.length; i += 9) {
    for (let j = i + 54; j < Math.min(pts.length, pts.length + i - 54); j += 9) {
      if ((pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2 < 32 ** 2)
        return generate(seed, attempt + 1)
    }
  }
  return { seed, name, pts, length, turns }
}
export function newRun(track) {
  return {
    x: -80,
    y: 0,
    a: 0,
    v: 43,
    steer: 0,
    slip: 0,
    overload: 0,
    lift: 0,
    powered: false,
    spin: 0,
    sliding: false,
    runoff: 0,
    step: 0,
    index: track.pts.length - 80,
    progress: -80,
    offset: 0,
    start: null,
    ms: 0,
    sectors: [],
    phase: 'runup',
  }
}
export function locate(track, index, x, y, range) {
  const { pts } = track
  let best = Infinity,
    result
  for (let j = index - range; j <= index + range; j++) {
    const i = mod(j, pts.length),
      p = pts[i],
      u = x - p.x,
      w = y - p.y
    const t = clamp((u * p.dx + w * p.dy) / (p.len * p.len), 0, 1)
    const d2 = (u - t * p.dx) ** 2 + (w - t * p.dy) ** 2
    if (d2 < best) {
      best = d2
      result = {
        index: i,
        t,
        s: p.s + p.len * t,
        d: Math.sqrt(d2) * Math.sign(p.dx * w - p.dy * u || 1),
      }
    }
  }
  return result
}
function allOut(track, r) {
  const c = Math.cos(r.a),
    s = Math.sin(r.a)
  for (const x of [-1.68, 1.68])
    for (const y of [-0.88, 0.88]) {
      // The white line is part of the track. Count the tyre contact patch.
      if (
        Math.abs(locate(track, r.index, r.x + x * c - y * s, r.y + x * s + y * c, 8).d) <=
        WIDTH / 2 + 0.15
      )
        return false
    }
  return true
}
function invalidate(r, reason) {
  r.phase = 'invalid'
  r.reason = reason
}
// Estimate combined rear tyre demand. Digital steering is speed limited, so
// blend steering lock with the lateral acceleration needed to hold this bend.
// A brief tap can exceed available grip. Sustained overload breaks the rear loose.
function rearGrip(track, r, gas, brake) {
  const { pts, surface } = track
  const p = pts[mod(r.index - 3, pts.length)],
    q = pts[(r.index + 7) % pts.length]
  const curvature = Math.abs(angleDiff(q.a, p.a)) / Math.hypot(q.x - p.x, q.y - p.y)
  const available = surface.grip * (45 + 0.26 * r.v)
  const corner = (r.v * r.v * curvature) / available
  const lock = Math.abs(r.steer)
  const kerb = Math.abs(r.offset) + 0.88 > WIDTH / 2
  const lateral = lock * (0.64 + 0.37 * corner + (kerb ? 0.12 * surface.wetness : 0))
  // Weight transfers forward under braking or a sudden lift mid-corner.
  // Power on exit also consumes part of the rear tyres' grip.
  if (r.powered && !gas) r.lift = lock
  r.powered = Boolean(gas && !brake)
  r.lift = Math.max(0, r.lift - DT * 4)
  const longitudinal = brake ? 0.64 : gas ? 0.32 + 0.06 * surface.wetness : 0.12 + 0.46 * r.lift
  const excess = Math.hypot(lateral, longitudinal) - 1
  if (r.v < 17 || r.steer * r.overload < 0) r.overload = 0
  else r.overload = Math.sign(r.steer) * Math.max(0, Math.abs(r.overload) + DT * Math.min(0.55, excess))
  const threshold = 0.065 - surface.wetness * 0.025
  const load = Math.abs(r.overload) / threshold
  if (load > 1) {
    r.sliding = true
    r.spin = Math.sign(r.overload) * clamp(available / r.v, 0.85, 1.75)
    r.overload = 0
  }
  return Math.sign(r.overload) * clamp((load - 0.6) / 0.4, 0, 1)
}

// During a slide the chassis rotates faster than the velocity vector.
// Opposite lock can catch it before the tyres are sliding broadside.
function slide(r, turn, gas, brake, wetness) {
  const heading = r.a - r.slip
  const sign = Math.sign(r.spin)
  const catchable = Math.abs(r.slip) < 0.55 && !r.crashed && r.spin * r.slip >= 0
  const correction = catchable && turn * sign < 0
  const torque = correction
    ? -20
    : catchable
      ? 4 + 3 * wetness + (gas || brake ? 4 : 0)
      : r.crashed
        ? -3.2
        : -1.35
  r.spin = sign * clamp(Math.abs(r.spin) + DT * torque, 0, 5.5)
  r.a += r.spin * DT
  const scrub = Math.abs(Math.sin(r.slip))
  r.v = Math.max(0, r.v - DT * (6 + 13 * scrub + (brake ? 8 : 0)))
  r.slip = angleDiff(r.a, heading + Math.sin(r.slip) * DT * (correction ? 6 : 0.55))
  if (r.v < 2) {
    r.v = r.spin = r.slip = 0
    r.sliding = false
  } else if (!r.crashed && ((correction && !r.spin) || (r.slip * sign < 0 && Math.abs(r.slip) < 0.06))) {
    r.sliding = false
    r.steer = r.spin = 0
  }
}

export function moveCar(track, r, keys) {
  const auto = r.phase === 'runup'
  const gas = auto || keys & 1,
    brake = !auto && keys & 2
  const turn = auto ? 0 : Number(!!(keys & 4)) - Number(!!(keys & 8))
  r.step++
  r.steer += clamp(turn - r.steer, -DT * 6, DT * 6)
  if (turn === 0) r.steer *= 0.84
  const { traction, braking, grip, wetness } = track.surface
  const loose = wetness && !r.sliding && r.phase === 'timed' ? rearGrip(track, r, gas, brake) : 0
  if (r.sliding) slide(r, turn, gas, brake, wetness)
  else {
    const rough = Math.abs(r.offset) > 11
    const accel = brake ? -31 * braking : gas && !r.crashed ? (14 - 0.145 * r.v) * traction : -4.8
    r.v = clamp(r.v + accel * DT * (rough ? 0.4 : 1), 0, 90)
    // Grip limits turn rate at speed. At parking speeds use a minimum radius.
    const lateral = grip * (brake ? 1 - 0.16 * wetness : 1) * (rough ? 0.35 : 1)
    const rate = Math.min(2.35, r.v / 6, lateral * (45 / Math.max(1, r.v) + 0.26))
    const yaw = (r.steer * rate + loose * 0.35) * DT
    r.a += yaw
    // Momentum carries the car along its previous direction until grip recovers.
    const lag = wetness * Math.min(0.085, r.v * 0.0016)
    r.slip = ((r.slip + yaw) * lag) / (lag + DT)
  }
  r.x += Math.cos(r.a - r.slip) * r.v * DT
  r.y += Math.sin(r.a - r.slip) * r.v * DT
  const pos = locate(track, r.index, r.x, r.y, 5)
  r.index = pos.index
  r.offset = pos.d
  r.progress = pos.s + Math.round((r.progress - pos.s) / track.length) * track.length
}

export function tick(track, r, keys) {
  if (r.phase === 'invalid' || r.phase === 'finish') return
  const auto = r.phase === 'runup'
  const before = r.progress
  const L = track.length
  moveCar(track, r, keys)
  const crossing = (s) => r.step - 1 + clamp((s - before) / (r.progress - before || 1), 0, 1)
  if (auto && r.progress >= 0) {
    r.phase = 'timed'
    r.start = crossing(0)
  }
  if (r.start !== null) r.ms = Math.round((r.step - r.start) * DT * 1000)
  if (Math.abs(r.offset) > WIDTH / 2 - 0.2 && allOut(track, r)) {
    r.runoff = Math.round(1.8 / DT)
    return invalidate(r, 'All four wheels left the track')
  }
  if (r.step >= MAX_STEPS) return invalidate(r, 'Five-minute limit reached')
  if (r.progress < -12 && !auto) return invalidate(r, 'Wrong direction')
  const target = (L * (r.sectors.length + 1)) / 3
  if (!auto && r.progress >= target) {
    const ms = Math.round((crossing(target) - r.start) * DT * 1000)
    r.sectors.push(ms)
    if (r.sectors.length === 3) {
      r.ms = ms
      r.phase = 'finish'
    }
  }
}
// A partial replay must end on the exact step of the requested crossing.
export function replay(track, inputs, count = 3) {
  if (![1, 2, 3].includes(count)) return null
  if (!Array.isArray(inputs) || inputs.length > MAX_STEPS) return null
  const r = newRun(track)
  for (const pair of inputs) {
    if (!Array.isArray(pair)) return null
    const [mask, steps] = pair
    if (
      !Number.isInteger(mask) ||
      mask < 0 ||
      mask > 15 ||
      !Number.isInteger(steps) ||
      steps < 1 ||
      steps + r.step > MAX_STEPS
    )
      return null
    for (let i = 0; i < steps; i++) {
      if (r.phase === 'invalid' || r.phase === 'finish') return null
      if (r.sectors.length === count) return null
      tick(track, r, mask)
    }
  }
  return r.sectors.length === count ? r.sectors : null
}
export function verify(track, inputs) {
  return replay(track, inputs)?.[2] ?? null
}
