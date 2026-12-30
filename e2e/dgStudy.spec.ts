// Data Governance for study on a phone: "Try it" answered by choosing, the Exam sprint (cards, the table, print) and the whole
// course with the network off after one visit. No console error. SHOTS=<dir> saves screenshots at three sizes, both themes.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import sprintFile from '../src/data/dgShort/sprint.json' with { type: 'json' }
import tryIt from '../src/data/dgShort/tryit.json' with { type: 'json' }

/** `ignore`: the address of a file whose failed load is expected. */
function watchErrors(page: Page, ignore?: RegExp) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !ignore?.test(m.location().url)) errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
const sideways = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.dc-main, .mk-root')].map((m) => m.scrollWidth - m.clientWidth)))
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  const before = page.viewportSize()!
  for (const [w, h] of [[1920, 1080], [1536, 864], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h })
    for (const dark of [false, true]) {
      await page.evaluate((d) => document.documentElement.classList.toggle('dark', d), dark)
      expect(await sideways(page), `${name} ${w}`).toBeLessThanOrEqual(0)
      await page.screenshot({ path: `${dir}/${name}-${w}${dark ? '-dark' : ''}.png` })
    }
  }
  await page.evaluate(() => document.documentElement.classList.remove('dark'))
  await page.setViewportSize(before)
}
/** Chooses the right option (or a wrong one) in every part of the first task on screen. */
async function choose(page: Page, task: (typeof tryIt.tasks)[number], right: boolean) {
  const pick = page.getByTestId('theory-pick').first()
  for (const [i, p] of task.parts.entries()) {
    const option = right ? p.answer : p.options.find((o) => o !== p.answer)!
    await pick.getByTestId('pick-part').nth(i).getByRole('button', { name: option, exact: true }).click()
  }
  await pick.getByTestId('pick-check').click()
}

test.use({ viewport: { width: 1536, height: 864 } })
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.welcome-seen', '1')
  } catch {
    /* the blocked-storage test */
  }
}))

test('Try it of every chapter is answered by choosing; the model answer opens only after Check', async ({ page }) => {
  const clean = watchErrors(page)
  for (let chapter = 1; chapter <= 6; chapter++) {
    await page.goto(`/#course=dg&theory=ch${chapter}&tab=try`)
    const picks = page.getByTestId('theory-pick')
    await expect(picks).toHaveCount(2)
    await expect(page.getByTestId('theory-show')).toHaveCount(0)
    const task = tryIt.tasks.find((t) => t.chapter === chapter)!
    await expect(picks.first()).toContainText(task.title)
    await expect(picks.first().getByTestId('pick-check')).toBeDisabled()
    await choose(page, task, false)
    await expect(picks.first().getByTestId('pick-why').filter({ hasText: 'Not yet.' })).toHaveCount(4)
    await picks.first().getByTestId('pick-again').click()
    await choose(page, task, true)
    await expect(picks.first().getByTestId('pick-why').filter({ hasText: 'Right.' })).toHaveCount(4)
    await page.getByTestId('theory-show').click()
    await expect(page.getByTestId('theory-answer').first()).toBeVisible()
    if (chapter === 1) await shot(page, 'tryit')
    await expect(page.getByTestId('theory-link')).toHaveCount(0)
  }
  clean()
})

