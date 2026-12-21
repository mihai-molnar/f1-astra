import './style.css'
import {
  createIcons,
  Sun,
  CloudDrizzle,
  CloudRain,
  Volume2,
  VolumeX,
  CircleHelp,
  Shuffle,
  Link2,
  Timer,
  FlagTriangleRight,
  Trophy,
  UserRound,
  ChevronDown,
  Pencil,
  RotateCcw,
  X,
} from 'lucide'
import { circuit, seedPattern, newRun, tick, DT } from './race.js'
import { conditions, trackQuery } from './weather.js'
import { challengeBoard } from './challenge.js'
import { durations, formatSplit, splitColor } from './sectors.js'
import { subscribe } from './live.js'
import { minimap } from './minimap.js'
import { gearAt } from './effects.js'
import { raceSound } from './sound.js'
import { driveOff } from './runoff.js'
import { trackside } from './trackside.js'
import { createScene } from './scene.js'
import { formula, liveries } from './car.js'

const $ = (s) => document.querySelector(s)
const icons = () =>
  createIcons({
    icons: {
      Sun,
      CloudDrizzle,
      CloudRain,
      Volume2,
      VolumeX,
      CircleHelp,
      Shuffle,
      Link2,
      Timer,
      FlagTriangleRight,
      Trophy,
      UserRound,
      ChevronDown,
      Pencil,
      RotateCcw,
      X,
    },
  })
const main = $('main'),
  dialog = $('dialog')
