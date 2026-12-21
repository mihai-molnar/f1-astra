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

test('rain leaves the layout intact and progressively reduces traction, braking and cornering grip', () => {
  const rain = circuit(track.seed, 'rain')
  const heavy = circuit(track.seed, 'heavy-rain')
  assert.deepEqual(heavy.pts, track.pts)
  assert.deepEqual(rain.turns, track.turns)
  function sample(c, mask) {
    const run = newRun(c)
    while (run.phase === 'runup') tick(c, run, 0)
    run.v = 50
    for (let i = 0; i < 30; i++) tick(c, run, mask)
    return run
  }
  assert.ok(sample(track, 1).v > sample(rain, 1).v)
  assert.ok(sample(rain, 1).v > sample(heavy, 1).v)
  assert.ok(sample(track, 2).v < sample(rain, 2).v)
  assert.ok(sample(rain, 2).v < sample(heavy, 2).v)
  assert.ok(sample(track, 4).y > sample(rain, 4).y)
  assert.ok(sample(rain, 4).y > sample(heavy, 4).y)
  assert.equal(sample(track, 4).slip, 0)
  assert.ok(sample(heavy, 4).slip > 0)
})

test('the wet braking guide produces repeatable laps under both rain settings', () => {
  const dry = drive(track)
  let previous = dry.run.ms
  for (const weather of ['rain', 'heavy-rain']) {
    const wet = circuit(track.seed, weather)
    const { run, inputs } = drive(wet)
    assert.equal(run.phase, 'finish')
    assert.ok(run.ms > previous)
    assert.equal(verify(wet, inputs), run.ms)
    assert.equal(verify(wet, dry.inputs), null)
    previous = run.ms
  }
})
