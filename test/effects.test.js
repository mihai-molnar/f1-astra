import test from 'node:test'
import assert from 'node:assert/strict'
import { carEffects } from '../src/effects.js'

const car = Object.freeze({ x: 0, y: 0, a: 0, steer: 0, v: 60, offset: 0, phase: 'timed' })

function steps(effects, run, mask, count) {
  for (let i = 0; i < count; i++) effects.step(run, mask)
}

test('sparks come from behind the car in separate bursts at speed or on kerb entry', () => {
  const effects = carEffects(() => 0.5)
  steps(effects, car, 1, 120)
  assert.ok(effects.sparks.length > 0)
  assert.ok(effects.sparks.every((p) => p.x < 0 && p.vx < car.v))
  steps(effects, car, 1, 120)
  assert.equal(effects.sparks.length, 0)
  steps(effects, { ...car, v: 40 }, 1, 600)
  assert.equal(effects.sparks.length, 0)
  effects.step({ ...car, v: 40, offset: 7.6 }, 1)
  assert.ok(effects.sparks.length > 0)
  effects.reset()
  assert.equal(effects.sparks.length, 0)
})

test('the four scrapes produce a fan, a narrow streak, split trails and a double hit', () => {
  function scrape(roll) {
    const effects = carEffects(() => roll)
    effects.step({ ...car, offset: 7.6 }, 1)
    return effects
  }
  const fan = scrape(0.1)
  const streak = scrape(0.3)
  const split = scrape(0.5)
  const double = scrape(0.9)
  assert.ok(fan.sparks.length > streak.sparks.length)
  assert.ok(streak.sparks[0].size > fan.sparks[0].size)
  assert.equal(split.sparks.length, 2)
  assert.ok(split.sparks[0].vy < 0 && split.sparks[1].vy > 0)
  assert.ok(double.sparks.length)
  assert.ok(double.cues.scrape > 0)
  steps(double, car, 1, 15)
  assert.ok(double.sparks.every((p) => p.age > 0))
  assert.equal(double.cues.scrape, 0)
  steps(double, car, 1, 15)
  assert.ok(double.sparks.some((p) => p.age === 0))
  assert.ok(double.cues.scrape > 0)
})

test('consecutive bursts and immediate retries avoid the previous pattern even with identical rolls', () => {
  const effects = carEffects(() => 0)
  function nextBurst() {
    for (let i = 0; i < 720; i++) {
      effects.step(car, 1)
      if (effects.sparks.length) return effects.sparks.length
    }
    assert.fail('No sparks on a fast straight')
  }
  const first = nextBurst()
  steps(effects, car, 1, 120)
  const second = nextBurst()
  assert.notEqual(first, second)
  effects.reset()
  assert.notEqual(nextBurst(), second)
})

test('slow driving and braking do not consume the random distance to the next scrape', () => {
  const early = carEffects(() => 0.1)
  const late = carEffects(() => 0.9)
  for (const effects of [early, late]) {
    steps(effects, { ...car, v: 40 }, 1, 240)
    steps(effects, car, 2, 240)
    steps(effects, car, 1, 80)
  }
  assert.ok(early.sparks.length)
  assert.equal(late.sparks.length, 0)
  steps(late, car, 1, 80)
  assert.ok(late.sparks.length)
})

test('kerb scrapes favour the contacted side and cannot retrigger on every bump', () => {
  for (const side of [-1, 1]) {
    const effects = carEffects(() => 0.3)
    const kerb = { ...car, offset: side * 7.6, v: 40 }
    effects.step(kerb, 1)
    assert.ok(effects.sparks[0].y * side > 0)
    assert.ok(effects.sparks[0].vy * side > 0)
    steps(effects, car, 1, 100)
    effects.step(kerb, 1)
    assert.equal(effects.sparks.length, 0)
    steps(effects, car, 1, 60)
    effects.step(kerb, 1)
    assert.ok(effects.sparks.length)
  }
})

