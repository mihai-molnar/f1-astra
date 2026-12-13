import { tick, newRun, angleDiff } from '../src/race.js'
import { speedGuide } from '../src/guide.js'

// A simple controller for exercising the same input path as the keyboard.
export function drive(track, pace = 1) {
  const run = newRun(track),
    limits = speedGuide(track),
    inputs = []
  const { pts } = track
  while (run.phase === 'timed' || run.phase === 'runup') {
    const target = pts[(run.index + Math.round(6 + run.v * 0.2)) % pts.length]
    const direction = Math.atan2(target.y - run.y, target.x - run.x)
    const error = angleDiff(direction, run.a + run.steer * 0.075)
    let mask = error > 0.02 ? 4 : error < -0.02 ? 8 : 0
    const limit = limits[(run.index + 7) % pts.length] * pace
    mask |= run.v > limit ? 2 : 1
    let count = 0
    while (count < 6 && (run.phase === 'timed' || run.phase === 'runup')) {
      tick(track, run, mask)
      count++
    }
    inputs.push([mask, count])
  }
  return { run, inputs }
}
