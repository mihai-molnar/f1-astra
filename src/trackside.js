import { angleDiff, mod, random } from './race.js'

export const RAIL_OFFSET = 14,
  RAIL_WIDTH = 1.15,
  GRAVEL_START = 13.8

// Road distance wraps at the timing line, including on the approach to turn one.
export function atDistance(track, distance, offset = 0) {
  const { pts, length } = track
  const s = mod(distance, length)
  let lo = 0,
    hi = pts.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (pts[mid].s <= s) lo = mid
    else hi = mid
  }
  const p = pts[lo],
    q = pts[hi % pts.length]
  const t = (s - p.s) / p.len,
    a = p.a + t * angleDiff(q.a, p.a)
  return { x: p.x + p.dx * t - Math.sin(a) * offset, y: p.y + p.dy * t + Math.cos(a) * offset, a, s }
}

export function trackside(track) {
  const { pts, length } = track
  const rng = random(track.seed + '-scenery')
  const bends = track.turns
    .map((t, i) => {
      const start = pts[t.start].s,
        end = pts[t.end].s
      return {
        start,
        end,
        apex: (start + end) / 2,
        radius: t.radius,
        side: -Math.sign(t.delta),
        angle: Math.abs(t.delta),
        number: i + 1,
      }
    })
    .filter((b) => b.number === 1 || b.angle > 0.5 || b.radius < 95)
  const boards = [],
    landmarks = []
  const runoff = { 1: new Float32Array(pts.length), '-1': new Float32Array(pts.length) }
  for (const [index, b] of bends.entries()) {
    const previous = bends.at(index - 1)
    // Keep countdowns out of the preceding corner's apex. A gentle exit
    // can still carry a sign when it leads directly into the next bend.
    const clear =
      previous.radius < 105
        ? mod(b.start - previous.end, length) - 5
        : mod(b.start - previous.apex, length) - 12
    for (const distance of [200, 150, 100, 50]) {
      if (distance > clear) continue
      const pose = atDistance(track, b.start - distance)
      boards.push({ ...pose, distance, side: b.side, entry: b.start })
    }
    // A wide, tapered gravel bed on the outside of slow corners.
    if (b.radius < 105 && b.angle > 0.8) {
      const size = Math.min(11, 4 + (105 - b.radius) * 0.1)
      for (let j = 0; j < pts.length; j++) {
        const p = pts[j]
        if (p.s <= b.start || p.s >= b.end) continue
        const t = (p.s - b.start) / (b.end - b.start)
        const extra = size * Math.sin(t * Math.PI) ** 1.4
        const d = (RAIL_OFFSET + extra) * b.side
        const x = p.x - Math.sin(p.a) * d,
          y = p.y + Math.cos(p.a) * d
        // Leave the normal verge intact beside nearby sections of track.
        if (
          pts.some(
            (q, k) =>
              k % 9 === 0 && Math.abs(q.s - p.s) > 45 && (q.x - x) ** 2 + (q.y - y) ** 2 < 18 ** 2,
          )
        )
          continue
        runoff[b.side][j] = extra
      }
    }
  }
  // Limit wall slope where the width has been constrained by an adjacent road.
  for (const widths of Object.values(runoff)) {
    for (let i = 1; i < widths.length; i++) widths[i] = Math.min(widths[i], widths[i - 1] + 0.55)
    for (let i = widths.length - 2; i >= 0; i--) widths[i] = Math.min(widths[i], widths[i + 1] + 0.55)
  }
  const kinds = ['stands', 'crane', 'tents', 'rescue']
  const first = Math.floor(rng() * kinds.length)
  function place(s, side, kind) {
    const width = kind === 'stands' ? 35 : 32
    const p = atDistance(track, s, side * width)
    if (Math.abs(p.x) < 100 && Math.abs(p.y) < 52) return false
    if (
      pts.some(
        (q, i) =>
          i % 5 === 0 &&
          (q.x - p.x) ** 2 + (q.y - p.y) ** 2 <
            (30 + Math.max(0, runoff[1][i] - 8, runoff[-1][i] - 8)) ** 2,
      )
    )
      return false
    if (landmarks.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 35 ** 2)) return false
    landmarks.push({ ...p, kind, side, color: Math.floor(rng() * 4) })
    return true
  }
  for (const [i, b] of bends.entries()) {
    const kind = kinds[(i + first) % kinds.length]
    if (!place(b.start - 28, b.side, kind)) place(b.start - 26, -b.side, kind)
    place(b.apex, b.side, kinds[(i + first + 2) % kinds.length])
    if (mod(b.start - bends.at(i - 1).end, length) > 145) place(b.start - 108, -b.side, 'tents')
  }
  return { boards, bends, runoff, landmarks }
}
