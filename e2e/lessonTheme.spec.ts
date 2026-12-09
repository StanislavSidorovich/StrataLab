// The lesson screen's own dark / light (v0.110.0, after the class of 2026-12-09): a switch in the lesson's top line, kept in this
// browser apart from Lab's theme; leaving the lesson gives Lab's theme back; without localStorage it still switches, for the page load.
import { expect, test } from '@playwright/test'

const PLAN = '/#lesson=sql&plan=shop&i=3'
const dark = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.classList.contains('dark'))

test('the lesson switches to dark, keeps it after a reload, and Exit gives the workbench its own light theme', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('stratalab.theme', 'light')
      sessionStorage.setItem('seeded', '1')
    }
  })
  await page.goto(PLAN)
  const sw = page.getByTestId('lesson-theme')
  await expect(sw).toHaveText(/Dark/)
  expect(await dark(page)).toBe(false)
  await sw.click()
  await expect(sw).toHaveText(/Light/)
  await expect.poll(() => dark(page)).toBe(true)
  expect(await page.evaluate(() => localStorage.getItem('stratalab.lesson.theme'))).toBe('dark')
  expect(await page.evaluate(() => localStorage.getItem('stratalab.theme'))).toBe('light') // Lab's own is untouched
  await page.reload()
  await expect.poll(() => dark(page)).toBe(true)
  await page.getByRole('button', { name: 'Exit lesson' }).click()
  await page.getByRole('button', { name: 'Exit lesson' }).click() // the plan builder, then the workbench
  await expect.poll(() => dark(page)).toBe(false)
})

test('with localStorage refused the switch still works for this page load', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('denied') } })
  })
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto(PLAN)
  await page.getByTestId('lesson-theme').click()
  await expect.poll(() => dark(page)).toBe(true)
})
