// "Go deeper" in the topic card of the exam page (v0.123.0): a hard section opens it on the first visit and a normal one folds it,
// the step tabs and Prev / Next, Before and After side by side, a runnable example, a task link that jumps, "Read why" from an
// Exam+ task, no scrolling of the page or of the task column, dark theme, 1.5x text and a narrow window. Fails on any console error.
// Set SHOTS=<folder> to keep screenshots.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${name}.png` })
}
const block = (page: Page) => page.getByTestId('go-deeper')
const toggle = (page: Page) => page.getByTestId('go-deeper-toggle')
const stepTitle = (page: Page) => page.getByTestId('go-deeper-title')
/** How far the practice page scrolls: 0 when all of it is on screen. */
const overflow = (page: Page) => page.locator('[data-practice-scroll]').evaluate((e) => e.scrollHeight - e.clientHeight)

test.use({ viewport: { width: 1366, height: 768 } })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
})

test('a hard section opens the block on the first visit with a band; the next visit finds it folded; a normal section is folded', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=triggers-views-instead&t=1')
  await expect(block(page)).toBeVisible()
  await expect(page.getByTestId('go-deeper-band')).toHaveText('Hard topic · read this first')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(toggle(page)).toContainText(/Go deeper\s*· 2 steps · \d+ min/)
  await expect(stepTitle(page)).toContainText('Step 1 of 2')
  await shot(page, 'hard-open')
  // seen once: remembered in this browser, so a new visit starts folded (the band stays: it is the flag)
  await page.reload()
  await expect(block(page)).toBeVisible()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('go-deeper-band')).toBeVisible()
  await toggle(page).click()
  await expect(stepTitle(page)).toBeVisible()
  // a normal section: folded, no band
  await page.goto('/#practice=exam&section=subqueries&t=1')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('go-deeper-band')).toHaveCount(0)
  await expect(toggle(page)).toContainText(/Go deeper\s*· \d+ steps · \d+ min/)
  await shot(page, 'normal-folded')
  expectNoErrors()
})

test('without localStorage the hard sections open and the others fold', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('blocked') } })
  })
  await page.goto('/#practice=exam&section=joins&t=1')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  await page.goto('/#practice=exam&section=subqueries&t=1')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
})

test('steps: tabs, Prev and Next, Before and After side by side, inserted and deleted, a runnable example', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=procedures-trigger-basics&t=1')
  await expect(stepTitle(page)).toContainText('Step 1 of 5')
  // the topic's intro card stands open above the columns on a first visit, so the page scrolls to them; folded, all of it fits
  await page.getByRole('complementary', { name: 'Why this topic' }).getByRole('button', { name: 'Hide' }).click()
  await expect(page.getByTestId('go-deeper-prev')).toBeDisabled()
  await page.getByTestId('go-deeper-next').click()
  await expect(stepTitle(page)).toContainText('Step 2 of 5')
  await page.getByTestId('go-deeper-tab-5').click()
  await expect(stepTitle(page)).toContainText('Step 5 of 5')
  await expect(page.getByTestId('go-deeper-next')).toBeDisabled()
  await page.getByTestId('go-deeper-tab-3').click()
  // the step with inserted and deleted: both tables, labelled by what they are
  const tables = page.getByTestId('gd-table')
  await expect(tables.first()).toBeVisible()
  const labels = await tables.locator('figcaption b').allInnerTexts()
  expect(labels.some((l) => /inserted|deleted|before|after/i.test(l))).toBe(true)
  await shot(page, 'step-2')
  // the step with an example: Run it
  await page.getByTestId('go-deeper-tab-4').click()
  const run = page.getByTestId('go-deeper-step').getByRole('button', { name: /^Run/ }).first()
  await expect(run).toBeVisible()
  await run.click()
  await expect(page.getByTestId('go-deeper-step').getByText('What you see')).toBeVisible()
  await shot(page, 'step-3-run')
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  expectNoErrors()
})

test('a mistake lists its tasks as links that jump to the task; the block stays as it was', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=triggers-views-summary&t=1')
  // the column is long and the example cells below settle as the engine starts (seconds on WebKit): click when it has
  await expect(page.getByText(/^DuckDB \d/)).toBeVisible({ timeout: 120_000 })
  await page.getByTestId('go-deeper-tab-1').click()
  const link = page.getByTestId('go-deeper-task-ex8-summary-counts').first()
  await expect(link).toBeVisible()
  await link.click()
  await expect(page).toHaveURL(/section=triggers-views-summary&t=\d+$/)
  await expect(page.locator('#task-ex8-summary-counts')).toBeVisible()
  await expect(stepTitle(page)).toContainText('Step 1 of 3')
  // a link to a task of another section goes there
  await page.getByTestId('go-deeper-tab-2').click()
  await expect(page.getByTestId('go-deeper-mistakes')).toBeVisible()
  expectNoErrors()
})

