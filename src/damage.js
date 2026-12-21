import { angleDiff, clamp, DT } from './race.js'

// Car-local metres, +x towards the nose, +y to the driver's left. The same
// bounds cut the selected livery out of the chassis and position the loose part.
export const wheels = [
  { id: 'frontLeft', x: 1.71, y: 0.835 },
  { id: 'frontRight', x: 1.71, y: -0.835 },
  { id: 'rearLeft', x: -1.76, y: 0.835 },
  { id: 'rearRight', x: -1.76, y: -0.835 },
].map((wheel) => ({ ...wheel, width: 0.76, height: 0.45, tyre: true }))

export const parts = [
  ...wheels,
  { id: 'frontWing', x: 2.47, y: 0, width: 0.76, height: 2.12 },
  { id: 'rearWing', x: -2.48, y: 0, width: 0.88, height: 1.18 },
]

function launch(r, shape, x, y, angle, vx, vy, up, spin) {
  r.wreckage ??= []
  r.wreckage.push({ ...shape, x, y, angle, vx, vy, spin, z: 0.35, vz: up, roll: 0, resting: false })
}

// Use the normal component of the impact, not the speedometer. Glancing
// scrapes shed chips, direct hits break the wing and then the loaded suspension.
export function damageCar(r, normal, speed, arm, soft = false) {
  const end = arm < 0 ? -1 : 1
  const side = Math.sin(normal - r.a)
  const headOn = Math.abs(side) < 0.32
  const c = Math.cos(r.a),
    s = Math.sin(r.a)
  const nx = Math.cos(normal),
    ny = Math.sin(normal)
  const carry = Math.sin(r.a - r.slip - normal) * r.v
  for (const part of parts) {
    if (r.lost?.has(part.id)) continue
    const sameEnd = part.x * end > 0
    const nearSide = part.y * side > 0
    if (part.tyre) {
      if (soft) continue
      if (headOn) {
        if (!sameEnd || speed < 28) continue
      } else {
        if (!nearSide || speed < 12) continue
        if (!sameEnd && !(Math.abs(side) > 0.88 && speed > 23)) continue
      }
    } else if (!sameEnd || speed < (soft ? 38 : 7) || (!soft && Math.abs(side) > 0.97 && speed < 21))
      continue
    r.lost ??= new Set()
    r.lost.add(part.id)
    if (part.tyre) r.brokenSuspension = true
    const kick = Math.min(16, 3 + speed * (part.tyre ? 0.32 : 0.21))
    const across = clamp(carry * 0.42, -18, 18) + (part.tyre ? end * Math.sign(part.y) * 6 : -end * 3)
    launch(
      r,
      part,
      r.x + c * part.x - s * part.y,
      r.y + s * part.x + c * part.y,
      r.a,
      -nx * kick - ny * across,
      -ny * kick + nx * across,
      Math.min(7, 2 + speed * 0.15),
      end * (part.tyre ? 4 : -11),
    )
  }
}

export function breakMarker(r, item, pose) {
  const board = Boolean(item.distance)
  const count = board && r.v < 14 ? 1 : 3
  const heading = r.a - r.slip
  for (let i = 0; i < count; i++) {
    const index = i - (count - 1) / 2
    const direction = heading + index * 0.63
    const speed = Math.min(17, r.v * (0.25 + 0.06 * i))
    const shape = board
      ? { board: item.distance, slice: i, count, width: 3.6 / count, height: 1.98 }
      : { bollard: true, width: 0.85, height: 0.85 }
    const along = board ? 0 : index * 1.72
    const across = board ? -index * shape.width : 0
    launch(
      r,
      shape,
      pose.x + Math.cos(pose.a) * along - Math.sin(pose.a) * across,
      pose.y + Math.sin(pose.a) * along + Math.cos(pose.a) * across,
      pose.a - Math.PI / 2,
      Math.cos(direction) * speed,
      Math.sin(direction) * speed,
      Math.min(6, r.v * 0.12) * (1 - 0.18 * i),
      (i % 2 ? -1 : 1) * (7 + i * 3),
    )
  }
  if (board) damageCar(r, heading, r.v, Math.cos(r.slip), true)
}

// Separate vertical flight, rebound and ground drag. Wheels roll farther than
// carbon panels. All fragments settle in place and stay until the next start.
export function advanceParts(r, dt) {
  if (!r?.wreckage) return false
  while (dt > DT) {
    stepParts(r.wreckage, DT)
    dt -= DT
  }
  return stepParts(r.wreckage, dt)
}
function stepParts(pieces, dt) {
  let moving = false
  for (const p of pieces) {
    if (p.resting) continue
    moving = true
    p.x += dt * p.vx
    p.y += dt * p.vy
    p.angle += dt * p.spin
    p.vz -= dt * 15
    p.z += dt * p.vz
    if (p.z <= 0) {
      p.z = 0
      p.vz = p.vz < -1.6 ? -p.vz * (p.tyre ? 0.48 : 0.24) : 0
    }
    const drag = Math.exp(-dt * (p.z > 0 ? 0.86 : p.tyre ? 2.8 : 5))
    p.vx *= drag
    p.vy *= drag
    p.spin *= drag
    if (p.z > 0) p.roll += dt * (p.tyre ? 7 : 12)
    else p.roll = angleDiff(p.roll, 0) * Math.exp(-dt * 12)
    if (!p.z && !p.vz && Math.hypot(p.vx, p.vy) < 0.2 && Math.abs(p.spin) < 0.2) {
      p.roll = 0
      p.resting = true
    }
  }
  return moving
}
