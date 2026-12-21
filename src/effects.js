import { wheels } from './damage.js'
import { clamp, DT, WIDTH } from './race.js'

export function gearAt(v) {
  return Math.min(8, Math.floor(Math.round(v * 3.6) / 41) + 1)
}

// Each scrape has one shape throughout. Spread and split are lateral speeds in m/s.
const patterns = [
  // A short, wide shower.
  { duration: 0.15, count: 3, spread: 23, split: 0, length: 0.8, width: 0.73, life: 0.31 },
  // Long hot streaks down the centre.
  { duration: 0.32, count: 1, spread: 3.5, split: 0, length: 1.65, width: 0.82, life: 0.42 },
  // Two streams peeling away from the floor edges.
  { duration: 0.25, count: 2, spread: 3, split: 11, length: 1.1, width: 0.72, life: 0.38 },
  // Two separate hits as the floor skips across the asphalt.
  { duration: 0.3, count: 3, spread: 12, split: 0, length: 0.95, width: 0.86, life: 0.36, skip: true },
]

// Step alongside the car so a slow frame still leaves a continuous trail.
// Particles stay in world space as the car steers and the camera rotates.
export function carEffects(random = Math.random, wetness = 0) {
  const sparks = [],
    debris = [],
    ruts = [],
    spray = [],
    smoke = [],
    skids = []
  const trails = [sparks, smoke, spray, debris]
  const cues = {}
  let pattern, metresToSpark, elapsed, bias, braking, onKerb
  let gear, previousAxle, slidePose
  const wheelPaths = new Map()

  function reset() {
    for (const trail of trails) trail.length = 0
    skids.length = ruts.length = 0
    wheelPaths.clear()
    cues.scrape = cues.rumble = cues.flash = 0
    cues.skid = cues.impact = cues.gravel = 0
    gear = previousAxle = slidePose = null
    // Remember the previous pattern across retries, but cancel any active burst.
    metresToSpark = 28 + random() * 56
    elapsed = Infinity
    braking = 0
    onKerb = false
  }
  reset()

  function advance(dt) {
    cues.impact = Math.max(0, cues.impact - dt / 0.26)
    cues.skid = Math.max(0, cues.skid - dt / 0.12)
    cues.gravel = Math.max(0, cues.gravel - dt / 0.12)
    cues.flash = Math.max(0, cues.flash - dt / 0.12)
    cues.rumble = Math.max(0, cues.rumble - dt / 0.09)
    cues.scrape = Math.max(0, cues.scrape - dt / 0.045)
    let remaining = 0
    for (const mark of skids) {
      mark.age += dt
      if (mark.age < mark.life) skids[remaining++] = mark
    }
    skids.length = remaining
    for (const trail of trails) {
      let count = 0
      for (const p of trail) {
        p.age += dt
        if (p.age >= p.life) continue
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.angle += p.spin * dt
        if (p.stone) {
          p.vz -= 19 * dt
          p.z += p.vz * dt
          if (p.z < 0) {
            p.z = 0
            p.vz *= -0.34
            p.vx *= 0.52
            p.vy *= 0.52
          }
        }
        trail[count++] = p
      }
      trail.length = count
    }
  }

  function rubber(tx, ty, dx, dy, opacity) {
    skids.push({
      x: tx - dx / 2,
      y: ty - dy / 2,
      angle: Math.atan2(dy, dx),
      size: Math.hypot(dx, dy),
      opacity,
      age: 0,
      life: 1.8,
    })
  }

  function scatter(x, y, angle, speed, stone) {
    const direction = angle + (random() - 0.5) * 2.8
    const velocity = speed * (0.1 + random() * (stone ? 0.23 : 0.5))
    debris.push({
      x,
      y,
      vx: Math.cos(direction) * velocity,
      vy: Math.sin(direction) * velocity,
      angle: direction,
      spin: random() * 32 - 16,
      size: (stone ? 0.15 : 0.22) * (1 + random()),
      stone,
      z: 0,
      vz: stone ? 1 + random() * Math.min(5, speed * 0.16) : 0,
      brightness: random(),
      age: 0,
      life: (stone ? 0.68 : 0.23) + random() * 0.43,
    })
  }

  function crash({ x, y, normal, speed }) {
    const power = clamp(speed / 29, 0.12, 1)
    cues.impact = Math.max(cues.impact, power)
    for (let i = 0; i < 32 * power; i++) {
      scatter(x, y, normal + Math.PI, speed, false)
      const angle = normal + Math.PI + (random() - 0.5) * 3
      const velocity = (9 + random() * 32) * power
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        angle,
        spin: 0,
        size: 0.5 + velocity * 0.07,
        width: 0.9,
        age: 0,
        life: 0.14 + random() * 0.34,
      })
    }
  }

  function slideMarks(run, c, s) {
    const { x, y, v, slip, spin, step } = run
    const intensity = clamp((Math.abs(Math.sin(slip)) * v + Math.abs(spin) * 3) / 22, 0, 1)
    cues.skid = intensity
    if (step % 2) return
    const prev = slidePose
    slidePose = { x, y, c, s }
    if (!prev) return
    // Trace all four contact patches as the car rotates across its direction of travel.
    for (const { id, x: axle, y: side } of wheels) {
      if (run.lost?.has(id)) continue
      const tx = x + c * axle - s * side,
        ty = y + s * axle + c * side
      const dx = tx - (prev.x + prev.c * axle - prev.s * side)
      const dy = ty - (prev.y + prev.s * axle + prev.c * side)
      rubber(tx, ty, dx, dy, 0.87 * intensity)
      if (axle > 0) continue
      smoke.push({
        x: tx,
        y: ty,
        vx: dx * 6 + (random() - 0.5) * 4,
        vy: dy * 6 + (random() - 0.5) * 4,
        angle: random() * 6.28,
        spin: random() * 5 - 2.5,
        size: 3 + random() * 3,
        opacity: 0.44 * intensity,
        age: 0,
        life: 0.64 + random() * 0.35,
      })
    }
  }

  function digGravel(run, c, s) {
    const { x, y, v, a, step, slip, onGravel } = run
    cues.gravel = clamp(v / 32, 0, 1)
    for (const [i, w] of wheels.entries()) {
      if (!(onGravel & (1 << i)) || run.lost?.has(w.id)) {
        wheelPaths.delete(i)
        continue
      }
      const tx = x + c * w.x - s * w.y,
        ty = y + s * w.x + c * w.y
      const prev = wheelPaths.get(i)
      if (prev) {
        const dx = tx - prev.x,
          dy = ty - prev.y
        ruts.push({
          x: tx - dx / 2,
          y: ty - dy / 2,
          angle: Math.atan2(dy, dx),
          size: Math.hypot(dx, dy),
          age: 0,
          life: Infinity,
        })
      }
      wheelPaths.set(i, { x: tx, y: ty })
      const heading = a - slip + Math.PI
      if (random() < 0.3 + 0.7 * cues.gravel) scatter(tx, ty, heading, v, true)
      if ((step + i) % 8 === 0)
        smoke.push({
          x: tx,
          y: ty,
          vx: random() * 4 - 2,
          vy: random() * 4 - 2,
          dust: true,
          angle: a,
          spin: random() * 4 - 2,
          size: 4 + random() * 3,
          opacity: cues.gravel * (0.62 - 0.18 * wetness),
          age: 0,
          life: 0.6 + random() * 0.5,
        })
    }
  }

  function step(run, mask) {
    advance(DT)
    const { x, y, a, v, steer, offset, phase } = run
    if (run.overload && !run.runoff)
      cues.skid = Math.max(cues.skid, Math.min(0.45, Math.abs(run.overload) * 10))
    if (run.impact) crash(run.impact)
    if (run.postHit) {
      cues.impact = Math.max(cues.impact, 0.42)
      for (let i = 0; i < 10; i++) scatter(x, y, a - run.slip, v, false)
    }
    if (phase !== 'timed' && phase !== 'runup' && !run.runoff) return
    const c = Math.cos(a),
      s = Math.sin(a)
    if (run.sliding && Math.abs(offset) <= 11) slideMarks(run, c, s)
    else slidePose = null
    if (run.gravel && v > 1) digGravel(run, c, s)
    else wheelPaths.clear()
    if (run.runoff && Math.abs(offset) > 11) {
      previousAxle = null
      braking = 0
      return
    }
    const brake = phase === 'timed' && mask & 2
    const kerb = Math.abs(offset) + 0.88 > WIDTH / 2
    if (kerb) cues.rumble = clamp((v - 5) / 50, 0, 1)
    const nextGear = gearAt(v)
    if (phase === 'timed' && nextGear < gear && v > 18) cues.flash = 1
    gear = nextGear
    // Count only fast, unbraked metres so slow corners don't queue a burst on exit.
    if (!brake && !run.sliding && v > 46) metresToSpark -= v * DT
    elapsed += DT
    const strike = kerb && !onKerb && v > 32 && elapsed > 1.25
    if (!brake && !run.sliding && (metresToSpark <= 0 || strike)) {
      const choices = patterns.filter((p) => p !== pattern)
      pattern = choices[Math.floor(random() * choices.length)]
      metresToSpark = 145 + random() * 195
      elapsed = 0
      bias = kerb ? Math.sign(offset) : (random() - 0.5) * 0.5
    }
    onKerb = kerb
    const gap = pattern?.skip && elapsed > 0.07 && elapsed < 0.2
    if (pattern && elapsed < pattern.duration && !gap) {
      cues.scrape = 0.4 + pattern.count * 0.2
      for (let i = 0; i < pattern.count; i++) {
        const edge = pattern.split ? 2 * i - 1 : 0
        const side = 0.45 * bias + 0.4 * edge + (random() - 0.5) * 0.4
        const lag = v * (0.27 + random() * 0.62)
        const spread = 7 * bias + edge * pattern.split + (2 * random() - 1) * pattern.spread
        sparks.push({
          x: x - c * 2.25 - s * side,
          y: y - s * 2.25 + c * side,
          vx: c * (v - lag) - s * spread,
          vy: s * (v - lag) + c * spread,
          angle: a - Math.atan2(spread, lag),
          spin: random() - 0.5,
          size: pattern.length * (0.8 + random() * 0.068 * lag),
          width: pattern.width,
          age: 0,
          life: pattern.life * (0.55 + random() * 0.45),
        })
      }
    }

    // Water fans out from the rear wheels and hangs in the air behind the car.
    // The spray follows momentum even when the car rotates sideways.
    if (wetness) {
      const force = clamp((v - 4) / 55, 0, 1)
      if (!force) return
      const heading = a - (run.slip || 0)
      const forward = Math.cos(heading),
        lateral = Math.sin(heading)
      for (const side of [-1, 1]) {
        if (run.lost?.has(side > 0 ? 'rearLeft' : 'rearRight')) continue
        const spread = side * (1 + force * (2 + 6 * random()))
        const carry = v * (0.08 + 0.22 * random())
        spray.push({
          x: x - c * 1.98 - s * side * 0.88,
          y: y - s * 1.98 + c * side * 0.88,
          vx: forward * carry - lateral * spread,
          vy: lateral * carry + forward * spread,
          angle: heading - side * (0.1 + random() * 0.35),
          spin: random() - 0.5,
          size: (2 + 4 * random()) * force * wetness,
          opacity: (0.24 + random() * 0.46) * wetness * force,
          age: 0,
          life: (0.18 + 0.36 * wetness) * (0.5 + 0.5 * random()),
        })
      }
      return
    }

    // Digital brakes: require a sustained press at speed. The unloaded
    // inside front tyre locks more readily when braking into a turn.
    braking = brake && !run.sliding && v > 24 ? braking + 1 : 0
    if (!braking) previousAxle = null
    if (braking < 14 || braking % 2 !== 0) return
    const axle = { x: x + c * 1.68, y: y + s * 1.68, c, s }
    const prev = previousAxle
    previousAxle = axle
    if (!prev) return
    const intensity = clamp((v - 24) / 20, 0, 1)
    for (const side of [-1, 1]) {
      // Join actual contact patches so the rubber follows the car through a bend.
      const tx = axle.x - s * side * 0.88
      const ty = axle.y + c * side * 0.88
      const dx = tx - (prev.x - prev.s * side * 0.88)
      const dy = ty - (prev.y + prev.c * side * 0.88)
      const load = intensity * (0.42 + side * steer * 0.28)
      rubber(tx, ty, dx, dy, load * 1.35)
      const drift = side * (0.5 + random() * 2)
      const carry = v * (0.08 + random() * 0.16)
      smoke.push({
        x: tx,
        y: ty,
        vx: c * carry - s * drift,
        vy: s * carry + c * drift,
        angle: random() * Math.PI * 2,
        spin: random() * 4 - 2,
        size: 3 + random() * 2,
        opacity: load * (0.75 + random() * 0.5),
        age: 0,
        life: 0.62 + random() * 0.32,
      })
    }
  }
  return { sparks, spray, smoke, skids, ruts, debris, cues, reset, step, advance }
}
