// The exam prep page must not make the browser page taller than the window: v0.151 left an empty band under the columns because
// absolutely placed bits (sr-only labels) of the scrolling columns were not clipped by them (static position) and stretched the
// page to thousands of px. In a 1600x1150 window the document has to be exactly as tall as the window, in the section list, in a
// task, with the Why card folded, with Hide theory, in the inline test, at 1366x768 and 375x812, and after a resize.
import { expect, test, type Page } from '@playwright/test'

const docOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)

const pages = [
  ['section library, task 3', '#practice=exam&section=library&t=3'],
  ['section 0 (short)', '#practice=exam&section=library&t=1'],
  ['joins (long, Why card open)', '#practice=exam&at=joins'],
  ['all topics', '#practice=exam'],
  ['inline test', '#practice=exam&at=joins&test=1&seed=3'],
] as const

for (const [w, h] of [[1600, 1150], [1366, 768], [375, 812]] as const) {
  test(`the page ends with the window at ${w}x${h}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width: w, height: h })
    for (const [name, hash] of pages) {
      await page.goto(`/${hash}`)
      await expect(page.getByTestId('sql-practice')).toBeVisible()
      await page.waitForTimeout(1500)
      expect(await docOverflow(page), name).toBeLessThan(120)
    }
    expect(errors).toEqual([])
  })
}

test('Hide theory, a folded Why card and a resize from tall to short keep the page the height of the window', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1150 })
  await page.goto('/#practice=exam&at=joins')
  await expect(page.getByTestId('why-card').and(page.locator(':visible'))).toBeVisible()
  await page.getByTestId('why-card').and(page.locator(':visible')).getByTestId('why-toggle').click()
  await page.getByRole('button', { name: /Hide theory/ }).and(page.locator(':visible')).first().click()
  await page.waitForTimeout(500)
  expect(await docOverflow(page)).toBeLessThan(120)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.waitForTimeout(500)
  expect(await docOverflow(page)).toBeLessThan(120)
  await page.setViewportSize({ width: 1600, height: 1150 })
  await page.waitForTimeout(500)
  expect(await docOverflow(page)).toBeLessThan(120)
})
