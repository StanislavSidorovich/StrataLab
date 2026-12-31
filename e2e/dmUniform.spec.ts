// v0.170.0: one Data Mining entry in the Courses menu (like DBMS), a hint on Calculation practice, (item 1). Chromium; E2E_PORT=4823.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

const courses = (page: Page) => page.getByRole('button', { name: 'Courses', exact: true })
const mode = (page: Page) => page.getByTestId('dm-rail')

test('Courses menu: one Data Mining entry plus the mock, like DBMS; the rail hints what Calculation practice is', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await courses(page).click()
  const m = page.getByRole('menu', { name: 'Courses' })
  // two entries a course (the course page and its mock), DBMS, DM, BPM, DG and BI, then Verify the answer keys (v0.171.0)
  await expect(m.getByRole('menuitem')).toHaveCount(11)
  await expect(m.getByRole('menuitem', { name: /Data Mining/ })).toHaveCount(2)
  await expect(m.getByRole('menuitem', { name: /^Data Mining: theory and practice/ })).toBeVisible()
  await expect(m.getByRole('menuitem', { name: /^Mock exam: Data Mining/ })).toBeVisible()
  for (const gone of [/^Study cards/, /^Whole project/, /^Calculation practice/]) await expect(m.getByRole('menuitem', { name: gone })).toHaveCount(0)
  await m.getByRole('menuitem', { name: /^Data Mining: theory and practice/ }).click()
  await expect(page).toHaveURL(/#course=dm$/)
  await expect(page.getByTestId('dm-rail-calc-note')).toContainText(/by hand.*scaling.*support and confidence.*SOM.*Lie Factor.*imputation/i)
  done()
})
