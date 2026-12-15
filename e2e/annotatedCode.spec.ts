// Annotated code in "Go deeper" and in Try it blocks (v0.131): a note beside each line, "Hide notes" remembered, the note under its
// line in a narrow column, Run and Copy give the plain code, mini tasks with Show answer, the flow boxes. Fails on any console error.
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
/** 7.1 is not a hard topic: its block starts folded, so open it. */
const openDeep = async (page: Page) => {
  const t = page.getByTestId('go-deeper-toggle')
  await expect(t).toBeVisible()
  if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click()
}
const tab = (page: Page, n: number) => page.getByTestId(`go-deeper-tab-${n}`).click()
const step = (page: Page) => page.getByTestId('go-deeper-step')

test.use({ viewport: { width: 1366, height: 768 }, permissions: ['clipboard-read', 'clipboard-write'] })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
})

test('a note sits beside its line; Hide notes is remembered; the plain code is what Copy gives', async ({ page, browserName }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=procedures&t=1')
  await openDeep(page)
  await expect(page.getByTestId('go-deeper-title')).toContainText('Step 1 of 3')
  const code = step(page).getByTestId('annotated-code').first()
  await expect(code).toBeVisible()
  const row = code.locator('.ac-row[data-noted]').first()
  await expect(row.locator('.ac-note')).toContainText('Make a variable')
  await code.scrollIntoViewIfNeeded()
  await shot(page, 'procedures-step1')
  // wide enough: the note is to the right of its code (a column of its own) when the topic column is wide, else under it; both are inside the row
  const c = (await row.locator('.ac-code').boundingBox())!
  const n = (await row.locator('.ac-note').boundingBox())!
  expect(n.x >= c.x + c.width - 2 || n.y >= c.y + c.height - 2, 'the note is beside or under its line').toBe(true)
  // Copy gives the code only
  if (browserName === 'chromium') {
    await code.getByTestId('annotated-copy').click()
    const text = await page.evaluate(() => navigator.clipboard.readText())
    expect(text.startsWith('DECLARE @price DECIMAL(6,2) = 24.50;')).toBe(true)
    expect(text).not.toContain('Make a variable')
  }
  // Hide notes: gone, remembered after a reload
  await code.getByTestId('notes-toggle').click()
  await expect(step(page).locator('.ac-note')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('stratalab.hide-notes'))).toBe('1')
  await page.reload()
  await page.getByTestId('go-deeper-toggle').click() // seen once, so it starts folded
  await tab(page, 1)
  await expect(step(page).locator('.ac-note')).toHaveCount(0)
  await step(page).getByTestId('notes-toggle').first().click()
  await expect(step(page).locator('.ac-note').first()).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('stratalab.hide-notes'))).toBeNull()
  expectNoErrors()
})

test('without localStorage the notes still show and the toggle works for the visit', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.localStorage
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('blocked') }, configurable: true })
    void real
  })
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=procedures&t=1')
  await openDeep(page)
  await expect(step(page).locator('.ac-note').first()).toBeVisible()
  await step(page).getByTestId('notes-toggle').first().click()
  await expect(step(page).locator('.ac-note')).toHaveCount(0)
  expectNoErrors()
})

test('Run gives the result of the plain code; a mini task hides its answer until Show answer', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=procedures&t=1')
  await expect(page.getByText(/^DuckDB \d/)).toBeVisible({ timeout: 120_000 })
  await openDeep(page)
  await tab(page, 2) // WHILE
  await step(page).getByRole('button', { name: /^Run/ }).first().click()
  await expect(step(page).getByText('What you see')).toBeVisible()
  await expect(step(page).getByText('Book #3')).toBeVisible()
  const quiz = step(page).getByTestId('gd-quiz').first()
  await expect(quiz).toContainText('Find the bug')
  await expect(quiz.getByTestId('gd-quiz-answer')).toHaveCount(0)
  await quiz.getByTestId('gd-quiz-toggle').click()
  await expect(quiz.getByTestId('gd-quiz-answer')).toContainText('CONTINUE')
  expectNoErrors()
})

test('the order of events is a numbered list of boxes', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=procedures-trigger-basics&t=1')
  await tab(page, 2)
  const flow = step(page).getByTestId('gd-flow')
  await expect(flow).toBeVisible()
  await expect(flow.locator('li')).toHaveCount(6)
  await flow.scrollIntoViewIfNeeded()
  await shot(page, 'procedures-flow')
  expectNoErrors()
})

test('section 8 at 1366x768: an annotated trigger, one step at a time', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=triggers-views&t=1')
  await expect(step(page).getByTestId('annotated-code').first()).toBeVisible()
  await step(page).getByTestId('annotated-code').first().scrollIntoViewIfNeeded()
  await shot(page, 'triggers-views-step1')
  await tab(page, 2)
  await step(page).getByTestId('annotated-code').first().scrollIntoViewIfNeeded()
  await shot(page, 'triggers-views-step3')
  await step(page).getByTestId('annotated-code').first().evaluate((e) => e.scrollIntoView({ block: 'start' }))
  await shot(page, 'triggers-views-step3-code')
  expectNoErrors()
})

test('phone width: the note goes under its line, nothing sticks out sideways', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/#practice=exam&section=triggers-views&t=1')
  await page.getByTestId('show-example').click()
  const code = step(page).getByTestId('annotated-code').first()
  await expect(code).toBeVisible()
  const row = code.locator('.ac-row[data-noted]').first()
  const c = (await row.locator('.ac-code').boundingBox())!
  const n = (await row.locator('.ac-note').boundingBox())!
  expect(n.y, 'the note is under the code').toBeGreaterThanOrEqual(c.y + c.height - 2)
  const grid = (await code.locator('.ac-grid').boundingBox())!
  expect(grid.x + grid.width).toBeLessThanOrEqual(390 + 1)
  await code.evaluate((e) => e.scrollIntoView({ block: 'start' }))
  await shot(page, 'triggers-views-phone')
  expectNoErrors()
})

test('a Try it block in section 2 shows its notes, Edit swaps them for the editor, Run still works', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&section=joins&t=1')
  await expect(page.getByText(/^DuckDB \d/)).toBeVisible({ timeout: 120_000 })
  await tab(page, 1)
  await expect(step(page).locator('.ac-note').first()).toContainText('Two columns')
  await step(page).getByRole('button', { name: /^Run/ }).first().click()
  await expect(step(page).getByText('What you see')).toBeVisible()
  await step(page).getByTestId('edit-annotated').click()
  await expect(step(page).locator('.ac-note')).toHaveCount(0)
  await expect(step(page).locator('.cm-editor').first()).toBeVisible()
  expectNoErrors()
})
