import { DurableObject } from 'cloudflare:workers'
import { conditions, boardKey } from '../src/weather.js'
import { durations } from '../src/sectors.js'
import { circuit, seedPattern, replay } from '../src/race.js'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const seed = url.searchParams.get('seed') || ''
    const weather = url.searchParams.get('weather') ?? 'dry'
    if (url.pathname !== '/api/board' || !seedPattern.test(seed) || !Object.hasOwn(conditions, weather))
      return new Response(null, { status: 404 })
    if (request.headers.get('Origin') !== env.GAME_ORIGIN) return new Response(null, { status: 403 })
    const headers = {
      'Access-Control-Allow-Origin': env.GAME_ORIGIN,
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,X-Driver',
      'Access-Control-Max-Age': '3600',
      'Cache-Control': 'no-store',
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    const key = boardKey(seed, weather)
    const room = env.TRACKS.getByName(key)
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') return room.fetch(request)
    const json = (status, data) => Response.json(data, { status, headers })
    const token = request.headers.get('X-Driver') || ''
    if (!/^[a-f0-9]{32}$/.test(token)) return json(400, { error: 'Missing driver ID' })
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key + token))
    const id = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
    if (request.method === 'GET') return json(200, await room.standings(id))
    if (request.method !== 'POST') return json(405, { error: 'Unsupported method' })
    const size = Number(request.headers.get('Content-Length'))
    if (!size || size > 400000) return json(413, { error: 'Invalid replay size' })
    const body = await request.json().catch(() => null)
    if (typeof body?.name !== 'string' || !body.name.trim() || body.name.length > 16)
      return json(400, { error: 'Invalid name' })
    if (body.sector !== undefined) {
      if (![1, 2].includes(body.sector)) return json(400, { error: 'Invalid sector' })
      const ok = await room.split(seed, weather, id, body.name.trim(), body.inputs, body.sector)
      return ok ? json(200, { ok }) : json(422, { error: 'Invalid split' })
    }
    const result = await room.submit(seed, weather, id, body.name.trim(), body.inputs)
    return result ? json(200, result) : json(422, { error: 'Lap could not be verified' })
  },
}

export class TrackBoard extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS best(id TEXT PRIMARY KEY, name TEXT NOT NULL, ms INTEGER NOT NULL)',
    )
    this.sql.exec('CREATE INDEX IF NOT EXISTS laps ON best(ms)')
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS sectors(id TEXT, sector INTEGER, ms INTEGER, PRIMARY KEY(id,sector))',
    )
    this.sql.exec('CREATE INDEX IF NOT EXISTS splits ON sectors(sector,ms)')
  }
  fetch() {
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    return new Response(null, { status: 101, webSocket: client })
  }
  webSocketMessage(ws) {
    ws.close(1008, 'Read-only stream')
  }
  standings(id) {
    const rows = this.sql
      .exec('SELECT name, ms, id=? AS mine FROM best ORDER BY ms,rowid LIMIT 10', id)
      .toArray()
    rows.forEach((row, i) => (row.pos = i + 1))
    let me = rows.find((row) => row.mine)
    if (!me && rows.length === 10) {
      me = this.sql
        .exec(
          `SELECT name,ms,1 AS mine,
        (SELECT COUNT(*)+1 FROM best b WHERE b.ms<t.ms OR (b.ms=t.ms AND b.rowid<t.rowid)) AS pos
        FROM best t WHERE id=?`,
          id,
        )
        .toArray()[0]
    }
    const records = this.records()
    const personal = this.sql
      .exec('SELECT ms FROM sectors WHERE id=? ORDER BY sector', id)
      .toArray()
      .map((r) => r.ms)
    return { rows, me, driver: id.slice(0, 20), records, personal }
  }
  records() {
    return [1, 2, 3].map(
      (sector) =>
        this.sql
          .exec(
            `SELECT best.name,s.ms FROM sectors s JOIN best USING(id)
      WHERE sector=? ORDER BY s.ms,s.rowid LIMIT 1`,
            sector,
          )
          .toArray()[0] ?? null,
    )
  }
  split(seed, weather, id, name, inputs, sector) {
    this.track ??= circuit(seed, weather)
    const crossings = replay(this.track, inputs, sector)
    if (!crossings) return false
    const ms = durations(crossings).at(-1)
    const best = this.sql
      .exec('SELECT ms FROM sectors WHERE sector=? ORDER BY ms LIMIT 1', sector)
      .toArray()[0]
    // Announce now, but commit only after validating the entire lap.
    if (!best || ms < best.ms) this.broadcast({ driver: id.slice(0, 20), name, sector, ms })
    return true
  }
  submit(seed, weather, id, name, inputs) {
    let ms
    const purple = []
    if (inputs === undefined) {
      const update = this.sql.exec('UPDATE best SET name=? WHERE id=? AND name<>?', name, id, name)
      if (!update.rowsWritten) return this.standings(id)
    } else {
      this.track ??= circuit(seed, weather)
      const crossings = replay(this.track, inputs)
      if (!crossings) return null
      ms = crossings[2]
      const old = this.records()
      durations(crossings).forEach((time, i) => {
        if (!old[i] || time < old[i].ms) purple.push(i + 1)
        this.sql.exec(
          `INSERT INTO sectors VALUES(?,?,?) ON CONFLICT(id,sector)
          DO UPDATE SET ms=excluded.ms,rowid=excluded.rowid WHERE excluded.ms<ms`,
          id,
          i + 1,
          time,
        )
      })
      this.sql.exec(
        `INSERT INTO best VALUES(?,?,?) ON CONFLICT(id)
        DO UPDATE SET name=excluded.name,ms=min(ms,excluded.ms)`,
        id,
        name,
        ms,
      )
    }
    const board = this.standings(id)
    this.broadcast({ driver: board.driver, name, ms, purple })
    return board
  }
  broadcast(data) {
    const event = JSON.stringify(data)
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(event)
      } catch {
        /* Disconnected browser. */
      }
    }
  }
}
