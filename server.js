import http from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'
import { circuit, seedPattern, verify } from './src/race.js'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const port = Number(process.env.PORT || 5173)
const dev = process.argv.includes('--dev')
const vite =
  dev &&
  (await (
    await import('vite')
  ).createServer({ server: { middlewareMode: true, hmr: false }, appType: 'spa' }))
mkdirSync('data', { recursive: true })
const db = new DatabaseSync(process.env.ASTRA_DB || 'data/astra.sqlite')
db.exec(`CREATE TABLE IF NOT EXISTS drivers (id TEXT PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS best (seed TEXT, id TEXT, ms INTEGER, PRIMARY KEY(seed,id));
  CREATE INDEX IF NOT EXISTS records ON best(seed,ms)`)
const board =
  db.prepare(`SELECT row_number() OVER (ORDER BY ms, best.rowid) AS pos, name,ms,best.id=? AS mine
  FROM best JOIN drivers USING(id) WHERE seed=? ORDER BY ms,best.rowid`)
const save = db.prepare(
  'INSERT INTO best VALUES(?,?,?) ON CONFLICT(seed,id) DO UPDATE SET ms=min(ms,excluded.ms)',
)
const rename = db.prepare('INSERT OR REPLACE INTO drivers VALUES(?,?)')
const ip = Object.values(networkInterfaces())
  .flat()
  .find(
    (i) =>
      i.family === 'IPv4' &&
      !i.internal &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
  )?.address
const json = (res, code, data) => {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}
async function api(req, res, url) {
  const token = req.headers['x-driver']
  if (!/^[a-f0-9]{32}$/.test(token)) return json(res, 400, { error: 'Missing driver ID' })
  const id = createHash('sha256').update(token).digest('hex')
  const seed = url.searchParams.get('seed') || ''
  if (!seedPattern.test(seed)) return json(res, 400, { error: 'Invalid seed' })
  if (req.method === 'POST') {
    let raw = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 400000) return json(res, 413, { error: 'Replay too long' })
    }
    const { name, inputs } = JSON.parse(raw)
    if (typeof name !== 'string' || !name.trim() || name.length > 16)
      return json(res, 400, { error: 'Invalid driver name' })
    if (inputs !== undefined) {
      const ms = verify(circuit(seed), inputs)
      if (!ms) return json(res, 422, { error: 'Lap could not be verified' })
      save.run(seed, id, ms)
    }
    rename.run(id, name.trim())
  }
  const rows = board.all(id, seed)
  json(res, 200, {
    rows: rows.slice(0, 10),
    me: rows.find((r) => r.mine),
    ip: /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host) ? ip : undefined,
  })
}
const mime = {
  html: 'text/html',
  css: 'text/css',
  js: 'application/javascript',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
}
const server = http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname === '/api/board') return await api(req, res, url)
      if (dev) return vite.middlewares(req, res)
      const file = url.pathname === '/' ? '/index.html' : url.pathname
      if (!/^\/(index\.html|assets\/[\w.-]+)$/.test(file)) {
        res.writeHead(404)
        return res.end()
      }
      const data = readFileSync('dist' + file)
      res.setHeader('Content-Type', mime[file.split('.').pop()] || 'application/octet-stream')
      res.end(data)
    } catch (e) {
      json(res, e.code === 'ENOENT' ? 404 : 400, { error: 'Request failed' })
    }
  })
  .listen(port, '0.0.0.0', () =>
    console.log('Astra running at http://localhost:' + server.address().port),
  )