function generate() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32],
  ).join('')
}
const url = new URL(location.href)
const value = url.searchParams.get('seed')?.toUpperCase() || ''
const seed = seedPattern.test(value) ? value : generate()
const requested = url.searchParams.get('weather')
const weather = Object.hasOwn(conditions, requested) ? requested : 'dry'
url.search = trackQuery(seed, weather)
history.replaceState(null, '', url)
let lightning = localStorage.astraLightning !== 'false'
let guide = localStorage.astraGuide !== 'false'
const track = circuit(seed, weather)
$('#loadingStatus').textContent = 'Preparing ' + track.name + '…'
let run
const active = () => run?.phase === 'timed' || run?.phase === 'runup' || run?.runoff > 0
const picker = $('#weather select')
const choices = document.querySelectorAll('[data-weather]')
function changeWeather(next) {
  if (active()) return
  if (next === weather) document.activeElement?.blur()
  else location.assign(trackQuery(seed, next))
}
for (const button of choices) {
  const key = button.dataset.weather
  button.setAttribute('aria-pressed', key === weather)
  if (key === weather) picker.before(button.firstElementChild.cloneNode())
  button.onclick = () => changeWeather(key)
  picker.add(new Option(conditions[key].label, key, key === weather, key === weather))
}
picker.onchange = () => {
  const next = picker.value
  // Back navigation restores form values. Keep this page tied to its URL.
  picker.value = weather
  changeWeather(next)
}
function lockWeather(locked) {
  picker.disabled = locked
  for (const button of choices) button.disabled = locked
  $('#weather').title = locked ? 'Weather is fixed during a lap' : 'Choose track weather'
}
lockWeather(false)
const endpoint = import.meta.env.MODE === 'pages' ? import.meta.env.VITE_BOARD_URL : '/api/board'
// Preserve historical replay links without uploading someone else's lap.
const legacy = url.hash.startsWith('#lap=') && import.meta.env.MODE === 'pages'
const challenge = endpoint && !legacy ? null : challengeBoard(track, url.hash)
const live = !challenge && import.meta.env.MODE === 'pages'
if (import.meta.env.MODE === 'pages') window.addEventListener('hashchange', () => location.reload())
if (challenge) {
  $('.boardTitle').lastChild.textContent = challenge.opponent ? 'Lap challenge' : 'Local times'
  if (legacy && endpoint) {
    const join = document.createElement('button')
    join.textContent = 'Join live leaderboard'
    join.id = 'join'
    join.onclick = () => location.assign(url.search)
    $('.board').append(join)
  }
  if (url.hash.startsWith('#lap=') && !challenge.opponent) {
    $('#announce').textContent = 'Invalid replay. The track is still playable.'
    $('#announce').hidden = false
  }
}
const token = (localStorage.astraToken ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
  n.toString(16).padStart(2, '0'),
).join(''))
let name = (localStorage.astraName ||= 'Driver ' + token.slice(0, 4).toUpperCase())
$('#name').textContent = name
$('#seed').textContent = '#' + seed
$('#track').textContent = track.name
$('#km').textContent = (track.length / 1000).toFixed(2) + ' km'
const { path, corners, mx, my } = minimap(track)
$('#route').setAttribute('d', path)
const labels = $('#corners')
corners.forEach(({ x, y }, i) => {
  const label = document.createElementNS(labels.namespaceURI, 'text')
  label.setAttribute('x', x)
  label.setAttribute('y', y)
  label.textContent = i + 1
  labels.append(label)
})
$('#rpm').innerHTML = '<i></i>'.repeat(16)
const livery = $('#livery')
const savedLivery = localStorage.astraLivery
for (const team of liveries) {
  const option = new Option(team.name, team.name)
  if (CSS.supports('appearance', 'base-select')) option.prepend(formula(team, 180))
  livery.add(option)
  if (team.name === savedLivery) option.selected = true
}
function carPreview() {
  const art = formula(liveries[livery.selectedIndex], 1200, track.surface.wetness)
  $('#preview').replaceChildren(art)
  return art
}
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const scenery = trackside(track)
const { render, setCarArt, effects, backend, setAnimationLoop } = await createScene(
  $('#world'),
  track,
  carPreview(),
  reducedMotion,
  scenery,
)
$('#world').dataset.renderer = backend
livery.onchange = () => {
  localStorage.astraLivery = livery.value
  setCarArt(carPreview())
  // The picker returns focus to the select after change. Give Enter back to Start lap.
  requestAnimationFrame(() => livery.blur())
  dirty = true
}
function clock(ms) {
  return (
    Math.floor(ms / 60000) +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
}
let board,
  request = 0
async function requestBoard(body) {
  const resp = await fetch(endpoint + url.search, {
    headers: { 'X-Driver': token, 'Content-Type': 'application/json' },
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
  })
  const data = await resp.json()
  if (!resp.ok) throw Error(data.error)
  return data
}
function showRecords(records) {
  const list = $('#splits')
  list.replaceChildren()
  $('#fastest').hidden = !records?.some(Boolean)
  records?.forEach((best, i) => {
    if (!best) return
    const row = document.createElement('div')
    const label = document.createElement('strong'),
      driver = document.createElement('span'),
      ms = document.createElement('b')
    label.textContent = 'S' + (i + 1)
    driver.textContent = best.name
    ms.textContent = formatSplit(best.ms)
    row.append(label, driver, ms)
    list.append(row)
  })
}
async function records(body) {
  const seq = ++request
  let data
  if (challenge) data = challenge.standings(name, body?.inputs)
  else data = await requestBoard(body)
  if (seq !== request) return
  board = data
  showRecords(data.records)
  $('#pb').textContent = data.me ? clock(data.me.ms) : '–:––.–––'
  const ranks = $('#ranks')
  ranks.replaceChildren()
  if (!data.rows.length)
    ranks.innerHTML = challenge
      ? '<p class="empty">Set a time, then share your lap with a friend.</p>'
      : '<p class="empty">No times yet.<br>Set the first lap!</p>'
  const list = data.rows.slice(0, 5)
  if (data.me?.pos > 5) list.push(data.me)
  for (const row of list) {
    const div = document.createElement('div')
    div.className = 'rank' + (row.mine ? ' mine' : '')
    const label = document.createElement('span'),
      ms = document.createElement('b')
    label.textContent = row.name
    ms.textContent = clock(row.ms)
    div.append(row.pos + '.', label, ms)
    ranks.append(div)
  }
}
function refresh() {
  records().catch(() => ($('#ranks').textContent = 'Leaderboard offline'))
}
refresh()
if (live) {
  let notice
  subscribe(endpoint + url.search, refresh, (event) => {
    if (event.driver === board?.driver) return
    if (!event.sector) refresh()
    if (!event.ms) return
    const toast = $('#lapNotice')
    clearTimeout(notice)
    const purple = event.purple?.map((n) => 'S' + n).join(' ')
    toast.classList.toggle('purple', Boolean(event.sector || purple))
    toast.textContent = event.sector
      ? event.name + '  •  Purple S' + event.sector + '  ' + formatSplit(event.ms) + '  (provisional)'
      : event.name + '  •  ' + clock(event.ms) + (purple ? '  •  Purple ' + purple : '')
    toast.hidden = false
    notice = setTimeout(() => (toast.hidden = true), 4000)
  })
} else if (!challenge) {
  setInterval(() => {
    if (!active() && !document.hidden) refresh()
  }, 12000)
}
function open(content) {
  $('#content').innerHTML = content
  dialog.showModal()
  audio?.silence()
  held.clear()
}
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
$('#driver').onclick = () => {
  open(
    '<h2>Driver name</h2><form id="edit"><input aria-label="Driver name" required maxlength="16"><button class="light">Save name</button></form>',
  )
  const field = $('#edit input')
  field.value = name
  field.select()
  $('#edit').onsubmit = (e) => {
    e.preventDefault()
    if (!field.value.trim()) return
    name = localStorage.astraName = field.value.trim()
    $('#name').textContent = name
    records({ name }).catch(refresh)
    dialog.close()
  }
}
$('#share').onclick = () => {
  const link = new URL(url)
  if (legacy && endpoint) link.hash = ''
  else if (challenge) link.hash = challenge.share(name)
  const description =
    legacy && endpoint
      ? 'This link opens the live leaderboard for this circuit. Past replay challenges stay separate.'
      : challenge
        ? link.hash
          ? 'This link includes your driver name and best lap replay. Your friend can race your time and send their own link back.'
          : 'Best times stay in each browser. Finish a lap to include your time in the link.'
        : 'Race the same circuit and compare your best times on a shared leaderboard.'
  const local = !live && !challenge && ['localhost', '127.0.0.1'].includes(link.hostname)
  if (local && board?.ip) link.hostname = board.ip
  open(
    '<h2>Share ' +
      track.name +
      '</h2><p><strong>' +
      track.surface.label +
      '</strong> · Your friend will get the same weather.</p><p>' +
      description +
      '</p><input readonly aria-label="Track link"><button class="light" id="copy">Copy link</button>' +
      (local
        ? '<p>' +
          (board?.ip
            ? 'This link works on your local network while the server is running.'
            : 'This address only works on this computer. Use a reachable server address to invite a friend.') +
          '</p>'
        : ''),
  )
  const field = $('#content input')
  field.value = link.href
  field.onclick = () => field.select()
  $('#copy').onclick = async (e) => {
    field.select()
    try {
      await navigator.clipboard.writeText(link.href)
      e.target.textContent = 'Copied!'
    } catch {
      e.target.textContent = document.execCommand('copy') ? 'Copied!' : 'Select and copy the link above'
    }
  }
}
$('#new').onclick = () => {
  const change = () => location.assign(trackQuery(generate(), weather))
  if (!active()) return change()
  open(
    '<h2>Leave this lap?</h2><p>Generating a new track will end the current attempt. Your saved times stay on this circuit.</p><button class="light" id="leave">New track</button>',
  )
  $('#leave').onclick = change
}
$('#help').onclick = () => {
  open(`<h2>How to play</h2>
  <p>Graphics · ${backend}</p>
  <p>Press Enter to start. The car accelerates automatically for 80 m. Hold ↑ or W as you cross the line to keep accelerating.</p>
  <p>Steer with ← → or A D. Brake with ↓ or S. Slow down before tight corners. Press R to retry.</p>
  <p>Choose Dry, Rain or Heavy rain before starting. On wet asphalt, brake earlier and ease off the brakes before turning. The braking guide adapts to the weather. Each setting has separate records.</p>
  <label><input id="lightning" type="checkbox" ${lightning ? 'checked' : ''}> Lightning in heavy rain</label>
  <p>Too much speed, throttle or braking in a wet bend can start a spin. As the rear steps out, steer briefly against the rotation and ease off the pedals.</p>
  <p>Complete all three sectors in order. The white lines count as track. If all four wheels go beyond them, timing stops. You can still steer and brake for 1.8 seconds. Press R to restart with a fresh car.</p>
  <p>Purple means fastest on this track, green means a personal best, and yellow means no improvement. Sector records count only after a valid finish.</p>
  <label><input id="guide" type="checkbox" ${guide ? 'checked' : ''}> Show braking guide</label>
  <p>Distance boards count down in metres to the bend. The yellow board marks 50 m. Black chevrons point into the turn, and orange bollards mark the apex.</p>
  <p>Green arrows mean you can accelerate. Ease off for yellow and brake for red. Follow the arrows in the direction of the lap.</p>
  ${live ? '<p>Anyone on this track can see your name and best time. When the green Live indicator is on, you will also see other drivers finish their laps.</p>' : ''}
  <p>Only your fastest valid lap for each circuit and weather setting counts. Choose your name and livery below the leaderboard. All cars perform equally. Your driver ID and livery are saved in this browser.</p>`)
  $('#lightning').onchange = (e) => {
    lightning = e.target.checked
    localStorage.astraLightning = lightning
    dirty = true
  }
  $('#guide').onchange = (e) => {
    guide = e.target.checked
    localStorage.astraGuide = guide
    dirty = true
  }
}
let muted = localStorage.astraMute === 'true',
  audio
function soundIcon() {
  $('#sound').innerHTML = '<i data-lucide="' + (muted ? 'volume-x' : 'volume-2') + '"></i>'
  icons()
}
function sound() {
  if (muted || !window.AudioContext) return
  audio ??= raceSound(new AudioContext(), track.surface.wetness)
  audio.resume()
}
$('#sound').onclick = () => {
  muted = !muted
  localStorage.astraMute = muted
  soundIcon()
  if (muted) audio?.silence()
  else if (active()) sound()
}
soundIcon()
let inputs,
  last = performance.now(),
  accumulator = 0
const held = new Map()
function start() {
  effects.reset()
  run = newRun(track)
  run.colors = []
  sectors.forEach((s) => (s.querySelector('b').textContent = ''))
  inputs = []
  accumulator = 0
  last = performance.now()
  document.activeElement?.blur()
  main.classList.add('running')
  lockWeather(true)
  $('#result').hidden = true
  sound()
}
$('#start').onclick = $('#restart').onclick = start
const binds = {
  KeyW: 1,
  ArrowUp: 1,
  KeyS: 2,
  ArrowDown: 2,
  KeyA: 4,
  ArrowLeft: 4,
  KeyD: 8,
  ArrowRight: 8,
}
window.onkeydown = (e) => {
  if (main.inert || dialog.open || e.target.closest?.('select')) return
  if (binds[e.code]) {
    e.preventDefault()
    held.set(e.code, binds[e.code])
  }
  if (e.repeat) return
  if (
    e.code === 'KeyR' ||
    (e.key === 'Enter' && !active() && (!e.target.closest('button') || e.target.id === 'start'))
  ) {
    e.preventDefault()
    start()
  }
}
window.onkeyup = (e) => held.delete(e.code)
window.onblur = () => held.clear()
for (const button of document.querySelectorAll('[data-key]')) {
  button.onpointerdown = (e) => {
    button.setPointerCapture(e.pointerId)
    held.set(e.pointerId, +button.dataset.key)
  }
  button.onlostpointercapture =
    button.onpointercancel =
    button.onpointerup =
      (e) => held.delete(e.pointerId)
  button.oncontextmenu = (e) => e.preventDefault()
}
async function finish() {
  const valid = run.phase === 'finish',
    reason = $('#reason'),
    attempt = run
  main.classList.remove('running')
  lockWeather(false)
  $('#result').hidden = false
  $('#start span').textContent = 'Retry lap'
  audio?.silence()
  $('#time').textContent = clock(run.ms)
  $('#outcome').textContent = valid ? 'Lap complete' : 'Lap deleted'
  $('#outcome').classList.toggle('bad', !valid)
  $('#damage').hidden = !run.lost?.size
  if (run.lost) {
    const labels = []
    if (run.lost.has('frontWing')) labels.push('front wing')
    if (run.lost.has('rearWing')) labels.push('rear wing')
    const wheels = run.lost.size - labels.length
    if (wheels) labels.push(wheels === 1 ? 'one wheel' : wheels + ' wheels')
    $('#damage').textContent = 'Lost ' + new Intl.ListFormat('en').format(labels)
  }
  reason.textContent = valid ? 'Verifying lap…' : run.reason
  if (valid) {
    const pb = board?.me?.ms ?? Infinity
    try {
      await records({ name, inputs })
      if (run === attempt)
        reason.textContent =
          run.ms < pb ? 'New personal best!' : challenge ? 'Lap complete' : 'Lap registered'
    } catch {
      if (run === attempt) reason.textContent = 'Time could not be saved.'
    }
  }
}
const bars = [...document.querySelectorAll('#rpm i')],
  sectors = [...document.querySelectorAll('.sectors span')]
function hud() {
  const speed = Math.round((run?.v || 0) * 3.6),
    gear = gearAt(run?.v || 0),
    rpm = (speed % 41) / 41
  $('#clock').textContent = clock(run?.ms || 0)
  $('#status').textContent = run?.runoff ? 'Off track' : 'Lap time'
  $('#speed').textContent = speed
  $('#gear').textContent = run ? gear : 'N'
  $('#position').setAttribute('cx', mx(run?.x || 0))
  $('#position').setAttribute('cy', my(run?.y || 0))
  bars.forEach((b, i) => b.classList.toggle('lit', i < (run ? 6 + 10 * rpm : 3)))
  sectors.forEach((s, i) => {
    s.className =
      run?.phase === 'invalid'
        ? ''
        : (run?.colors[i] ?? (run?.phase === 'timed' && i === run.sectors.length ? 'current' : ''))
  })
  const n = run?.sectors.length
  const split = n > 0 && run.phase === 'timed' && run.ms - run.sectors[n - 1] < 1900
  if (!run && challenge && url.hash.startsWith('#lap=') && !challenge.opponent) return
  $('#announce').hidden = !(split || run?.phase === 'runup' || (run?.phase === 'timed' && run.ms < 850))
  $('#announce').textContent = run?.phase === 'runup' ? 'Rolling start  •  Hold ↑ to accelerate' : 'GO!'
  $('#announce').className = split ? run.colors[n - 1] : ''
  if (split) {
    const color = run.colors[n - 1]
    const label =
      color === 'purple' ? 'Fastest sector' : color === 'green' ? 'Personal best' : 'Sector time'
    $('#announce').textContent =
      'S' + n + '  •  ' + formatSplit(durations(run.sectors).at(-1)) + '  •  ' + label
  }
  if (run?.runoff || (run?.sliding && active())) $('#announce').hidden = true
  if (!muted && active() && !dialog.open && !document.hidden) audio?.update(speed, rpm, effects.cues)
}
let dirty = true
let idleTime = 0
reducedMotion.onchange = () => (dirty = true)
window.addEventListener('resize', () => (dirty = true))
function crossSector(i) {
  const ms = durations(run.sectors)[i]
  const color = splitColor(ms, board?.records?.[i]?.ms, board?.personal?.[i])
  run.colors.push(color)
  sectors[i].querySelector('b').textContent = formatSplit(ms)
  // Capture inputs at the exact simulation step, even in a long animation frame.
  // The full submission independently verifies all three splits on finish.
  if (live && i < 2 && color === 'purple') {
    requestBoard({ name, inputs, sector: i + 1 }).catch(() => {})
  }
}
function frame(now) {
  const dt = Math.max(0, Math.min(0.25, (now - last) / 1000))
  last = now
  if (active() && !dialog.open && !document.hidden) {
    accumulator += dt
    let mask = 0
    for (const key of held.values()) mask |= key
    while (accumulator >= DT && active()) {
      if (run.runoff) driveOff(track, scenery, run, mask)
      else {
        const prev = inputs.at(-1)
        if (prev && prev[0] === mask) prev[1]++
        else inputs.push([mask, 1])
        const previous = run.sectors.length
        tick(track, run, mask)
        if (run.sectors.length > previous) crossSector(previous)
      }
      effects.step(run, mask)
      accumulator -= DT
    }
    if (!active()) finish()
    dirty = true
  }
  if (dirty) {
    idleTime = 0
    dirty = render(run, dt, guide, lightning)
    hud()
  } else if (track.surface.wetness && !reducedMotion.matches && !dialog.open && !document.hidden) {
    // Keep rain moving on the grid and results screen without redrawing the HUD.
    idleTime += dt
    if (idleTime >= 1 / 30 - 0.001) {
      render(run, idleTime, guide, lightning)
      idleTime = 0
    }
  }
}
dialog.addEventListener('close', () => (dirty = true))
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio?.silence()
  last = performance.now()
})
// Render the grid under the loading screen before accepting input. The
// leaderboard can finish connecting independently of the first frame.
$('#loadingStatus').textContent = 'Rendering starting grid…'
frame(performance.now())
await new Promise(requestAnimationFrame)
setAnimationLoop(frame)
