import { MAX_STEPS, verify } from './race.js'

// One nibble for the controls, the other for the duration. Long runs
// use a variable-length extension. Keep the replay in the URL fragment.
export function encodeLap(name, inputs) {
  const title = new TextEncoder().encode(name)
  const bytes = [title.length, ...title]
  for (const [mask, count] of inputs) {
    bytes.push((Math.min(count, 15) << 4) | mask)
    if (count < 15) continue
    let extra = count - 15
    while (extra >= 128) {
      bytes.push((extra & 127) | 128)
      extra >>>= 7
    }
    bytes.push(extra)
  }
  return btoa(bytes.map((n) => String.fromCharCode(n)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

export function decodeLap(track, code) {
  if (!code || code.length > 50000 || !/^[\w-]+$/.test(code)) return null
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
      c.charCodeAt(0),
    )
    let i = 1 + bytes[0]
    const name = new TextDecoder('utf-8', { fatal: true }).decode(bytes.slice(1, i))
    if (!name.trim() || name.length > 16) return null
    const inputs = []
    while (i < bytes.length) {
      const mask = bytes[i] & 15
      let steps = bytes[i++] >> 4
      if (steps === 15) {
        let shift = 0,
          b
        do {
          if (i >= bytes.length || shift > 14) return null
          b = bytes[i++]
          steps += (b & 127) << shift
          shift += 7
        } while (b & 128)
      }
      if (steps > MAX_STEPS) return null
      inputs.push([mask, steps])
    }
    const ms = verify(track, inputs)
    return ms ? { name, ms, inputs } : null
  } catch {
    return null
  }
}

export function challengeBoard(track, hash) {
  const key = 'astra:lap:' + track.seed
  let best = decodeLap(track, localStorage.getItem(key))
  const opponent = decodeLap(track, hash.slice(5))
  return {
    opponent,
    share(name) {
      return best ? '#lap=' + encodeLap(name, best.inputs) : ''
    },
    standings(name, inputs) {
      if (inputs) {
        const ms = verify(track, inputs)
        if (!ms) throw Error('Invalid lap')
        if (!best || ms < best.ms) {
          localStorage.setItem(key, encodeLap(name, inputs))
          best = { ms, inputs }
        }
      }
      const rows = []
      if (best) rows.push({ name, ms: best.ms, mine: true })
      if (opponent) rows.push({ name: opponent.name, ms: opponent.ms, mine: false })
      rows.sort((a, b) => a.ms - b.ms)
      rows.forEach((row, i) => (row.pos = i + 1))
      return { rows, me: rows.find((row) => row.mine) }
    },
  }
}