test('slow braking, quick taps and the rolling start do not produce lockup smoke', () => {
  const effects = carEffects()
  steps(effects, { ...car, phase: 'runup' }, 2, 60)
  steps(effects, { ...car, v: 15 }, 2, 60)
  steps(effects, car, 2, 12)
  effects.step(car, 0)
  steps(effects, car, 2, 12)
  assert.equal(effects.smoke.length, 0)
  assert.equal(effects.skids.length, 0)
})

test('rubber connects front tyre positions, stays on the road and breaks on brake release', () => {
  const effects = carEffects()
  function lockup(x) {
    for (let i = 0; i < 16; i++) effects.step({ ...car, x: x + i / 2, steer: 1 }, 2)
  }
  lockup(0)
  const [outside, inside] = effects.skids
  assert.equal(inside.size, 1)
  assert.equal(inside.x, 7 + 1.68)
  assert.equal(inside.y, 0.88)
  assert.equal(outside.y, -0.88)
  assert.ok(inside.opacity > outside.opacity)
  effects.step(car, 0)
  lockup(80)
  assert.equal(effects.skids.length, 4)
  assert.ok(effects.skids.every((mark) => mark.size <= 1.01))
  effects.advance(1)
  assert.equal(inside.x, 7 + 1.68)
  assert.equal(effects.skids.length, 4)
  effects.advance(1)
  assert.equal(effects.skids.length, 0)
})

test('downshifts flash briefly, while upshifts and retries do not', () => {
  const effects = carEffects()
  effects.step(car, 1)
  effects.step({ ...car, v: 56 }, 2)
  assert.equal(effects.cues.flash, 1)
  steps(effects, { ...car, v: 56 }, 2, 16)
  assert.equal(effects.cues.flash, 0)
  effects.step(car, 1)
  assert.equal(effects.cues.flash, 0)
  effects.reset()
  effects.step({ ...car, v: 40 }, 1)
  assert.equal(effects.cues.flash, 0)
  assert.equal(effects.skids.length, 0)
})

test('kerb rumble follows speed, decays on exit and resets with the other cues', () => {
  const effects = carEffects()
  const kerb = { ...car, offset: -7.6 }
  effects.step({ ...kerb, v: 20 }, 1)
  const low = effects.cues.rumble
  effects.step(kerb, 1)
  assert.ok(low > 0 && effects.cues.rumble > low)
  steps(effects, car, 1, 12)
  assert.equal(effects.cues.rumble, 0)
  effects.step({ ...kerb, v: 40 }, 1)
  assert.ok(effects.cues.rumble > 0 && effects.cues.scrape > 0 && effects.cues.flash > 0)
  effects.reset()
  assert.ok(Object.values(effects.cues).every((level) => level === 0))
})

test('hard braking smokes both front wheels, favouring the inside tyre, then fades', () => {
  const effects = carEffects(() => 0.5)
  steps(effects, { ...car, steer: 1 }, 2, 16)
  const [outside, inside] = effects.smoke
  assert.ok(outside.y < 0 && inside.y > 0)
  assert.ok(outside.x > 0 && inside.x > 0)
  assert.ok(inside.opacity > outside.opacity)
  steps(effects, car, 0, 10)
  assert.equal(effects.smoke.length, 2)
  effects.advance(1)
  assert.equal(effects.smoke.length, 0)
  steps(effects, car, 2, 60)
  effects.reset()
  effects.step(car, 2)
  assert.equal(effects.smoke.length, 0)
})

test('wet tyres throw two trails of spray at speed instead of dry braking smoke', () => {
  const light = carEffects(() => 0.5, 0.55)
  const heavy = carEffects(() => 0.5, 1)
  for (const effects of [light, heavy]) {
    effects.step({ ...car, v: 0 }, 1)
    assert.equal(effects.spray.length, 0)
    effects.step(car, 1)
    const [left, right] = effects.spray
    assert.ok(left.x < car.x && right.x < car.x)
    assert.ok(left.vy < 0 && right.vy > 0)
    steps(effects, car, 2, 25)
    assert.equal(effects.smoke.length, 0)
    assert.equal(effects.skids.length, 0)
  }
  assert.ok(heavy.spray[0].opacity > light.spray[0].opacity)
  heavy.advance(1)
  light.reset()
  assert.equal(heavy.spray.length, 0)
  assert.equal(light.spray.length, 0)
})
