import test from 'node:test'
import assert from 'node:assert/strict'
import { circuit, newRun, tick, verify, MAX_STEPS } from '../src/race.js'
import { drive } from './driver.js'

const track = circuit('ADR638')

test('a shared seed reproduces the same circuit', () => {
  assert.deepEqual(track, circuit(track.seed))
  assert.notEqual(track.length, circuit('TURBO7').length)
})
test('run-up ignores steering and braking and only starts timing at the line', () => {
  const r = newRun(track)
  while (r.phase === 'runup') {
    assert.equal(r.ms, 0)
    assert.ok(r.x < 0)
    tick(track, r, 6)
  }
  assert.equal(r.phase, 'timed')
  assert.ok(r.x >= 0 && r.x < 0.6)
  assert.ok(r.v > 50)
  assert.equal(r.y, 0)
  assert.ok(r.ms < 9)
})
test('the last tyre may touch the white line, but four wheels out deletes the time', () => {
  for (const side of [-1, 1]) {
    const r = newRun(track)
    while (r.phase === 'runup') tick(track, r, 1)
    r.y = side * 9.02
    tick(track, r, 1)
    assert.equal(r.phase, 'timed')
    r.y = side * 9.04
    tick(track, r, 1)
    assert.equal(r.phase, 'invalid')
  }
})
test('generated tracks can be driven through all three sectors, and replay accurately', () => {
  for (let i = 0; i < 100; i++) {
    const c = circuit('SEED' + String(i).padStart(2, '0'))
    const { run, inputs } = drive(c)
    assert.equal(run.phase, 'finish', c.seed)
    assert.ok(run.sectors[0] < run.sectors[1] && run.sectors[1] < run.sectors[2])
    assert.equal(verify(c, inputs), run.ms)
  }
})
test('invalid, incomplete, forged and overlong attempts are rejected', () => {
  for (const inputs of [
    [],
    [[1, 500]],
    [[1, MAX_STEPS]],
    [[1, MAX_STEPS + 1]],
    [[123, 1]],
    [[1, 0.5]],
    null,
    { ms: 1 },
  ]) {
    assert.equal(verify(track, inputs), null)
  }
})
