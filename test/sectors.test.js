import { test } from 'node:test'
import assert from 'node:assert/strict'
import { circuit, replay, newRun, tick } from '../src/race.js'
import { durations, splitColor } from '../src/sectors.js'
import { drive } from './driver.js'

test('sector colour compares individual times, with ties not counted as improvements', () => {
  assert.deepEqual(durations([11000, 26500, 41000]), [11000, 15500, 14500])
  assert.equal(splitColor(12000, null, null), 'purple')
  assert.equal(splitColor(11999, 12000, 15000), 'purple')
  assert.equal(splitColor(12000, 12000, 15000), 'green')
  assert.equal(splitColor(13000, 12000, undefined), 'green')
  assert.equal(splitColor(15000, 12000, 15000), 'yellow')
  assert.equal(splitColor(16000, 12000, 15000), 'yellow')
})
test('partial verification only accepts the step crossing the requested sector', () => {
  const track = circuit('ADR638'),
    { run, inputs } = drive(track)
  const r = newRun(track),
    prefix = []
  for (const [mask, count] of inputs)
    for (let step = 0; step < count; step++) {
      const n = r.sectors.length
      tick(track, r, mask)
      prefix.push([mask, 1])
      if (r.sectors.length === n) continue
      assert.deepEqual(replay(track, prefix, n + 1), run.sectors.slice(0, n + 1))
      assert.equal(replay(track, prefix.slice(0, -1), n + 1), null)
      assert.equal(replay(track, [...prefix, [1, 1]], n + 1), null)
      if (n < 2) assert.equal(replay(track, prefix), null)
    }
})
