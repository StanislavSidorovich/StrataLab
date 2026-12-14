// "Try it" blocks under the notes of the exam page (sections 7 and 8): a ready script with its own Run, the result and the
// trigger trace right under it, the same result on a second Run (the tables are put back), "0 rows" for an empty result, an
// error shown in the block itself, and a 375 px window where nothing overflows. Fails on any console error or page error.
// Set SHOTS=<folder> to keep screenshots.
import { mkdirSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
/** The page as it is, with `at` brought to the top of the column that scrolls (a block is taller than the window). */
async function shot(page: Page, at: Locator, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await at.evaluate((e) => e.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: `${dir}/${name}.png` })
}
const tryIt = (page: Page, title: string) => page.getByTestId('try-it').filter({ hasText: title })
const run = (block: ReturnType<typeof tryIt>) => block.getByRole('button', { name: 'Run', exact: true }).click()

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
})

test('Try it: the result and the trigger trace show under the block, a second Run gives the same, 0 rows is not an error', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 1000 })
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&task=ex7-log-insert')
  await expect(page.getByTestId('topic-card')).toBeVisible()
  const card = page.getByTestId('topic-card')
  await expect(card.getByTestId('try-it')).toHaveCount(4)

  const insert = tryIt(page, 'INSERT: ')
  await insert.scrollIntoViewIfNeeded()
  await run(insert)
  await expect(insert.getByTestId('run-output')).toContainText('inserted: 1, deleted: 0')
  await expect(insert.getByTestId('trigger-trace').getByTestId('trace-firing')).toHaveCount(1)
  await expect(insert.getByText('What you see:')).toBeVisible()
  await shot(page, insert, 'try-it-desktop')
  await shot(page, insert.getByTestId('run-output'), 'try-it-desktop-result')
  // the same again: the tables were put back, so there is still one row to insert and one line, not two
  await run(insert)
  await expect(insert.getByTestId('run-output')).toContainText('inserted: 1, deleted: 0')
  await expect(insert.getByTestId('run-output').getByText('inserted: 1, deleted: 0')).toHaveCount(1)
  await expect(insert.getByTestId('trigger-trace').getByTestId('trace-firing')).toHaveCount(1)

  // one statement, one firing, also for no row; the last query has no rows
  const once = tryIt(page, 'Once per statement')
  await once.scrollIntoViewIfNeeded()
  await run(once)
  await expect(once.getByTestId('run-output')).toContainText('inserted: 3, deleted: 0')
  await expect(once.getByTestId('run-output')).toContainText('inserted: 0, deleted: 0')
  await expect(once).toContainText('0 rows')
  await expect(once.getByTestId('trigger-trace').getByTestId('trace-firing')).toHaveCount(2)

  // an error stays in the block: no toast over the buttons
  const del = tryIt(page, 'DELETE: ')
  await del.scrollIntoViewIfNeeded()
  await del.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText('SELECT * FROM exam.no_such_table;')
  await page.keyboard.press('Escape')
  await run(del)
  await expect(del).toContainText(/no_such_table|Invalid object/)
  await expect(page.locator('[role="alert"], [data-testid="toast"]')).toHaveCount(0)
  expectNoErrors()
})

test('Try it with a procedure and with a view', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&task=ex7-lend')
  const out = tryIt(page, 'OUTPUT hands a value back')
  await out.scrollIntoViewIfNeeded()
  await run(out)
  await expect(out.getByTestId('run-output')).toContainText('with OUTPUT: 4')
  await expect(out.getByTestId('run-output')).toContainText('without OUTPUT: NULL')
  await page.goto('/#practice=exam&task=ex8-view-authors')
  const view = tryIt(page, 'A simple view can be updated')
  await view.scrollIntoViewIfNeeded()
  await run(view)
  await expect(view).toContainText('19.90')
  expectNoErrors()
})

test('Try it on a phone: the block fits the window and still runs', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&task=ex7-log-insert')
  const toggle = page.getByTestId('show-example')
  await expect(toggle).toBeVisible()
  await toggle.click()
  const insert = tryIt(page, 'INSERT: ')
  await insert.scrollIntoViewIfNeeded()
  await run(insert)
  await expect(insert.getByTestId('run-output')).toContainText('inserted: 1, deleted: 0')
  const box = await insert.boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(375)
  // nothing inside sticks out of the block, and the page has no sideways scroll
  const wider = await insert.evaluate((e) => [...e.querySelectorAll('*')].filter((c) => c.getBoundingClientRect().right > e.getBoundingClientRect().right + 1 && !c.closest('.overflow-x-auto, .cm-scroller, [style*="overflow"], .gd-scroll')).map((c) => c.tagName + '.' + c.className).slice(0, 5))
  expect(wider).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await shot(page, insert, 'try-it-375-top')
  await shot(page, insert.getByTestId('run-output'), 'try-it-375-result')
  expectNoErrors()
})
