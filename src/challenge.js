import { boardKey } from './weather.js'
import { durations } from './sectors.js'
import { MAX_STEPS, replay, verify } from './race.js'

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
  const key = 'astra:lap:' + boardKey(track.seed, track.weather)
  let best = decodeLap(track, localStorage.getItem(key))
  const opponent = decodeLap(track, hash.slice(5))
  const rival = opponent && durations(replay(track, opponent.inputs))
  const splitsKey = key + ':splits'
  let personal =
    JSON.parse(localStorage.getItem(splitsKey) || 'null') ??
    (best ? durations(replay(track, best.inputs)) : [])
  return {
    opponent,
    share(name) {
      return best ? '#lap=' + encodeLap(name, best.inputs) : ''
    },
    standings(name, inputs) {
      if (inputs) {
        const crossings = replay(track, inputs)
        if (!crossings) throw Error('Invalid lap')
        const ms = crossings[2]
        personal = durations(crossings).map((value, i) => Math.min(value, personal[i] ?? Infinity))
        localStorage.setItem(splitsKey, JSON.stringify(personal))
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
      const records = [0, 1, 2].map((i) => {
        if (rival && rival[i] < (personal[i] ?? Infinity)) return { ms: rival[i], name: opponent.name }
        return personal[i] ? { name, ms: personal[i] } : null
      })
      return { rows, me: rows.find((row) => row.mine), records, personal }
    },
  }
}
