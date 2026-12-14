import test from 'node:test'
import assert from 'node:assert/strict'
import { circuit } from '../src/race.js'
import { minimap } from '../src/minimap.js'

test('minimap labels follow lap order and leave room for the route and adjacent numbers', () => {
  for (const seed of ['ADR638', 'TST079', 'TST643', 'TST693', 'TST703', 'TST731', 'TST896']) {
    const track = circuit(seed)
    const { mx, my, corners } = minimap(track)
    assert.equal(corners.length, track.turns.length)
    for (const [i, { x, y }] of corners.entries()) {
      const { start, end } = track.turns[i]
      const apex = track.pts[Math.round((start + end) / 2)]
      assert.ok(Math.hypot(x - mx(apex.x), y - my(apex.y)) < 19)
      assert.ok(x >= 10 && x <= 210 && y >= 8 && y <= 142)
      assert.ok(track.pts.every((p) => Math.hypot(x - mx(p.x), y - my(p.y)) > 11))
      assert.ok(corners.slice(0, i).every((p) => Math.hypot(x - p.x, y - p.y) > 17))
    }
  }
})
