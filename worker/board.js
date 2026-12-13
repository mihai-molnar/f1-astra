import { DurableObject } from 'cloudflare:workers'
import { circuit, seedPattern, verify } from '../src/race.js'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const seed = url.searchParams.get('seed') || ''
    if (url.pathname !== '/api/board' || !seedPattern.test(seed))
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
    const room = env.TRACKS.getByName(seed)
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') return room.fetch(request)
    const json = (status, data) => Response.json(data, { status, headers })
    const token = request.headers.get('X-Driver') || ''
    if (!/^[a-f0-9]{32}$/.test(token)) return json(400, { error: 'Missing driver ID' })
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed + token))
    const id = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
    if (request.method === 'GET') return json(200, await room.standings(id))
    if (request.method !== 'POST') return json(405, { error: 'Unsupported method' })
    const size = Number(request.headers.get('Content-Length'))
    if (!size || size > 400000) return json(413, { error: 'Invalid replay size' })
    const body = await request.json().catch(() => null)
    if (typeof body?.name !== 'string' || !body.name.trim() || body.name.length > 16)
      return json(400, { error: 'Invalid name' })
    const result = await room.submit(seed, id, body.name.trim(), body.inputs)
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
    return { rows, me, driver: id.slice(0, 20) }
  }
  submit(seed, id, name, inputs) {
    let ms
    if (inputs === undefined) {
      const update = this.sql.exec('UPDATE best SET name=? WHERE id=? AND name<>?', name, id, name)
      if (!update.rowsWritten) return this.standings(id)
    } else {
      this.track ??= circuit(seed)
      ms = verify(this.track, inputs)
      if (!ms) return null
      this.sql.exec(
        `INSERT INTO best VALUES(?,?,?) ON CONFLICT(id)
        DO UPDATE SET name=excluded.name,ms=min(ms,excluded.ms)`,
        id,
        name,
        ms,
      )
    }
    const board = this.standings(id)
    const event = JSON.stringify({ driver: board.driver, name, ms })
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(event)
      } catch {
        /* Disconnected browser. */
      }
    }
    return board
  }
}
