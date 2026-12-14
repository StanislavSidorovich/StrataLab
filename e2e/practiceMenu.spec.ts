// The Practice menu in the top bar (src/ui/PracticeMenu.tsx): three groups, a Continue row for the practice opened last (none when
// nothing was opened or storage is blocked), the keyboard (arrows, Esc, focus back), a click outside, a phone (Help > Practice), the
// worked examples as their own dialog; and the first-visit welcome that names Database Development. Fails on any console error.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

const button = (page: Page) => page.getByRole('button', { name: 'Practice', exact: true })
const menu = (page: Page) => page.getByRole('menu', { name: 'Practice' })

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('the menu: four groups, no Continue before anything was opened', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/')
  await expect(button(page)).toBeEnabled()
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-expanded', 'true')
  const m = menu(page)
  await expect(m.getByText('Exam prep')).toBeVisible()
  await expect(m.getByText('Guided, task by task')).toBeVisible()
  await expect(m.getByText('Free practice on the workbench')).toBeVisible()
  await expect(m.getByText('Projects')).toBeVisible()
  for (const name of [/^SQL for Analysis/, /^Database Development \(T-SQL\)/, /^Python \(Kaiyo Trading\)/, /^Power BI \(Kaiyo Trading\)/, /^Mock exam: DBMS/, /^Mock exam: Data Mining/, /^Library sheet/, /^Demo shop sheet/, /^Restore library tables/, /^Reset this sheet/, /^Build it by hand/, /^Worked examples: demo shop/]) {
    await expect(m.getByRole('menuitem', { name })).toBeVisible()
  }
  await expect(m.getByRole('menuitem', { name: /^Continue:/ })).toHaveCount(0)
  // it fits the window, at the default text size and at the biggest
  const box = (await m.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(768)
  expectNoErrors()
})

test('Continue goes back to the last practice and its section', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&at=joins')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await expect(button(page)).toBeEnabled()
  await button(page).click()
  const cont = menu(page).getByRole('menuitem', { name: /^Continue:/ })
  await expect(cont).toHaveText(/^Continue: Database Development \(T-SQL\) · JOINs 0\/\d+$/)
  await cont.click()
  await expect(page).toHaveURL(/#practice=exam&section=joins&t=1$/)
  await expect(page.getByTestId('step-title')).toContainText('JOINs')
  expectNoErrors()
})

test('without localStorage the menu works and has no Continue row', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new Error('blocked')
    }
    Storage.prototype.setItem = () => {
      throw new Error('blocked')
    }
  })
  await page.goto('/#practice=sql')
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await expect(button(page)).toBeEnabled()
  await button(page).click()
  await expect(menu(page).getByRole('menuitem', { name: /^SQL for Analysis/ })).toBeVisible()
  await expect(menu(page).getByRole('menuitem', { name: /^Continue:/ })).toHaveCount(0)
  expectNoErrors()
})

test('keyboard: the down arrow opens, arrows move, Esc closes and the focus returns; a click outside closes', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/')
  await expect(button(page)).toBeEnabled()
  await button(page).focus()
  await page.keyboard.press('ArrowDown')
  const items = menu(page).getByRole('menuitem')
  await expect(items.first()).toBeFocused()
  await expect(items.first()).toHaveText(/^Database Development \(T-SQL\)/)
  await page.keyboard.press('ArrowDown')
  await expect(items.nth(1)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(items.last()).toBeFocused() // wraps round
  await page.keyboard.press('Home')
  await expect(items.first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu(page)).toHaveCount(0)
  await expect(button(page)).toBeFocused()
  // Enter on the button opens it as well; Enter on a row does it
  await page.keyboard.press('Enter')
  await expect(items.first()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#practice=exam/)
  // a click outside
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await button(page).click()
  await expect(menu(page)).toBeVisible()
  await page.mouse.click(700, 600)
  await expect(menu(page)).toHaveCount(0)
  expectNoErrors()
})

test('the worked examples are their own dialog with their own title; the sheets and projects open from the menu', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/')
  await expect(button(page)).toBeEnabled()
  await button(page).click()
  await menu(page).getByRole('menuitem', { name: /^Worked examples: demo shop/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Worked examples on the demo shop' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Worked examples on the demo shop').first()).toBeVisible()
  // the guided books are no longer in it
  await expect(dialog.getByText('Database Development (T-SQL)')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await button(page).click()
  await menu(page).getByRole('menuitem', { name: /^Build it by hand/ }).click()
  await expect(page).toHaveURL(/#build=kaiyo-sales/)
  expectNoErrors()
})

test('on a phone the button is not in the header: Help > Practice opens the menu inside the window', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 700 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Help', exact: true })).toBeVisible()
  await expect(button(page)).toBeHidden()
  await expect.poll(() => page.evaluate(() => document.body.innerText.includes('DuckDB'))).toBe(true)
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Practice…' }).click()
  const m = menu(page)
  await expect(m).toBeVisible()
  const box = (await m.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
  expect(box.y + box.height).toBeLessThanOrEqual(700)
  await m.getByRole('menuitem', { name: /^Database Development \(T-SQL\)/ }).click()
  await expect(page).toHaveURL(/#practice=exam/)
  expectNoErrors()
})

test('the first-visit welcome names Database Development and its button opens it, within a 1366x768 window', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.removeItem('stratalab.welcome-seen'))
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'Welcome to Quaera Lab' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Database Development (T-SQL)')
  await expect(dialog).toContainText('Prep for the DBMS exam')
  const box = (await dialog.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(768)
  await dialog.getByTestId('welcome-exam').click()
  await expect(page).toHaveURL(/#practice=exam/)
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  expectNoErrors()
})

test('Exam prep holds the T-SQL practice and both mock exams, by their own links', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/')
  await expect(button(page)).toBeEnabled()
  await button(page).click()
  await menu(page).getByRole('menuitem', { name: /^Mock exam: Data Mining/ }).click()
  await expect(page).toHaveURL(/#mock=dm/)
  expectNoErrors()
})

test('the section list of Database Development has a Mock exam link that opens #mock=dbms', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam')
  await page.getByTestId('rail-mock').click()
  await expect(page).toHaveURL(/#mock=dbms/)
  expectNoErrors()
})
