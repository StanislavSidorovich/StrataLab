// Clean, Connect and `#courses` are at the end. The Model step of the build page on a Full HD laptop at 125% (1536 x 730): the drawing, the checks and the main
// button are in sight without scrolling the page, through both passes. The learner's own run, not the demo (its banner
// takes a row of the window), made by filling the steps before Model in demo mode and moving the state over.
import { expect, test, type Page } from '@playwright/test'

test.use({ viewport: { width: 1536, height: 730 } })

const noPageScroll = async (page: Page, state: string) => {
  await expect.poll(() => page.locator('.build-body').evaluate((e) => e.scrollHeight - e.clientHeight), { message: `page scroll, ${state}`, timeout: 10_000 }).toBeLessThanOrEqual(0)
}

/** Fills the steps before `step` in demo mode, then opens that state as the learner's own run. */
async function ownRun(page: Page, step: 'clean' | 'model' | 'dashboard') {
  await page.goto('about:blank')
  await page.goto('/#build=kaiyo-sales&demo=1')
  await page.getByTestId(`fill-to-${step}`).click()
  await page.waitForFunction((s) => JSON.parse(localStorage.getItem('stratalab.build.kaiyo-sales.demo') ?? '{}').open === s, step)
  await expect(page.getByTestId(`build-step-${step}`)).toBeVisible()
  await page.evaluate(() => localStorage.setItem('stratalab.build.kaiyo-sales', localStorage.getItem('stratalab.build.kaiyo-sales.demo')!))
  await page.goto('about:blank')
  await page.goto('/#build=kaiyo-sales')
}

test('Model step fits the height of a laptop: linking by hand', async ({ page }) => {
  await ownRun(page, 'model')
  const model = page.getByTestId('build-model')
  await expect(model.getByTestId('link-canvas')).toBeVisible()

  const main = model.getByTestId('link-create')
  const line = model.getByTestId('link-line')
  await noPageScroll(page, 'nothing linked')
  await expect(main).toBeInViewport({ ratio: 1 })
  // a column is still a target one can hit and read
  const row = (await model.getByTestId('link-col-clean_sales-sku_code').boundingBox())!
  expect(row.height).toBeGreaterThanOrEqual(24)

  // the longest state of the panel: a failing pair, both hints and the SQL
  await model.getByTestId('link-col-clean_customers-city').click()
  await model.getByTestId('link-col-clean_regions-region_name').click()
  await expect(line).toHaveAttribute('data-key', 'unmatched')
  await expect(line).toBeInViewport()
  for (let i = 0; i < 2; i++) await model.getByRole('button', { name: /hint/i }).click()
  await model.getByTestId('link-panel').getByText('Show the SQL').click()
  await noPageScroll(page, 'error, hints and SQL')
  await expect(main).toBeInViewport({ ratio: 1 })

  // the folded columns come back on a click
  await model.getByTestId('link-more-many').click()
  await expect(model.getByTestId('link-pick-many-customer_id')).toBeVisible()

  // a pair of boxes that are not neighbours: the line goes under the boxes
  await page.keyboard.press('Escape')
  await model.getByTestId('link-slot-many').locator('select').selectOption('')
  await model.getByTestId('link-slot-one').locator('select').selectOption('')
  await model.getByTestId('link-col-clean_products-product_id').click()
  await model.getByTestId('link-col-clean_regions-region_id').click()
  await expect(model.getByTestId('link-line-pending').locator('path')).toHaveAttribute('d', /V 270/)

})

// a test of its own: a second load in one context can find the saved database still held (WebKit)
test('Model step fits the height of a laptop: the star', async ({ page }) => {
  const model = page.getByTestId('build-model')
  const main = model.getByTestId('link-create')
  // with the links the demo fills in
  await ownRun(page, 'dashboard')
  await page.getByRole('button', { name: /Model/ }).first().click()
  await expect(model.getByTestId('model-nums')).toBeVisible()
  await noPageScroll(page, 'all linked')
  await expect(model.getByRole('button', { name: /Open star/ })).toBeInViewport({ ratio: 1 })
  await model.getByRole('button', { name: 'Remove link F2' }).click()
  await noPageScroll(page, 'half linked')
  await expect(main).toBeInViewport({ ratio: 1 })
})

test('Clean fits the height of a laptop, with Check in sight', async ({ page }) => {
  await ownRun(page, 'clean')
  const clean = page.getByTestId('build-clean')
  await expect(clean.getByTestId('clean-queries')).toBeVisible()
  await noPageScroll(page, 'the watched problem')
  const next = clean.getByTestId('watch-next')
  for (let i = 0; i < 5; i++) {
    await expect(next).toBeEnabled()
    await next.click()
  }
  await noPageScroll(page, 'watched to the end')
  await clean.getByTestId('watch-now-you').click()
  await expect(clean.getByTestId('clean-check-P1')).toBeInViewport({ ratio: 1 })
  await noPageScroll(page, 'the first problem')
  await clean.getByTestId('clean-check-P1').click()
  await noPageScroll(page, 'a wrong answer')
})

test('Connect shows the dirty rows and the Connect buttons without scrolling', async ({ page }) => {
  await page.goto('/#build=kaiyo-sales')
  const card = (id: string) => page.getByTestId(`build-source-${id}`)
  const cell = (id: string, text: string) => card(id).getByRole('cell', { name: text, exact: true })
  await expect(card('regions').locator('table')).toBeVisible()

  // three ways of writing a date, a decimal comma, and one prefecture sent twice
  // (0.99: WebKit under a zoomed root reports 0.999 for a cell that is whole)
  for (const text of ['2024-1-1', '2024-01-15', '01.01.2024', '381,99']) await expect(cell('sales', text).first()).toBeInViewport({ ratio: 0.99 })
  await expect(cell('regions', 'R-03')).toHaveCount(2)
  for (const c of await cell('regions', 'R-03').all()) await expect(c).toBeInViewport({ ratio: 0.99 })
  for (const id of ['sales', 'customers', 'products', 'regions']) await expect(card(id).getByRole('button', { name: 'Connect' })).toBeInViewport({ ratio: 1 })
  await noPageScroll(page, 'nothing connected')

  // the other rows are a scroll away inside the card, from the keyboard too
  await expect(card('sales').getByTestId('table-rows-hint')).toHaveText(/5 of 10 rows/)
  const rows = card('sales').getByRole('region')
  await rows.focus()
  await page.keyboard.press('End')
  await expect.poll(() => rows.evaluate((e) => e.scrollTop)).toBeGreaterThan(0)
  await page.keyboard.press('Home')

  for (const id of ['sales', 'customers', 'products', 'regions']) {
    await card(id).getByRole('button', { name: 'Connect' }).click()
    await expect(card(id).getByText(/Connected as/)).toBeVisible()
  }
  for (const c of await cell('regions', 'R-03').all()) await expect(c).toBeInViewport({ ratio: 0.99 })
  await expect(cell('sales', '381,99').first()).toBeInViewport({ ratio: 0.99 })
})

test('Courses: the links of both rows of cards are in sight', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/#courses')
  await expect(page.getByTestId('course-size')).toHaveText(Array(5).fill(/questions$/))
  for (const link of await page.getByTestId('course-special').all()) await expect(link).toBeInViewport({ ratio: 1 })
})