test('the Exam sprint: cards, a reload, double clicks, the end, the table', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=dg&theory=sprint')
  await expect(page.getByTestId('sprint-30')).toContainText('18 facts')
  await expect(page.getByTestId('sprint-45')).toContainText('28 facts')
  await expect(page.getByTestId('sprint-60')).toContainText('36 facts')
  await expect(page.getByTestId('sprint-table').locator('table')).toBeHidden()
  await shot(page, 'sprint-start')
  await page.getByTestId('sprint-30').click()
  await page.getByTestId('sprint-show').dblclick()
  await expect(page.getByTestId('sprint-answer')).toBeVisible()
  await expect(page.getByTestId('sprint-fullcard')).toHaveText('Read chapter 1')
  await shot(page, 'sprint-card')
  await page.getByTestId('sprint-repeat').dblclick()
  await expect(page.getByTestId('sprint-count')).toHaveText('0 of 18 known, 18 to go')
  const second = await page.getByTestId('sprint-card').getAttribute('data-fact')
  await page.reload()
  await expect(page.getByTestId('sprint-card')).toHaveAttribute('data-fact', second!)
  for (let i = 0; i < 18; i++) {
    await page.getByTestId('sprint-show').click()
    await page.getByTestId('sprint-knew').click()
  }
  await expect(page.getByTestId('sprint-done')).toContainText('17 of 18 known the first time')
  await expect(page.getByTestId('sprint-repeated').getByRole('listitem')).toHaveCount(1)
  await page.getByTestId('sprint-table').locator('summary').click()
  await expect(page.getByTestId('sprint-table').locator('tbody tr')).toHaveCount(24)
  await shot(page, 'sprint-done-table')
  // Data Mining's marks are its own
  expect(await page.evaluate(() => localStorage.getItem('stratalab.dm-sprint.v1') ?? '')).not.toContain('dg-s')
  clean()
})

test('a stored id that the facts no longer have is ignored, and with storage blocked the sprint still runs', async ({ page, browser }) => {
  const clean = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.dg-sprint.v1', JSON.stringify({ minutes: 30, known: ['gone'], repeated: ['gone-too'], seconds: 5 })))
  await page.goto('/#course=dg&theory=sprint')
  await expect(page.getByTestId('sprint-count')).toHaveText('0 of 18 known, 18 to go')
  clean()
  const context = await browser.newContext()
  const blocked = await context.newPage()
  const cleanBlocked = watchErrors(blocked)
  await blocked.addInitScript(() => {
    for (const s of ['localStorage', 'sessionStorage']) Object.defineProperty(window, s, { get: () => { throw new Error('blocked') } })
  })
  await blocked.goto(new URL('/#course=dg&theory=sprint', page.url()).href)
  await expect(blocked.getByTestId('sprint-unsaved')).toBeVisible()
  await blocked.getByTestId('sprint-60').click()
  await blocked.getByTestId('sprint-show').click()
  await blocked.getByTestId('sprint-knew').click()
  await expect(blocked.getByTestId('sprint-count')).toHaveText('1 of 36 known, 35 to go')
  cleanBlocked()
  await context.close()
})

