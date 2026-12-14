// Lay out the route and corner labels once, in the SVG's 220 × 150 viewBox.
export function minimap({ pts, turns }) {
  const xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y)
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = Math.min(...ys),
    ymax = Math.max(...ys)
  const scale = Math.min(172 / (xmax - xmin), 106 / (ymax - ymin))
  const mx = (x) => 110 + (x - (xmin + xmax) / 2) * scale,
    my = (y) => 75 - (y - (ymin + ymax) / 2) * scale
  const route = pts.filter((_, i) => !(i % 5)).map((p) => ({ x: mx(p.x), y: my(p.y) }))
  const path = 'M' + route.map((p) => p.x + ',' + p.y).join('L') + 'Z'
  const corners = []
  for (const { start, end, delta } of turns) {
    const apex = pts[Math.round((start + end) / 2)]
    // Prefer the outside of each bend. Try the other side or slide around
    // the apex when a nearby section of track or another label is in the way.
    const normal = (Math.sign(delta) * Math.PI) / 2 - apex.a
    let best,
      lowest = Infinity
    for (const radius of [14, 18]) {
      for (const angle of [0, 0.35, -0.35, Math.PI, Math.PI + 0.35, Math.PI - 0.35, 0.7, -0.7]) {
        const x = mx(apex.x) + radius * Math.cos(normal + angle)
        const y = my(apex.y) + radius * Math.sin(normal + angle)
        if (x < 10 || x > 210 || y < 8 || y > 142) continue
        const distance = (p) => Math.hypot(x - p.x, y - p.y)
        const roadGap = Math.min(...route.map(distance))
        const labelGap = Math.min(...corners.map(distance))
        const penalty = 2 * Math.max(0, 13 - roadGap) + Math.max(0, 20 - labelGap)
        if (penalty < lowest) {
          best = { x, y }
          lowest = penalty
          if (!penalty) break
        }
      }
      if (!lowest) break
    }
    corners.push(best)
  }
  return { path, corners, mx, my }
}
