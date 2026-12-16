// A first visit by a mock exam link (a QR code in class): the exam opens, the "Welcome to Quaera Lab" dialog does not cover it.
// Then, in the same tab, a practice page gives way to the mock page when the address changes to it.
import { expect, test } from '@playwright/test'

const welcome = (page: import('@playwright/test').Page) => page.getByRole('dialog', { name: /Welcome to Quaera Lab/ })

for (const course of ['dbms', 'dm']) {
  test(`#mock=${course} on a first visit: no welcome dialog`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`/#mock=${course}`)
    await expect(page.locator('.mk-root')).toBeVisible()
    await expect(page.getByRole('banner').getByText(/DuckDB [\d.]+ · /)).toBeVisible()
    await expect(welcome(page)).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test('the plain page still welcomes a first visit', async ({ page }) => {
  await page.goto('/')
  await expect(welcome(page)).toBeVisible()
})

test('from an open practice page, the address #mock=dbms shows the mock exam', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByRole('banner').getByText(/DuckDB [\d.]+ · /)).toBeVisible()
  await page.evaluate(() => (location.hash = '#mock=dbms'))
  await expect(page.locator('.mk-root')).toBeVisible()
  await expect(page.locator('.mk-root')).toBeInViewport({ ratio: 0.9 })
  const top = await page.evaluate(() => {
    const m = document.querySelector('.mk-root')!.getBoundingClientRect()
    return document.elementFromPoint(m.left + m.width / 2, m.top + 120)?.closest('.mk-root') !== null
  })
  expect(top, 'the mock page is the one on top').toBe(true)
})
