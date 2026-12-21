import test from 'node:test'
import assert from 'node:assert/strict'
import { circuit, newRun, tick, DT, replay } from '../src/race.js'
import { trackside, RAIL_OFFSET, RAIL_WIDTH } from '../src/trackside.js'
import { advanceParts, breakMarker, damageCar } from '../src/damage.js'
import { driveOff } from '../src/runoff.js'
import { carEffects } from '../src/effects.js'

const dry = circuit('ADR638')
const rain = circuit('ADR638', 'rain')
const heavy = circuit('ADR638', 'heavy-rain')

function turnIn(track, speed, turn = 3) {
  const index = track.turns[turn].start
  const { x, y, a, s } = track.pts[index]
  return { ...newRun(track), phase: 'timed', start: 0, index, x, y, a, v: speed, progress: s }
}

function slideAt(track, speed, mask, turn) {
  const run = turnIn(track, speed, turn)
  for (let i = 0; i < 150 && run.phase === 'timed' && !run.sliding; i++) tick(track, run, mask)
  return run
}

test('wet rear grip depends on speed, bend radius, braking and power, not a random spin', () => {
  const wet = slideAt(rain, 40, 9)
  const storm = slideAt(heavy, 40, 9)
  assert.ok(wet.sliding && storm.sliding && storm.step < wet.step)
  assert.deepEqual(storm, slideAt(heavy, 40, 9))
  assert.ok(storm.spin < 0 && slideAt(heavy, 40, 5).spin > 0)
  assert.equal(slideAt(dry, 40, 9).sliding, false)
  assert.equal(slideAt(heavy, 25, 9).sliding, false)
  assert.equal(slideAt(heavy, 40, 9, 0).sliding, false)
  assert.equal(slideAt(rain, 40, 8).sliding, false)
  assert.equal(slideAt(heavy, 40, 1).sliding, false)
  assert.ok(slideAt(heavy, 40, 10).sliding)
})

test('opposite lock can catch an early slide while an uncorrected car rotates across its momentum', () => {
  const run = slideAt(heavy, 40, 9)
  const loose = { ...run }
  const angle = loose.a
  const heading = angle - loose.slip
  for (let i = 0; i < 52; i++) {
    tick(heavy, run, i < 8 ? 9 : 4)
    tick(heavy, loose, 9)
  }
  assert.equal(run.phase, 'timed')
  assert.equal(run.sliding, false)
  assert.ok(Math.abs(run.slip) < 0.12)
  assert.ok(loose.sliding && loose.v < 40)
  assert.ok(Math.abs(loose.a - angle) > 1)
  assert.ok(Math.abs(loose.a - loose.slip - heading) < 0.4)
})

test('off-track timing freezes instantly and runoff drives through gravel into a barrier for 1.8 s', () => {
  const scene = trackside(heavy)
  const r = turnIn(heavy, 50)
  const effects = carEffects(() => 0.5, 1)
  for (let i = 0; i < 200 && r.phase === 'timed'; i++) {
    tick(heavy, r, 9)
    effects.step(r, 9)
  }
  assert.ok(effects.skids.length >= 4 && effects.smoke.length && effects.spray.length)
  assert.ok(effects.cues.skid)
  assert.equal(r.phase, 'invalid')
  const { ms, step, x } = r
  let gravel = false,
    impact = false
  for (let i = 0; i < 1.8 / DT; i++) {
    assert.ok(r.runoff)
    const before = r.v
    driveOff(heavy, scene, r, 9)
    effects.step(r, 9)
    if (r.gravel && r.v > 3) {
      assert.ok(r.v < before)
      gravel = true
    }
    if (r.impact) {
      assert.ok(r.v < before)
      assert.ok(effects.cues.impact && effects.debris.length && effects.sparks.length)
      impact = true
    }
    assert.equal(r.ms, ms)
    assert.equal(r.sectors.length, 0)
    assert.equal(r.phase, 'invalid')
  }
  assert.ok(gravel && impact && r.crashed)
  assert.ok(r.dents?.length)
  assert.ok(effects.ruts.length > 10)
  const rut = effects.ruts[0]
  effects.advance(2)
  assert.equal(effects.ruts[0], rut)
  assert.equal(r.runoff, 0)
  assert.notEqual(r.x, x)
  driveOff(heavy, scene, r, 1)
  assert.equal(r.step, step + 216)
  effects.reset()
  for (const trail of [
    effects.skids,
    effects.sparks,
    effects.smoke,
    effects.debris,
    effects.spray,
    effects.ruts,
  ])
    assert.equal(trail.length, 0)
})