test('print: the table on at most two sides of A4, the facts as a sheet of their own', async ({ page, browserName }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=dg&theory=sprint')
  await expect(page.getByTestId('theory-do-print')).toHaveText('Print table')
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByTestId('theory-print')).toBeVisible()
  await expect(page.getByTestId('theory-print').locator('tbody tr')).toHaveCount(24)
  if (browserName === 'chromium') {
    const pdf = await page.pdf({ format: 'A4', margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' } })
    const pages = pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)!.length
    console.log(`Exam sprint table: ${pages} page(s)`)
    expect(pages).toBeLessThanOrEqual(2)
    if (process.env.SHOTS) await page.pdf({ path: `${process.env.SHOTS}/sprint-table.pdf`, format: 'A4' })
  }
  await page.emulateMedia({ media: 'screen' })
  await page.goto('/#course=dg&theory=sprint&print=45')
  await expect(page.getByTestId('sprint-print-fact')).toHaveCount(28)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByTestId('sprint-print')).toBeVisible()
  await expect(page.getByTestId('theory-print')).toHaveCount(0)
  clean()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('a chapter, a Try it, a topic test, the sprint and a case of the mock fit the screen', async ({ page }) => {
    const clean = watchErrors(page)
    const walk = async (tag: string) => {
      await page.goto('/#course=dg&theory=ch5')
      await expect(page.getByTestId('theory')).toBeVisible()
      await expect(page.locator('.th-fig svg').first()).toBeVisible()
      expect(await sideways(page), `${tag} chapter`).toBeLessThanOrEqual(0)
      await page.goto('/#course=dg&theory=ch5&tab=try')
      await choose(page, tryIt.tasks.find((t) => t.chapter === 5)!, true)
      await expect(page.getByTestId('pick-why').first()).toContainText('Right.')
      expect(await sideways(page), `${tag} try`).toBeLessThanOrEqual(0)
      await page.goto('/#course=dg&test=dg-levels')
      await page.locator('.mk-opt').first().click()
      await page.getByTestId('test-check').click()
      await expect(page.getByTestId('test-verdict')).toBeVisible()
      expect(await sideways(page), `${tag} test`).toBeLessThanOrEqual(0)
      await page.goto('/#course=dg&theory=sprint')
      if (await page.getByTestId('sprint-60').isVisible()) await page.getByTestId('sprint-60').click()
      await page.getByTestId('sprint-show').click()
      await expect(page.getByTestId('sprint-answer')).toBeVisible()
      expect(await sideways(page), `${tag} sprint`).toBeLessThanOrEqual(0)
      await page.getByTestId('sprint-knew').click()
      await page.goto('/#mock=dg&exam=dg-exam&seed=3')
      const chips = page.getByTestId('mock-chips').getByRole('button')
      await expect(chips).toHaveCount(36)
      await chips.nth(30).click()
      await page.getByTestId('mock-case-toggle').click()
      await expect(page.getByTestId('mock-case-body')).toBeVisible()
      expect(await sideways(page), `${tag} case`).toBeLessThanOrEqual(0)
    }
    await walk('online')
    await shot(page, 'phone-case')
    clean()
  })
})

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow', viewport: { width: 390, height: 844 }, hasTouch: true })
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium cuts a service worker off the network')

  test('after one visit to the first page, every part of the course opens from its address with no network', async ({ page, context }) => {
    // the workbench behind the course asks for DuckDB's 35 MB engine; it is kept only once it has been used, and no part of
    // the course needs it, so its failed load with no network is expected
    const engine = /duckdb-\w+-[\w-]+\.wasm$/
    const clean = watchErrors(page, engine)
    // one online visit, to the start of the theory only: nothing else of the course has been opened
    await page.goto('/#course=dg&theory=1')
    await expect(page.getByTestId('theory')).toBeVisible()
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await context.setOffline(true)
    const fresh = await context.newPage()
    const cleanFresh = watchErrors(fresh, engine)
    await fresh.goto('/#course=dg&theory=ch3')
    await expect(fresh.locator('.th-fig svg').first()).toBeVisible()
    await fresh.goto('/#course=dg&theory=ch3&tab=try')
    await choose(fresh, tryIt.tasks.find((t) => t.chapter === 3)!, true)
    await expect(fresh.getByTestId('pick-why').first()).toContainText('Right.')
    await fresh.goto('/#course=dg&test=dg-principles')
    await fresh.locator('.mk-opt').first().click()
    await fresh.getByTestId('test-check').click()
    await expect(fresh.getByTestId('test-verdict')).toBeVisible()
    await fresh.goto('/#course=dg&theory=sprint')
    await fresh.getByTestId('sprint-60').click()
    await expect(fresh.getByTestId('sprint-question')).toBeVisible()
    await fresh.goto('/#mock=dg')
    await fresh.getByTestId('preset-exam').click()
    await expect(fresh.getByTestId('mock-chips').getByRole('button')).toHaveCount(36)
    await fresh.reload()
    await expect(fresh.getByTestId('mock-chips').getByRole('button')).toHaveCount(36)
    cleanFresh()
    clean()
  })
})

test(`the facts file is the one the page reads`, () => {
  expect(sprintFile.facts).toHaveLength(36)
})
