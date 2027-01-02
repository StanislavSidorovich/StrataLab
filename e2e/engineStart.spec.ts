// A page that is only read starts DuckDB after its own text is on screen (src/ui/engineGate.ts); everything that needs the
// engine starts it at once. Page chunks are held back here to stand for a slow link.
import { expect, test, type Page, type Route } from '@playwright/test'

const WASM = /duckdb-(eh|mvp)[^/]*\.wasm$/
const badge = (page: Page) => page.getByRole('banner').getByText(/DuckDB [\d.]+ · /)

/** Which engine downloads have started, and the page errors. */
function watch(page: Page) {
  const wasm: string[] = []
  const errors: string[] = []
  page.on('request', (r) => WASM.test(r.url()) && wasm.push(r.url()))
  page.on('pageerror', (e) => errors.push(e.message))
  return { wasm, errors }
}

/** Holds the requests for `url` until the returned function is called. */
async function hold(page: Page, url: RegExp) {
  const held: Route[] = []
  let open = false
  await page.route(url, (route) => (open ? route.continue() : void held.push(route)))
  return async () => {
    open = true
    for (const r of held.splice(0)) await r.continue()
  }
}

const READING = [
  ['#courses', /\/CoursesPage-[^/]*\.js$/],
  ['#mock=bi', /\/bi\.bank-[^/]*\.js$/],
  ['#course=dm&theory=1', /\/DmTheory-[^/]*\.js$/],
] as const

for (const [hash, chunk] of READING) {
  test(`${hash}: the engine is asked for only after the page's text, then starts`, async ({ page }) => {
    const seen = watch(page)
    const release = await hold(page, chunk)
    await page.goto(`/${hash}`)
    await page.waitForTimeout(3000)
    expect(seen.wasm, 'nothing of the engine while the page is on its way').toEqual([])
    await release()
    await expect(badge(page)).toBeVisible()
    expect(seen.wasm).toHaveLength(1)
    await expect(page.locator('.mk-root').first()).toBeVisible()
    expect(seen.errors).toEqual([])
  })
}

test('the DBMS theory and the other course theories get an engine too', async ({ page }) => {
  for (const hash of ['#practice=exam&theory=1', '#course=bpm&theory=1']) {
    await page.goto('about:blank')
    await page.goto(`/${hash}`)
    await expect(badge(page), hash).toBeVisible()
  }
})

test('going to a practice before the page is shown starts the engine at once, with its progress', async ({ page }) => {
  const seen = watch(page)
  await hold(page, /\/CoursesPage-[^/]*\.js$/) // never released
  await page.goto('/#courses')
  await expect(page.getByTestId('courses-loading')).toBeVisible()
  expect(seen.wasm).toEqual([])
  await page.evaluate(() => (location.hash = '#practice=sql'))
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(badge(page)).toBeVisible()
  expect(seen.wasm).toHaveLength(1)
  expect(seen.errors).toEqual([])
})

test('F5 before the page is shown starts the engine once and runs the query', async ({ page }) => {
  const seen = watch(page)
  const release = await hold(page, /\/CoursesPage-[^/]*\.js$/)
  await page.goto('/#courses')
  await expect(page.getByTestId('courses-loading')).toBeVisible()
  await page.keyboard.press('F5')
  await expect(badge(page)).toBeVisible()
  await release()
  await expect(page.getByTestId('courses-page')).toBeVisible()
  await page.waitForTimeout(500)
  expect(seen.wasm).toHaveLength(1)
  expect(seen.errors).toEqual([])
})

test('closing the courses page early gives a working workbench', async ({ page }) => {
  const seen = watch(page)
  const release = await hold(page, /\/(dm|dg|bi|bpm)\.bank-[^/]*\.js$/)
  await page.goto('/#courses')
  await expect(page.getByTestId('courses-page')).toBeVisible()
  expect(seen.wasm).toEqual([])
  await page.getByRole('button', { name: 'Close the courses page' }).click()
  await expect(badge(page)).toBeVisible()
  await release()
  expect(seen.wasm).toHaveLength(1)
  expect(seen.errors).toEqual([])
})

test('the engine download fails: the same message as before, and the page still reads', async ({ page }) => {
  await page.route(WASM, (route) => route.fulfill({ status: 500, body: '' }))
  await page.goto('/#course=dm&theory=1')
  await expect(page.getByRole('banner').getByText('Engine failed to start')).toBeVisible()
  await expect(page.locator('.th-panel, .th-text').first()).toBeVisible()
})

test('blocked storage: a reading page still shows and gets its engine', async ({ page }) => {
  const seen = watch(page)
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { get: () => { throw new Error('blocked') } })
  })
  await page.goto('/#courses')
  await expect(page.getByTestId('courses-page')).toBeVisible()
  await expect(badge(page)).toBeVisible()
  expect(seen.errors).toEqual([])
})

test('a second tab on a reading page leaves the saved database with the first', async ({ page, context }) => {
  await page.goto('/')
  await expect(badge(page)).toBeVisible()
  const second = await context.newPage()
  await second.goto('/#courses')
  await expect(second.getByTestId('courses-page')).toBeVisible()
  await expect(second.getByRole('banner').getByText(/in memory/)).toBeVisible()
})

test.describe('with the service worker', () => {
  test.use({ serviceWorkers: 'allow' })
  test('a visit that only read is there offline, engine and all', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'offline with a service worker: Chromium')
    await page.goto('/#courses')
    await expect(badge(page)).toBeVisible()
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    // the second visit goes through the worker, which keeps the engine's files
    await page.reload()
    await expect(badge(page)).toBeVisible()
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByTestId('courses-page')).toBeVisible()
    await expect(badge(page)).toBeVisible()
  })
})
