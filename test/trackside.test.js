import test from 'node:test'
import assert from 'node:assert/strict'
import { circuit, mod } from '../src/race.js'
import { atDistance, trackside } from '../src/trackside.js'

test('the first countdown wraps across the timing line and matches the same seed', () => {
  const track = circuit('ADR638')
  const layout = trackside(track)
  assert.deepEqual(layout, trackside(circuit(track.seed)))
  assert.deepEqual(
    layout.boards.slice(0, 4).map((b) => b.distance),
    [200, 150, 100, 50],
  )
  assert.ok(layout.boards[0].s > track.length - 100)
  assert.ok(Math.abs(atDistance(track, -12).x + 12) < 1e-6)
})
test('distance markers measure to turn-in and use only the available approach', () => {
  for (let i = 0; i < 100; i++) {
    const track = circuit('TST' + String(i).padStart(3, '0'))
    const { boards, bends, landmarks, runoff } = trackside(track)
    assert.ok(boards.length >= 4)
    for (const [index, b] of bends.entries()) {
      const signs = boards.filter((p) => p.entry === b.start)
      assert.deepEqual(
        signs.map((p) => p.distance),
        [200, 150, 100, 50].slice(4 - signs.length),
      )
      for (const p of signs) {
        assert.ok(Math.abs(mod(b.start - p.s, track.length) - p.distance) < 1e-6)
        assert.ok(p.distance < mod(b.start - bends.at(index - 1).apex, track.length))
        assert.equal(p.side, b.side)
      }
    }
    assert.ok(landmarks.length)
    for (const p of landmarks)
      assert.ok(track.pts.every((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 > 27 ** 2))
    for (const widths of Object.values(runoff)) assert.ok(widths.every((n) => n >= 0 && n <= 11))
  }
})
