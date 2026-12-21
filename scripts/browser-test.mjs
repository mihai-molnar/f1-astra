import { chromium } from 'playwright'
import { preview } from 'vite'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { encodeLap } from '../src/challenge.js'
import { drive } from '../test/driver.js'
import { durations, formatSplit } from '../src/sectors.js'
import { circuit } from '../src/race.js'

const live = process.argv.includes('--live')
const pages = live || process.argv.includes('--pages')
const seed = live
  ? process.env.TEST_SEED || Math.random().toString(36).slice(2, 8).toUpperCase()
  : 'ADR638'
const previewServer =
  pages &&
  !process.env.TEST_SITE &&
  (await preview({
    base: '/f1-astra/',
    build: { outDir: 'dist-pages' },
    preview: { port: live ? 4173 : 0, strictPort: true, host: '127.0.0.1' },
  }))
const server =
  !pages &&
  spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', ASTRA_DB: ':memory:' },
  })
let browser
try {
  const base = pages
    ? process.env.TEST_SITE ||
      'http://127.0.0.1:' + previewServer.httpServer.address().port + '/f1-astra'
    : (await once(server.stdout, 'data'))[0].toString().trim().split(' ').at(-1)
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  // Hold back the game bundle to check the HTML-only loading state, then
  // simulate a lost connection and verify Retry reopens the same circuit.
  if (!live) {
    const loading = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    })
    let fail
    const blocked = new Promise((resolve) => (fail = resolve))
    await loading.route('**/assets/main-*.js', async (route) => {
      await blocked
      await route.abort()
    })
    await loading.goto(base + '/?seed=' + seed, { waitUntil: 'commit' })
    await loading.locator('#loadingStatus').waitFor()
    assert.equal(await loading.locator('#start').isVisible(), false)
    await loading.keyboard.press('Enter')
    fail()
    const retry = loading.getByRole('button', { name: 'Retry', exact: true })
    await retry.waitFor({ timeout: 5000 })
    await loading.unrouteAll()
    await retry.click()
    await loading.locator('#start').waitFor()
    assert.equal(await loading.locator('#seed').textContent(), '#' + seed)
    assert.equal(await loading.locator('#loading').count(), 0)
    await loading.close()
  }
  const errors = []
  async function visit(url, name) {
    const page = await browser.newPage({ viewport: { width: 980, height: 650 } })
    if (process.argv.includes('--webgl')) {
      await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
    }
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (m) => {
      if (m.type() === 'error' && /Shader Error|THREE\.|WebGPU|GPUValidationError/i.test(m.text()))
        errors.push(m.text())
    })
    await page.goto(url)
    const canvas = page.locator('#world[data-renderer]')
    await canvas.waitFor()
    await page.locator('#loading').waitFor({ state: 'detached' })
    const backend = await canvas.getAttribute('data-renderer')
    if (process.argv.includes('--webgl')) assert.equal(backend, 'WebGL 2')
    if (process.argv.includes('--webgpu')) assert.equal(backend, 'WebGPU')
    console.log('Rendering with', backend)
    if (live) await page.waitForSelector('#live.online', { timeout: 12000 })
    await page.locator('#driver').click()
    await page.locator('#edit input').fill(name)
    await page.locator('#edit button').click()
    await page.locator('#share').click()
    const link = new URL(await page.locator('#content input').inputValue())
    assert.equal(link.search, '?seed=' + seed)
    await page.keyboard.press('Escape')
    return page
  }
  async function race(page, pace, observer) {
    if (observer) {
      await page.exposeFunction('checkLiveSector', async (n) => {
        await observer
          .locator('#lapNotice.purple')
          .filter({ hasText: 'Purple S' + n })
          .waitFor({ timeout: 5000 })
        assert.equal(await observer.locator('#splits>div').count(), 0)
        assert.equal(await observer.locator('.rank').count(), 0)
      })
    }
    const weather = new URL(page.url()).searchParams.get('weather') || 'dry'
    const { inputs, run } = drive(circuit(seed, weather), pace)
    assert.equal(run.phase, 'finish')
    // Run the real browser update loop with repeatable 50 ms keyboard samples.
    await page.evaluate(async (samples) => {
      let time = 5000,
        callback
      performance.now = () => time
      const raf = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = (f) => {
        callback = f
      }
      await new Promise((resolve) => raf(resolve))
      document.querySelector('#start').click()
      if (document.querySelector('#weather :enabled')) throw Error('Weather changed during a lap')
      let seen = 0
      for (const [keys, steps] of samples) {
        ;['KeyW', 'KeyS', 'KeyA', 'KeyD'].forEach((code, i) =>
          window.dispatchEvent(new KeyboardEvent(keys & (1 << i) ? 'keydown' : 'keyup', { code })),
        )
        time += (steps * 1000) / 120
        callback(time + 0.0001)
        if (
          window.checkLiveSector &&
          seen < 2 &&
          document.querySelectorAll('.sectors .purple').length > seen
        )
          await window.checkLiveSector(++seen)
      }
      if (window.checkLiveSector && seen !== 2) throw Error('Missing live sectors')
      window.requestAnimationFrame = raf
      raf(callback)
    }, inputs)
    await page.locator('#reason').filter({ hasText: 'New personal best!' }).waitFor({ timeout: 8000 })
  }
  const a = await visit(base + '/?seed=' + seed, 'Andrea')
  const numbers = circuit(seed).turns.map((_, i) => String(i + 1))
  assert.deepEqual(await a.locator('#corners text').allTextContents(), numbers)
  const livery = a.getByRole('combobox', { name: 'Car livery' })
  const teams = await livery.locator('option').allTextContents()
  assert.equal(teams.length, 11)
  assert.equal(new Set(teams).size, teams.length)
  assert.equal(await livery.inputValue(), 'Ferrano')
  const before = await a.locator('#preview').screenshot()
  await livery.selectOption('Merceden')
  assert.ok(!before.equals(await a.locator('#preview').screenshot()))
  const observer = live ? await visit(a.url(), 'Alex') : null
  await race(a, 1, observer)
  assert.equal(await a.locator('.sectors .purple').count(), 3)
  const expected = durations(drive(circuit(seed)).run.sectors).map(formatSplit)
  assert.deepEqual(await a.locator('#splits b').allTextContents(), expected)
  if (observer) {
    await observer.locator('#splits b').nth(2).waitFor()
    assert.deepEqual(await observer.locator('#splits b').allTextContents(), expected)
    console.log('S1 and S2 received before the finish. All three sector records confirmed.')
  }
  async function shared(page) {
    await page.locator('#share').click()
    const link = await page.locator('#content input').inputValue()
    assert.ok(link.startsWith(base + '/?seed=ADR638#lap='))
    await page.keyboard.press('Escape')
    return link
  }
  const b = observer ?? (await visit(pages ? await shared(a) : a.url(), 'Alex'))
  await race(b, 0.86)
  if (process.env.ASTRA_SCREENSHOT) await b.screenshot({ path: process.env.ASTRA_SCREENSHOT })
  assert.deepEqual(await b.locator('.rank span').allTextContents(), ['Andrea', 'Alex'])
  if (live) {
    await a
      .locator('#lapNotice')
      .filter({ hasText: 'Alex' })
      .waitFor({ state: 'visible', timeout: 4000 })
    await a.waitForSelector('.rank:nth-child(2)', { timeout: 4000 })
    await a.reload()
    await a.waitForSelector('#live.online')
    await a.locator('#splits b').nth(2).waitFor()
    assert.deepEqual(await a.locator('#splits b').allTextContents(), expected)
    const oldURL =
      base + '/?seed=' + seed + '#lap=' + encodeLap('Past driver', drive(circuit(seed)).inputs)
    await b.goto(oldURL)
    await b.locator('#ranks').getByText('Past driver').waitFor({ timeout: 5000 })
    await b.locator('#join').click()
    await b.waitForSelector('#live.online')
    await b.waitForSelector('.rank:nth-child(2)')
    console.log('Second lap was pushed to the first browser without reloading.')
  } else if (pages) await a.goto(await shared(b))
  else await a.reload()
  await a.waitForSelector('.rank:nth-child(2)')
  assert.deepEqual(await a.locator('.mine span').allTextContents(), ['Andrea'])
  await b.locator('[data-weather="rain"]').click()
  await b.waitForURL((u) => u.search === '?seed=' + seed + '&weather=rain' && !u.hash)
  await b.waitForSelector('.empty')
  assert.equal(await b.locator('#splits b').count(), 0)
  async function openWetLink() {
    await b.locator('#share').click()
    const link = new URL(await b.locator('#content input').inputValue())
    await b.keyboard.press('Escape')
    assert.equal(link.search, '?seed=' + seed + '&weather=rain')
    // Keep the test on loopback even when the server suggests a LAN address.
    await a.goto(base + '/' + link.search + link.hash)
    await a.waitForSelector('[data-weather="rain"][aria-pressed=true]')
    if (live) await a.waitForSelector('#live.online')
  }
  if (live) await openWetLink()
  await race(b, 1, live ? a : null)
  if (!live) await openWetLink()
  await a.locator('.rank').filter({ hasText: 'Alex' }).waitFor()
  const wetSplits = durations(drive(circuit(seed, 'rain')).run.sectors).map(formatSplit)
  assert.deepEqual(await a.locator('#splits b').allTextContents(), wetSplits)
  await a.setViewportSize({ width: 390, height: 844 })
  const picker = a.getByRole('combobox', { name: 'Weather' })
  await picker.selectOption('heavy-rain')
  await a.waitForURL((u) => u.search === '?seed=' + seed + '&weather=heavy-rain' && !u.hash)
  await a.waitForSelector('.empty')
  await a.locator('#help').click()
  await a.getByLabel('Lightning in heavy rain').uncheck()
  await a.keyboard.press('Escape')
  await a.goBack()
  assert.equal(await picker.inputValue(), 'rain')
  await a.goForward()
  await a.waitForSelector('#world[data-renderer]')
  assert.equal(await picker.inputValue(), 'heavy-rain')
  await a.locator('#help').click()
  assert.equal(await a.getByLabel('Lightning in heavy rain').isChecked(), false)
  await a.getByLabel('Lightning in heavy rain').check()
  await a.keyboard.press('Escape')
  await a.locator('#new').click()
  await a.waitForURL(
    (u) => u.searchParams.get('seed') !== seed && u.searchParams.get('weather') === 'heavy-rain',
  )
  console.log('Verified a shared rain lap, weather-specific sectors and mobile heavy rain selection.')
  await a.waitForSelector('.empty')
  assert.equal(await livery.inputValue(), 'Merceden')
  await a.locator('#loading').waitFor({ state: 'detached' })
  await a.keyboard.press('Enter')
  await a.keyboard.down('ArrowLeft')
  await a.locator('#status').filter({ hasText: 'Off track' }).waitFor()
  const frozen = await a.locator('#clock').textContent()
  assert.equal(await a.locator('#result').isVisible(), false)
  assert.ok(await a.locator('#restart').isVisible())
  await a.waitForSelector('#outcome.bad')
  assert.equal(await a.locator('#time').textContent(), frozen)
  await a.waitForSelector('#damage')
  await a.keyboard.press('r')
  await a.waitForSelector('.running')
  assert.deepEqual(errors, [])
  console.log('Verified two browser laps, persisted results, new seed, deletion and restart.')
} finally {
  await browser?.close()
  if (server) server.kill()
  if (previewServer) await previewServer.close()
}