test('the barrier stops the nose on either side at top speed, even at the timing seam', () => {
  const scene = trackside(dry)
  for (const side of [-1, 1]) {
    const r = {
      ...newRun(dry),
      x: 0,
      y: side * 10,
      a: (side * Math.PI) / 2,
      index: 0,
      progress: 0,
      v: 90,
      phase: 'invalid',
      runoff: 216,
    }
    for (let i = 0; i < 12; i++) {
      driveOff(dry, scene, r, 1)
      assert.ok(Math.abs(r.y) + 2.85 <= RAIL_OFFSET - RAIL_WIDTH / 2 + 1e-5)
    }
    assert.ok(r.crashed && r.v < 15)
    assert.deepEqual(r.lost, new Set(['frontLeft', 'frontRight', 'frontWing']))
  }
})

test('a countdown board hit only registers once and a retry restores the board', () => {
  const scene = trackside(dry)
  const p = scene.boards[1]
  const r = {
    ...newRun(dry),
    x: p.x,
    y: 11 * p.side,
    v: 25,
    index: dry.pts.findIndex((q) => q.s + q.len >= p.s),
    progress: p.s,
    phase: 'invalid',
    runoff: 216,
  }
  driveOff(dry, scene, r, 0)
  assert.ok(r.postHit && r.struck.has(p))
  assert.deepEqual(
    r.wreckage.map((piece) => piece.slice),
    [0, 1, 2],
  )
  driveOff(dry, scene, r, 0)
  assert.equal(r.postHit, false)
  assert.equal(newRun(dry).struck, undefined)
})

test('an excursion cannot become a valid replay even with more steering inputs', () => {
  const r = newRun(heavy)
  while (r.phase === 'runup' || r.phase === 'timed') tick(heavy, r, 5)
  assert.ok(r.runoff)
  assert.equal(
    replay(
      heavy,
      [
        [5, r.step],
        [9, 216],
      ],
      1,
    ),
    null,
  )
})

test('contact angle and closing speed select the damaged end and corner only once', () => {
  const r = newRun(dry)
  damageCar(r, 0, 4, 1.85)
  assert.equal(r.wreckage, undefined)
  damageCar(r, Math.PI, 10, -1.85)
  assert.deepEqual([...r.lost], ['rearWing'])
  damageCar(r, Math.PI / 4, 18, 1.85)
  damageCar(r, Math.PI / 4, 18, 1.85)
  assert.deepEqual(r.lost, new Set(['rearWing', 'frontLeft', 'frontWing']))
  assert.equal(r.wreckage.length, 3)
  const tyre = r.wreckage.find((p) => p.tyre)
  const start = tyre.x
  advanceParts(r, 0.12)
  assert.notEqual(tyre.x, start)
  assert.ok(tyre.z > 0.35)
  for (let i = 0; i < 24; i++) advanceParts(r, 0.25)
  assert.ok(r.wreckage.every((p) => p.resting && p.z === 0))
  assert.equal(advanceParts(r, DT), false)
  const side = newRun(dry)
  damageCar(side, -Math.PI / 2, 17, -1.85)
  assert.deepEqual([...side.lost], ['rearRight'])
})

test('light hits move a board intact, bollards scatter independently', () => {
  const r = { ...newRun(dry), v: 9 }
  const pose = { x: 0, y: 12, a: 0 }
  breakMarker(r, { distance: 100 }, pose)
  assert.equal(r.wreckage.length, 1)
  assert.equal(r.wreckage[0].count, 1)
  breakMarker(r, {}, pose)
  const posts = r.wreckage.filter((p) => p.bollard)
  assert.equal(posts.length, 3)
  assert.equal(new Set(posts.map((p) => p.vy)).size, 3)
  assert.equal(r.lost, undefined)
})

test('attached tyres dig separate ruts and throw airborne stones only in gravel', () => {
  const effects = carEffects(() => 0.25)
  const run = {
    ...newRun(dry),
    phase: 'invalid',
    runoff: 120,
    offset: 16,
    gravel: true,
    onGravel: 15,
    lost: new Set(['frontRight']),
  }
  for (let i = 0; i < 9; i++) {
    run.x += 0.4
    run.step++
    effects.step(run, 0)
  }
  assert.equal(effects.ruts.length, 3 * 8)
  assert.ok(effects.debris.some((p) => p.stone && p.z > 0))
  assert.ok(effects.smoke.some((p) => p.dust))
  effects.step({ ...run, gravel: false, onGravel: 0 }, 0)
  effects.step({ ...run, x: 20 }, 0)
  assert.equal(effects.ruts.length, 3 * 8)
  effects.reset()
  assert.equal(effects.ruts.length, 0)
})
