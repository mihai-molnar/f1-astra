import { clamp, DT, WIDTH } from './race.js'

// Step alongside the car so a slow frame still leaves a continuous trail.
// Particles stay in world space as the car steers and the camera rotates.
export function carEffects(random = Math.random) {
  const sparks = [],
    smoke = []
  const trails = [sparks, smoke]
  let cooldown, burst, braking, onKerb

  function reset() {
    sparks.length = smoke.length = 0
    cooldown = 0.65 + random() * 0.65
    burst = braking = 0
    onKerb = false
  }
  reset()

  function advance(dt) {
    for (const trail of trails) {
      let count = 0
      for (const p of trail) {
        p.age += dt
        if (p.age >= p.life) continue
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.angle += p.spin * dt
        trail[count++] = p
      }
      trail.length = count
    }
  }

  function step(run, mask) {
    advance(DT)
    const { x, y, a, v, steer, offset, phase } = run
    if (phase !== 'timed' && phase !== 'runup') return
    const c = Math.cos(a),
      s = Math.sin(a)
    const brake = phase === 'timed' && mask & 2
    const kerb = Math.abs(offset) + 0.88 > WIDTH / 2
    cooldown -= DT
    if (!brake && ((v > 46 && cooldown <= 0) || (kerb && !onKerb && v > 32 && cooldown < 1))) {
      burst = 0.17 + random() * 0.14
      cooldown = 3 + random() * 4
    }
    onKerb = kerb
    if (burst > 0) {
      burst -= DT
      for (let i = 0; i < 2; i++) {
        const side = (random() - 0.5) * 0.85
        const lag = v * (0.27 + random() * 0.62)
        const spread = (random() - 0.5) * 20
        sparks.push({
          x: x - c * 2.25 - s * side,
          y: y - s * 2.25 + c * side,
          vx: c * (v - lag) - s * spread,
          vy: s * (v - lag) + c * spread,
          angle: a - Math.atan2(spread, lag),
          spin: random() - 0.5,
          size: 0.6 + random() * 0.055 * lag,
          age: 0,
          life: 0.12 + random() * 0.24,
        })
      }
    }

    // Digital brakes: require a sustained press at speed. The unloaded
    // inside front tyre locks more readily when braking into a turn.
    braking = brake && v > 24 ? braking + 1 : 0
    if (braking < 16 || braking % 2 !== 0) return
    const intensity = clamp((v - 24) / 20, 0, 1)
    for (const side of [-1, 1]) {
      const drift = side * (0.5 + random() * 2)
      const carry = v * (0.08 + random() * 0.16)
      smoke.push({
        x: x + c * 1.68 - s * side * 0.88,
        y: y + s * 1.68 + c * side * 0.88,
        vx: c * carry - s * drift,
        vy: s * carry + c * drift,
        angle: random() * Math.PI * 2,
        spin: random() * 4 - 2,
        size: 3 + random() * 2,
        opacity: intensity * (0.42 + side * steer * 0.28) * (0.75 + random() * 0.5),
        age: 0,
        life: 0.62 + random() * 0.32,
      })
    }
  }
  return { sparks, smoke, reset, step, advance }
}
