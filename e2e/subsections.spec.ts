// Sections 7 and 8 of the exam page are cut into parts (7.1 … 8.4): the left list folds them under their section, each part has its own
// card, steps and tasks, old addresses land on the same task, an unknown part falls back to its section, and a phone gets a select with
// the parts grouped. Chromium; E2E_PORT=4834. Set SHOTS=<folder> to keep screenshots. Fails on any console error.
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
const head = (page: Page) => page.getByTestId('section-head')
const parent = (page: Page, id: string) => page.locator(`[data-testid="rail-parent"][data-parent="${id}"]`)
const subs = (page: Page) => page.getByTestId('rail-sub')

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('the list folds the parts under sections 7 and 8; each part has its own count, steps and tasks', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#practice=exam')
  await expect(parent(page, 'procedures')).toBeVisible()
  await expect(parent(page, 'procedures')).toContainText('0/29')
  await expect(parent(page, 'triggers-views')).toContainText('0/18')
  await expect(subs(page)).toHaveCount(0) // folded
  await parent(page, 'procedures').click()
  await expect(parent(page, 'procedures')).toHaveAttribute('aria-expanded', 'true')
  await expect(subs(page)).toHaveCount(4)
  await expect(subs(page).nth(0)).toContainText('7.1')
  await expect(subs(page).nth(3)).toContainText('7.4')
  // unfolding from outside went to the first part
  await expect(head(page)).toContainText('7.1')
  await expect(page.getByTestId('practice-counter')).toHaveText('0 / 4 solved')
  await expect(page.getByTestId('go-deeper-toggle')).toContainText(/· 2 steps/)
  await shot(page, 'sub-7-1-1366')
  await subs(page).nth(2).click()
  await expect(head(page)).toContainText('7.3')
  await expect(page.getByTestId('practice-counter')).toHaveText('0 / 10 solved')
  await expect(page.getByTestId('go-deeper-toggle')).toContainText(/· 5 steps/)
  // 7.4 has no Try it of its own, and its card still shows
  await subs(page).nth(3).click()
  await expect(page.getByTestId('practice-counter')).toHaveText('0 / 8 solved')
  await expect(page.getByTestId('go-deeper-toggle')).toContainText(/· 2 steps/)
  // the part being read stays shown when its section is folded and unfolded again
  await parent(page, 'procedures').click()
  await expect(subs(page)).toHaveCount(0)
  await parent(page, 'triggers-views').click()
  await expect(subs(page)).toHaveCount(4)
  await expect(head(page)).toContainText('8.1')
  await expect(page.getByTestId('practice-counter')).toHaveText('0 / 8 solved')
  done()
})

test('progress is kept per part and added up on the section row', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.addInitScript(() => {
    if (!localStorage.getItem('seeded'))
      localStorage.setItem('stratalab.exam-practice.v1', JSON.stringify({ solved: ['ex7-floors', 'ex7-lend', 'ex7-rollback'], known: [], hideKnown: false }))
    localStorage.setItem('seeded', '1')
  })
  await page.goto('/#practice=exam&at=procedures-procs')
  await expect(page.getByTestId('practice-counter')).toHaveText('1 / 7 solved')
  await expect(parent(page, 'procedures')).toContainText('3/29')
  await expect(subs(page).nth(0)).toContainText('1/4')
  await expect(subs(page).nth(3)).toContainText('1/8')
  await expect(page.getByTestId('all-topics')).toContainText('3/')
  done()
})

test('old addresses land on the same task; an unknown part falls back to its section', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  // the 5th task of section 7 was "Days late, as a function" and is now 7.2.3
  await page.goto('/#practice=exam&section=procedures&t=5')
  await expect(head(page)).toContainText('7.2')
  await expect(page.locator('#task-ex7-late-days')).toBeVisible()
  await expect(subs(page).nth(1)).toHaveAttribute('aria-current', 'true')
  // a task link
  await page.goto('/#practice=exam&task=ex8-with')
  await expect(head(page)).toContainText('8.4')
  await expect(page.locator('#task-ex8-with')).toBeVisible()
  // the section alone, and a part that is not there
  await page.goto('/#practice=exam&at=procedures')
  await expect(head(page)).toContainText('7.1')
  await page.goto('/#practice=exam&section=triggers-views-gone')
  await expect(head(page)).toContainText('8.1')
  // Back from a part to the part before
  await subs(page).filter({ hasText: '8.3' }).click()
  await expect(head(page)).toContainText('8.3')
  await page.goBack()
  await expect(head(page)).toContainText('8.1')
  done()
})

test('a phone gets one select with the parts grouped under their section', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#practice=exam&at=procedures-trigger-basics')
  const select = page.getByLabel('Go to section')
  await expect(select).toHaveValue('procedures-trigger-basics')
  await expect(select.locator('optgroup')).toHaveCount(2)
  // four parts, and the test of the whole section after them
  const first = select.locator('optgroup').first().locator('option')
  await expect(first).toHaveCount(5)
  await expect(first.last()).toHaveAttribute('value', 'test:procedures')
  await shot(page, 'sub-7-3-375')
  await select.selectOption('triggers-views-views')
  await expect(head(page)).toContainText('8.4')
  await expect(page.getByTestId('practice-counter')).toHaveText('0 / 6 solved')
  done()
})

test('Continue and the Practice menu name the part', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#practice=exam&at=triggers-views-views')
  await expect(head(page)).toContainText('8.4')
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await page.waitForTimeout(400)
  const own = page.locator('[data-menu-button="Courses"]')
  const folded = !(await own.count())
  await (folded ? page.locator('[data-menu-button="Practice"]') : own).first().click()
  // the folded menu names the part in its Continue row; the short Courses menu leaves that to the Courses page
  if (folded) await expect(page.getByRole('menuitem', { name: /^Continue: .*Views and WITH 0\/6/ })).toBeVisible()
  else {
    await page.getByRole('menuitem', { name: 'All courses' }).click()
    await expect(page.getByTestId('courses-continue')).toContainText('Views and WITH')
  }
  done()
})
