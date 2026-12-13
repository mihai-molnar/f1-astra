import test from 'node:test'
import assert from 'node:assert/strict'
import { circuit } from '../src/race.js'
import { drive } from './driver.js'
import { encodeLap, decodeLap } from '../src/challenge.js'

test('replays in challenge links reproduce the lap from controls alone', () => {
  const track = circuit('ADR638')
  const { run, inputs } = drive(track)
  const code = encodeLap('Șofer 🏎', inputs)
  assert.deepEqual(decodeLap(track, code), { name: 'Șofer 🏎', inputs, ms: run.ms })
  assert.equal(decodeLap(circuit('TEST22'), code), null)
  assert.equal(decodeLap(track, code.slice(0, -12)), null)
  assert.equal(decodeLap(track, '!'), null)
  assert.equal(decodeLap(track, encodeLap('Alex', [[1, 36000]])), null)
})
