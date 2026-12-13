import { spawn } from 'node:child_process'
import { once } from 'node:events'
import test from 'node:test'
import assert from 'node:assert/strict'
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
  assert.equal((await send('a', null, 'SEED00')).rows.length, 0)
})
