import { angleDiff, clamp, DT, locate, mod, moveCar } from './race.js'
import { advanceParts, breakMarker, damageCar, wheels } from './damage.js'
import { RAIL_OFFSET, RAIL_WIDTH, GRAVEL_START, atDistance } from './trackside.js'

// Three overlapping discs cover the nose, cockpit and tail. Sample the same
// tapered ribbon as the renderer, including the normal of a sloping barrier.
function contact(track, runoff, r) {
  const { pts } = track
  let hit
  for (const arm of [-1.85, 0, 1.85]) {
    const x = r.x + arm * Math.cos(r.a),
      y = r.y + arm * Math.sin(r.a)
    const { index, t, d } = locate(track, r.index, x, y, 9)
    const side = Math.sign(d) || 1
    const widths = runoff[side]
    const next = (index + 1) % pts.length
    const slope = widths[next] - widths[index]
    const wall = RAIL_OFFSET - RAIL_WIDTH / 2 + widths[index] + slope * t
    const p = pts[index]
    const a = p.a + t * angleDiff(pts[next].a, p.a)
    const normal = a + (side * Math.PI) / 2 + Math.atan2(side * slope, p.len)
    const depth = 1 + (Math.abs(d) - wall) * Math.cos(normal - a - (side * Math.PI) / 2)
    if (depth > 0 && (!hit || depth > hit.depth)) hit = { x, y, arm, depth, normal }
  }
  return hit
}

function collide(r, hit) {
  const { normal, depth, arm } = hit
  const nx = Math.cos(normal),
    ny = Math.sin(normal)
  r.x -= depth * nx
  r.y -= depth * ny
  const angle = r.a - r.slip - normal
  const closing = Math.cos(angle) * r.v
  if (closing <= 0) return
  // Crush absorbs most of the normal impulse. A glancing impact retains
  // tangential motion, and a nose hit rotates the car away from the rail.
  damageCar(r, normal, closing, arm)
  const tangent = Math.sin(angle) * r.v * (1 - (0.52 * closing) / r.v)
  const rebound = -0.16 * closing
  r.v = Math.hypot(rebound, tangent)
  r.slip = angleDiff(r.a, normal + Math.atan2(tangent, rebound))
  r.spin = clamp(r.spin * 0.6 - arm * Math.sin(normal - r.a) * closing * 0.075, -4, 4)
  r.sliding = r.crashed = true
  if (closing > 1) {
    r.impact = { x: hit.x + nx * (1 - depth), y: hit.y + ny * (1 - depth), normal, speed: closing }
    r.dents ??= []
    if (closing > 4 && r.dents.length < 8) r.dents.push(r.impact)
  }
}

// The faces of distance boards scale for legibility. Their posts stay fixed
// at the verge, as do the three bollards on each apex strip.
function hitPosts(track, scenery, r) {
  r.struck ??= new Set()
  function check(item, s, offset, length) {
    if (r.struck.has(item)) return
    const along = mod(r.progress - s + track.length / 2, track.length) - track.length / 2
    if (Math.abs(along) > length + 2.8) return
    const angle = r.a - track.pts[r.index].a
    const across = Math.abs(r.offset - offset)
    if (
      across > 1.25 + 1.7 * Math.abs(Math.sin(angle)) ||
      Math.abs(along) > length + 1 + 1.7 * Math.abs(Math.cos(angle))
    )
      return
    r.struck.add(item)
    breakMarker(r, item, atDistance(track, s, offset))
    r.v *= 0.96
    r.postHit = true
  }
  for (const board of scenery.boards) check(board, board.s, board.side * 11.4, 0.5)
  for (const bend of scenery.bends) check(bend, bend.apex, -bend.side * 10.1, 2)
}

function gravelContact(track, scenery, r) {
  r.onGravel = 0
  if (Math.abs(r.offset) < GRAVEL_START - 2) return 0
  const c = Math.cos(r.a),
    s = Math.sin(r.a)
  let count = 0
  for (const [i, w] of wheels.entries()) {
    if (r.lost?.has(w.id)) continue
    const { index, d } = locate(track, r.index, r.x + c * w.x - s * w.y, r.y + s * w.x + c * w.y, 9)
    if (Math.abs(d) < GRAVEL_START || scenery.runoff[Math.sign(d)][index] === 0) continue
    r.onGravel |= 1 << i
    count++
  }
  return count
}

// Only the client runs these steps. The lap is already invalid and its clock,
// controls and sector crossings stay frozen for the entire aftermath.
export function driveOff(track, scenery, r, keys) {
  if (!r.runoff) return
  r.impact = null
  r.postHit = false
  advanceParts(r, DT)
  moveCar(track, r, keys)
  const distance = Math.abs(r.offset)
  const count = gravelContact(track, scenery, r)
  r.gravel = count > 0
  const drag =
    (r.brokenSuspension ? 6 : 0) + (distance > 11 ? 7 : 0) + (count / 4) * (12 + 0.009 * r.v ** 2)
  r.v = Math.max(0, r.v - drag * DT)
  hitPosts(track, scenery, r)
  const hit = contact(track, scenery.runoff, r)
  if (hit) collide(r, hit)
  r.runoff--
}