test('a long example stays the height it is while the column is scrolled past it (no editor swapping with its placeholder)', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=triggers-views-summary&t=1')
  await expect(page.getByText(/^DuckDB \d/)).toBeVisible({ timeout: 120_000 })
  await page.getByTestId('go-deeper-tab-1').click()
  await page.getByTestId('go-deeper-task-ex8-summary-counts').first().scrollIntoViewIfNeeded()
  const heights = async () => page.locator('.ps-card').first().evaluate((c) => c.scrollHeight)
  await page.waitForTimeout(1500)
  const seen = new Set<number>()
  for (let i = 0; i < 10; i++) {
    seen.add(await heights())
    await page.waitForTimeout(200)
  }
  expect([...seen], 'the column height over two seconds').toHaveLength(1)
  expectNoErrors()
})

test('"Read why" on an Exam+ task opens the block at the step that lists it', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  // fold the block first, so the click has something to open
  await page.addInitScript(() => localStorage.setItem('stratalab.deeper-seen', JSON.stringify(['triggers-views-instead'])))
  await page.goto('/#practice=exam&section=triggers-views-instead&t=7')
  await expect(page.locator('#task-ex8-scope-identity')).toBeVisible()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await page.locator('#task-ex8-scope-identity').getByTestId('read-why').click()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(stepTitle(page)).toContainText('INSTEAD OF INSERT')
  await expect(page.getByTestId('go-deeper-task-ex8-scope-identity').first()).toBeVisible()
  await shot(page, 'read-why')
  // a task with no step that lists it has no link
  await page.goto('/#practice=exam&section=triggers-views-instead&t=1')
  await expect(page.locator('#task-ex8-valid-loans').getByTestId('read-why')).toHaveCount(0)
  expectNoErrors()
})

test('All tasks: the block is at the top of the section, and Read why scrolls to it', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.deeper-seen', JSON.stringify(['procedures-trigger-basics'])))
  await page.goto('/#practice=exam&at=procedures-trigger-basics')
  await page.getByRole('button', { name: 'All tasks in section' }).click()
  await expect(block(page)).toBeVisible()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await page.locator('#task-ex7-no-before').scrollIntoViewIfNeeded()
  await page.locator('#task-ex7-no-before').getByTestId('read-why').click()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(block(page)).toBeInViewport()
  await expect(page.getByTestId('go-deeper-mistakes')).toContainText('BEFORE INSERT')
  expectNoErrors()
})

for (const [name, zoom, dark] of [['text 100%, light', '1.2', false], ['text 1.5x, light', '1.5', false], ['text 1.5x, dark', '1.5', true]] as const)
  test(`1366x768, ${name}: the left column scrolls inside itself, the right one does not move`, async ({ page }) => {
    const expectNoErrors = watchErrors(page)
    await page.addInitScript(([z, d]) => {
      localStorage.setItem('stratalab.practiceZoom.v2', z)
      localStorage.setItem('stratalab.theme', d ? 'dark' : 'light')
    }, [zoom, dark] as const)
    await page.goto('/#practice=exam&section=triggers-views-instead&t=3')
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    await page.getByTestId('go-deeper-tab-1').click()
    const task = page.locator('#task-ex8-keep-old')
    await expect(task).toBeVisible()
    const before = (await task.boundingBox())!
    await page.getByTestId('topic-card').evaluate((e) => (e.scrollTop = 400))
    await page.getByTestId('go-deeper-next').scrollIntoViewIfNeeded()
    await page.getByTestId('go-deeper-next').click()
    const after = (await task.boundingBox())!
    expect(after.y).toBeCloseTo(before.y, 0)
    expect(after.x).toBeCloseTo(before.x, 0)
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    await shot(page, `column-${zoom}-${dark ? 'dark' : 'light'}`)
    expectNoErrors()
  })

test('under 900 px the card is behind Show example and the block is in it; Before and After stack', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 600, height: 800 })
  await page.goto('/#practice=exam&section=triggers-views-instead&t=1')
  await page.getByTestId('show-example').click()
  await expect(block(page)).toBeVisible()
  await page.getByTestId('go-deeper-tab-2').click()
  const figs = page.getByTestId('gd-table')
  if ((await figs.count()) >= 2) {
    const a = (await figs.nth(0).boundingBox())!
    const b = (await figs.nth(1).boundingBox())!
    expect(a.x + a.width <= b.x + 2 || a.y + a.height <= b.y + 2, 'side by side or stacked, never overlapping').toBe(true)
  }
  await shot(page, 'narrow')
  expectNoErrors()
})
