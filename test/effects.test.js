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

test('slow braking, quick taps and the rolling start do not produce lockup smoke', () => {
  const effects = carEffects()
  steps(effects, { ...car, phase: 'runup' }, 2, 60)
  steps(effects, { ...car, v: 15 }, 2, 60)
  steps(effects, car, 2, 12)
  effects.step(car, 0)
  steps(effects, car, 2, 12)
  assert.equal(effects.smoke.length, 0)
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
