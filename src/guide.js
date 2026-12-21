import { angleDiff, mod } from './race.js'

// Estimate a conservative speed for each bend, then work backwards from
// the apex to find the point at which to start braking.
export function speedGuide({ pts, surface }) {
  const n = pts.length
  const limits = pts.map((p, i) => {
    const a = pts[mod(i - 5, n)],
      b = pts[(i + 5) % n]
    const curvature = Math.abs(angleDiff(b.a, a.a)) / Math.hypot(b.x - a.x, b.y - a.y)
    return Math.min(90, Math.sqrt((43 * surface.grip) / curvature))
  })
  for (let i = 2 * n - 1; i >= 0; i--) {
    const j = i % n
    limits[j] = Math.min(
      limits[j],
      Math.sqrt(limits[(j + 1) % n] ** 2 + 2 * 22 * surface.braking * pts[j].len),
    )
  }
  return limits
}
