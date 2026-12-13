import { chromium } from 'playwright'
import { preview } from 'vite'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { encodeLap } from '../src/challenge.js'
import { drive } from '../test/driver.js'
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
  const errors = []
  async function visit(url, name) {
    const page = await browser.newPage({ viewport: { width: 980, height: 650 } })
    page.on('pageerror', (err) => errors.push(err.message))
    await page.goto(url)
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
  async function race(page, pace) {
    const { inputs, run } = drive(circuit(seed), pace)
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
      for (const [keys, steps] of samples) {
        ;['KeyW', 'KeyS', 'KeyA', 'KeyD'].forEach((code, i) =>
          window.dispatchEvent(new KeyboardEvent(keys & (1 << i) ? 'keydown' : 'keyup', { code })),
        )
        time += (steps * 1000) / 120
        callback(time + 0.0001)
      }
      window.requestAnimationFrame = raf
      raf(callback)
    }, inputs)
    await page.locator('#reason').filter({ hasText: 'New personal best!' }).waitFor({ timeout: 8000 })
  }
  const a = await visit(base + '/?seed=' + seed, 'Andrea')
  await race(a, 1)
  async function shared(page) {
    await page.locator('#share').click()
    const link = await page.locator('#content input').inputValue()
    assert.ok(link.startsWith(base + '/?seed=ADR638#lap='))
    await page.keyboard.press('Escape')
    return link
  }
  const b = await visit(pages && !live ? await shared(a) : a.url(), 'Alex')
  await race(b, 0.86)
  assert.deepEqual(await b.locator('.rank span').allTextContents(), ['Andrea', 'Alex'])
  if (live) {
    await a
      .locator('#lapNotice')
      .filter({ hasText: 'Alex' })
      .waitFor({ state: 'visible', timeout: 4000 })
    await a.waitForSelector('.rank:nth-child(2)', { timeout: 4000 })
    await a.reload()
    await a.waitForSelector('#live.online')
    const oldURL =
      base + '/?seed=' + seed + '#lap=' + encodeLap('Past driver', drive(circuit(seed)).inputs)
    await b.goto(oldURL)
    await b.getByText('Past driver').waitFor({ timeout: 5000 })
    await b.locator('#join').click()
    await b.waitForSelector('#live.online')
    await b.waitForSelector('.rank:nth-child(2)')
    console.log('Second lap was pushed to the first browser without reloading.')
  } else if (pages) await a.goto(await shared(b))
  else await a.reload()
  await a.waitForSelector('.rank:nth-child(2)')
  assert.deepEqual(await a.locator('.mine span').allTextContents(), ['Andrea'])
  await a.locator('#new').click()
  await a.waitForURL((u) => u.search !== '?seed=' + seed)
  await a.waitForSelector('.empty')
  await a.keyboard.press('Enter')
  await a.keyboard.down('ArrowLeft')
  await a.waitForSelector('#outcome.bad')
  await a.keyboard.press('r')
  await a.waitForSelector('.running')
  assert.deepEqual(errors, [])
  console.log('Verified two browser laps, persisted results, new seed, deletion and restart.')
} finally {
  await browser?.close()
  if (server) server.kill()
  if (previewServer) await previewServer.close()
}
