import { spawn } from 'node:child_process'
import { once } from 'node:events'
import test from 'node:test'
import assert from 'node:assert/strict'
import { durations } from '../src/sectors.js'
import { drive } from './driver.js'
import { circuit } from '../src/race.js'

test('two drivers share a leaderboard, only best times count, other seeds are independent', async (t) => {
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', ASTRA_DB: ':memory:' },
  })
  t.after(() => child.kill())
  const [message] = await once(child.stdout, 'data')
  const base = message.toString().trim().split(' ').at(-1)
  async function send(id, inputs, seed = 'ADR638') {
    const response = await fetch(base + '/api/board?seed=' + seed, {
      method: inputs ? 'POST' : 'GET',
      headers: { 'X-Driver': id.repeat(32), 'Content-Type': 'application/json' },
      body: inputs ? JSON.stringify({ name: 'Driver ' + id, inputs, ms: 1 }) : undefined,
    })
    return { code: response.status, ...(await response.json()) }
  }
  const track = circuit('ADR638'),
    fast = drive(track),
    slow = drive(track, 0.86)
  assert.equal((await send('a', fast.inputs)).me.ms, fast.run.ms)
  assert.equal((await send('b', slow.inputs)).me.pos, 2)
  assert.equal((await send('a', slow.inputs)).me.ms, fast.run.ms)
  assert.equal((await send('b', [[1, 100]])).code, 422)
  const shared = await send('b')
  assert.equal(shared.rows.length, 2)
  assert.equal(shared.rows[0].name, 'Driver a')
  assert.equal(shared.me.ms, slow.run.ms)
  const empty = await send('a', null, 'SEED00')
  assert.equal(empty.rows.length, 0)
  assert.deepEqual(empty.records, [null, null, null])
  assert.deepEqual(shared.personal, durations(slow.run.sectors))
  assert.deepEqual(
    shared.records.map((r) => r.ms),
    durations(fast.run.sectors),
  )

  // This circuit has a pair of lines where the slower lap wins sector three.
  const quick = drive(track, 1.07),
    lastSector = drive(track, 1.06)
  await send('a', quick.inputs)
  const result = await send('b', lastSector.inputs)
  assert.equal(result.me.pos, 2)
  assert.deepEqual(
    result.records.map((r) => r.name),
    ['Driver a', 'Driver a', 'Driver b'],
  )
  const same = await send('a', lastSector.inputs)
  assert.equal(same.me.ms, quick.run.ms)
  assert.equal(same.personal[2], durations(lastSector.run.sectors)[2])
  assert.deepEqual(same.records, result.records)
})
