// The "Tables used" strip on the projector (`#lesson=sql&plan=shop`, steps 2 and 8, v0.97.3) at 1366x768 in Board mode, on the production build:
// open by default with 2 rows of each table the question names (as under a pack question), no sideways scroll of the page, the choice is kept on the next step.
import { expect, test, type Page } from '@playwright/test'

test.use({ viewport: { width: 1366, height: 768 } })

const noPageScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth && document.body.scrollWidth <= document.documentElement.clientWidth)

test('Tables used: open with 2 rows each, fits the board, remembered when folded', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#lesson=sql&plan=shop&i=2')
  await page.getByLabel('Board mode').check()
  const strip = page.getByTestId('tables-used')
  await expect(strip).toBeVisible()
  await expect(strip.locator('summary')).toContainText('Tables used: ')
  expect(await strip.evaluate((d: HTMLDetailsElement) => d.open)).toBe(true) // open by default, as under a pack's questions
  // only the tables the question names, each with its key and 2 rows
  const samples = strip.locator('.pack-sample')
  await expect(samples.first()).toBeVisible()
  const names = await samples.evaluateAll((els) => els.map((e) => e.getAttribute('data-table')))
  expect(names.length).toBeGreaterThan(0)
  expect(names.length).toBeLessThan(4)
  await expect(strip.locator('.pack-sample table tbody tr').first()).toBeVisible()
  for (const t of await samples.all()) expect(await t.locator('tbody tr').count()).toBeLessThanOrEqual(2)
  await expect(strip.locator('th.key').first()).toBeVisible()
  expect(await noPageScroll(page)).toBe(true)
  await expect(page.getByTestId('opt-A')).toBeVisible()
  await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/step2-open.png` : undefined })

  // folded by hand: the choice is remembered on the fill question (step 8)
  await strip.locator('summary').click()
  expect(await strip.evaluate((d: HTMLDetailsElement) => d.open)).toBe(false)
  await page.goto('/#lesson=sql&plan=shop&i=8')
  await page.reload()
  const strip8 = page.getByTestId('tables-used')
  await expect(strip8).toBeVisible()
  expect(await strip8.evaluate((d: HTMLDetailsElement) => d.open)).toBe(false)
  await strip8.locator('summary').click()
  await expect(strip8.locator('.pack-sample table tbody tr').first()).toBeVisible()
  await expect(page.getByTestId('fill-code')).toBeVisible()
  expect(await noPageScroll(page)).toBe(true)
  expect(errors).toEqual([])
})
