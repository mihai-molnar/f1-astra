import test from 'node:test'
import assert from 'node:assert/strict'
import { bodyGeometry } from '../src/bodywork.js'
import { wheels } from '../src/damage.js'
import { circuit } from '../src/race.js'
import { lightPositions, storm } from '../src/lighting.js'
import { RAIL_OFFSET, RAIL_WIDTH, trackside } from '../src/trackside.js'
import { asphaltMaterial } from '../src/asphalt.js'

test('floodlights sit beyond the rails and face the road, including at gravel traps', () => {
  const track = circuit('ADR638')
  const { runoff } = trackside(track)
  const lights = lightPositions(track, runoff)
  assert.ok(lights.length > 0 && lights.length % 2 === 0)
  for (const { x, y, a } of lights) {
    const distance = Math.sqrt(Math.min(...track.pts.map((p) => (p.x - x) ** 2 + (p.y - y) ** 2)))
    assert.ok(distance > RAIL_OFFSET + RAIL_WIDTH / 2)
    assert.ok(
      track.pts.some(
        (p) => Math.hypot(p.x - x - Math.sin(a) * distance, p.y - y + Math.cos(a) * distance) < 0.6,
      ),
    )
  }
})

test('lightning uses separated, bounded pulses only in heavy rain with motion enabled', () => {
  for (const weather of ['dry', 'rain', 'heavy-rain']) {
    const pulse = storm({ seed: 'ADR638', weather })
    let last = -Infinity,
      bursts = 0,
      peak = 0
    for (let i = 0; i < 60 * 90; i++) {
      const level = pulse(1 / 60, true)
      assert.ok(level >= 0 && level <= 1)
      if (!level) continue
      if (last !== i - 1) {
        assert.ok(i - last >= 12 * 60)
        bursts++
      }
      last = i
      peak = Math.max(peak, level)
    }
    if (weather === 'heavy-rain') assert.ok(bursts >= 4 && peak > 0.9)
    else assert.equal(bursts, 0)
    for (let i = 0; i < 600; i++) assert.equal(pulse(0.1, false), 0)
    assert.equal(pulse(0.1, true), 0)
  }
})

test('road reflections follow the rain lamp and exhaust independently of heat distortion', () => {
  const road = asphaltMaterial(null, 1, {})
  const { tail, heat } = road
  road.update(0, 0, 0, 1, 0, 0.75, 0)
  assert.deepEqual(tail.value.toArray(), [0.75, 0])
  road.update(0, 0, 0, 2, 0, 0, 0.5)
  assert.deepEqual(tail.value.toArray(), [0, 0.5])
  assert.deepEqual(heat.value.toArray(), [2, 0])
})

test('raised bodywork preserves livery and damage coordinates across the chassis', () => {
  const mesh = bodyGeometry()
  const { position, normal, uv } = mesh.attributes
  const raised = new Set()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i)
    assert.ok(Math.abs((uv.getX(i) - 0.5) * 6 - x) < 1e-5)
    assert.ok(Math.abs((uv.getY(i) - 0.5) * 2.6 - y) < 1e-5)
    assert.ok(normal.getZ(i) > 0)
    for (const wheel of wheels) {
      if (Math.hypot(wheel.x - x, wheel.y - y) < 0.05 && position.getZ(i) > 0.6) raised.add(wheel.id)
    }
  }
  assert.equal(raised.size, 4)
  mesh.dispose()
})
