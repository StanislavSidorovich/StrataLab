// Every Practice / Courses / Projects menu entry closes the course or mock page on top and opens its own target, and the
// address follows. Chromium; E2E_PORT=4834 keeps other sessions' servers alone. Fails on any console error.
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

// a course's pages other than its theory are on the Courses page: the menu leads there, the card leads on
const card = async (page: Page, menu: string, link: string) => {
  await pick(page, menu, /^All courses$/)
  await page.getByRole('link', { name: link, exact: true }).click()
}

const pick = async (page: Page, menu: string, item: RegExp) => {
  // the header folds the three buttons into one "Practice" menu when they do not fit (it does on a practice page)
  await page.waitForTimeout(400) // the fold is measured after layout
  const own = page.locator(`[data-menu-button="${menu}"]`)
  await (((await own.count()) ? own : page.locator('[data-menu-button="Practice"]')).first()).click()
  await page.getByRole('menuitem', { name: item }).click()
}

test('Data Mining course page → Database Development: the course closes, the practice opens, Back is sane', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  await card(page, 'Courses', 'Study cards and questions')
  await expect(page.getByTestId('course-parts')).toBeVisible()
  await card(page, 'Courses', 'SQL practice')
  await expect(page).toHaveURL(/#practice=exam/)
  await expect(page.locator('.mk-root')).toHaveCount(0)
  await expect(page.getByTestId('sql-switch')).toBeVisible()
  // Back leaves the page quietly: either the course page or the start, never a broken half state
  await page.goBack()
  await expect(page.getByTestId('practice-menu')).toBeVisible()
  done()
})

test('a mock exam on top gives way to the other pages too', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#mock=dbms')
  await expect(page.locator('.mk-root')).toBeVisible()
  await pick(page, 'Practice', /^Python practice|Python/)
  await expect(page).toHaveURL(/#practice=python/)
  await expect(page.locator('.mk-root')).toHaveCount(0)
  await card(page, 'Courses', 'Mock exam: Data Mining')
  await expect(page).toHaveURL(/#mock=dm/)
  await card(page, 'Courses', 'Study cards and questions')
  await expect(page).toHaveURL(/#course=dm$/)
  await expect(page.getByTestId('course-parts')).toBeVisible()
  await pick(page, 'Projects', /^Build it by hand/)
  await expect(page).toHaveURL(/#build=kaiyo-sales/)
  await expect(page.locator('.mk-root')).toHaveCount(0)
  // the trigger project, and away from it
  await pick(page, 'Projects', /^Trigger project: River Kayaks/)
  await expect(page).toHaveURL(/#project=kayaks/)
  await expect(page.getByTestId('project-page')).toBeVisible()
  await pick(page, 'Projects', /^Data pipeline: an overview/)
  await expect(page).toHaveURL(/#pipeline=/)
  await expect(page.getByTestId('project-page')).toHaveCount(0)
  done()
})

test('Database Development open → Courses → Data Mining opens the course page', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('sql-switch')).toBeVisible()
  await card(page, 'Courses', 'Study cards and questions')
  await expect(page).toHaveURL(/#course=dm$/)
  await expect(page.getByTestId('course-parts')).toBeVisible()
  await card(page, 'Courses', 'Mock exam: Database Management Systems')
  await expect(page).toHaveURL(/#mock=dbms/)
  await expect(page.getByTestId('course-parts')).toHaveCount(0)
  done()
})

test('the folded Practice menu switches both ways at a narrow width', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 700, height: 800 })
  await page.goto('/#course=dm')
  await expect(page.getByTestId('course-parts')).toBeVisible()
  const folded = page.locator('[data-menu-button="Practice"]')
  await expect(folded).toBeVisible()
  await expect(page.locator('[data-menu-button="Courses"]')).toHaveCount(0)
  await folded.click()
  await page.getByRole('menuitem', { name: 'All courses' }).click()
  await page.getByRole('link', { name: 'SQL practice' }).click()
  await expect(page).toHaveURL(/#practice=exam/)
  await expect(page.getByTestId('course-parts')).toHaveCount(0)
  await folded.click()
  await page.getByRole('menuitem', { name: 'All courses' }).click()
  await page.getByRole('link', { name: 'Study cards and questions' }).click()
  await expect(page).toHaveURL(/#course=dm$/)
  await expect(page.getByTestId('course-parts')).toBeVisible()
  done()
})
