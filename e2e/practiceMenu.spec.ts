// The practice menus in the top bar (src/ui/PracticeMenu.tsx): Practice, Courses and Projects (folded into one where they do not fit), a Continue row for the practice opened last (none when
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

const button = (page: Page, name = 'Practice') => page.getByRole('button', { name, exact: true })
const menu = (page: Page, name = 'Practice') => page.getByRole('menu', { name })
/** the header holds nothing wider than itself */
const headerFits = (page: Page) => page.evaluate(() => { const h = document.querySelector('header')!; return h.scrollWidth <= h.clientWidth + 1 })

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('three menus by what the learner is after, and no Continue before anything was opened', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 1000 })
  await page.goto('/')
  await expect(button(page)).toBeEnabled()
  const items: Record<string, RegExp[]> = {
    Practice: [/^SQL for Analysis/, /^Library sheet/, /^Demo shop sheet/, /^Restore library tables/, /^Reset this sheet/, /^Python \(Kaiyo Trading\)/, /^Power BI \(Kaiyo Trading\)/],
    Courses: [/^All courses/, /^Database Management Systems/, /^Data Mining/, /^Business Process Management/, /^Data Governance/, /^Business Intelligence/, /^Verify the answer keys/],
    Projects: [/^Build it by hand/, /^Data pipeline: an overview/, /^Trigger project: River Kayaks/, /^Worked examples: demo shop/],
  }
  for (const [name, list] of Object.entries(items)) {
    await button(page, name).click()
    await expect(button(page, name)).toHaveAttribute('aria-expanded', 'true')
    for (const n of list) await expect(menu(page, name).getByRole('menuitem', { name: n })).toBeVisible()
    await expect(menu(page, name).getByRole('menuitem', { name: /^Continue:/ })).toHaveCount(0)
    // it fits the window
    const box = (await menu(page, name).boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(1000)
    await page.keyboard.press('Escape')
    await expect(menu(page, name)).toHaveCount(0)
  }
  // the items do not leak between menus
  await button(page, 'Practice').click()
  await expect(menu(page).getByRole('menuitem', { name: /^Mock exam/ })).toHaveCount(0)
  await expect(menu(page).getByRole('menuitem', { name: /^Build it by hand/ })).toHaveCount(0)
  expectNoErrors()
})

test('one menu at a time: opening another closes the first', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 })
  await page.goto('/')
  await expect(button(page)).toBeEnabled()
  await button(page, 'Practice').click()
  await expect(menu(page, 'Practice')).toBeVisible()
  await button(page, 'Courses').click()
  await expect(menu(page, 'Courses')).toBeVisible()
  await expect(menu(page, 'Practice')).toHaveCount(0)
})

test('Continue goes back to the last practice and its section; a course page shows it on the Courses page', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 1000 })
  await page.goto('/#practice=exam&at=joins')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await expect(button(page, 'Courses')).toBeEnabled()
  await button(page, 'Practice').click()
  await expect(menu(page).getByRole('menuitem', { name: /^Continue:/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await button(page, 'Courses').click()
  await expect(menu(page, 'Courses').getByRole('menuitem', { name: /^Continue:/ })).toHaveCount(0)
  await menu(page, 'Courses').getByRole('menuitem', { name: 'All courses' }).click()
  const cont = page.getByTestId('courses-continue')
  await expect(cont).toHaveText(/^Continue: Database Management Systems, SQL practice/)
  await cont.click()
  await expect(page).toHaveURL(/#practice=exam/)
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  // a skill practice shows it under Practice
  await page.goto('/#practice=sql')
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await button(page, 'Practice').click()
  await expect(menu(page).getByRole('menuitem', { name: /^Continue: SQL for Analysis/ })).toBeVisible()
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
  await page.setViewportSize({ width: 1920, height: 1000 })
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
  await page.setViewportSize({ width: 1920, height: 1000 })
  await page.goto('/')
  await expect(button(page)).toBeEnabled()
  await button(page).focus()
  await page.keyboard.press('ArrowDown')
  const items = menu(page).getByRole('menuitem')
  await expect(items.first()).toBeFocused()
  await expect(items.first()).toHaveText(/^SQL for Analysis/)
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
  await expect(page).toHaveURL(/#practice=sql/)
  // a click outside
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await button(page).click()
  await expect(menu(page)).toBeVisible()
  await page.mouse.click(700, 600)
  await expect(menu(page)).toHaveCount(0)
  expectNoErrors()
})

test('the worked examples are their own dialog with their own title; the sheets and projects open from their menus', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 1000 })
  await page.goto('/')
  await expect(button(page)).toBeEnabled()
  await button(page, 'Projects').click()
  await menu(page, 'Projects').getByRole('menuitem', { name: /^Worked examples: demo shop/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Worked examples on the demo shop' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Worked examples on the demo shop').first()).toBeVisible()
  // the guided books are no longer in it
  await expect(dialog.getByText('Database Development (T-SQL)')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await button(page, 'Projects').click()
  await menu(page, 'Projects').getByRole('menuitem', { name: /^Build it by hand/ }).click()
  await expect(page).toHaveURL(/#build=kaiyo-sales/)
  expectNoErrors()
})

test('on a phone the buttons are not in the header: Help > Practice opens the folded menu inside the window', async ({ page }) => {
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
  for (const h of ['Practice', 'Courses', 'Projects']) await expect(m.getByText(h, { exact: true }).first()).toBeVisible()
  const box = (await m.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
  expect(box.y + box.height).toBeLessThanOrEqual(700)
  await m.getByRole('menuitem', { name: /^Database Management Systems/ }).click()
  await expect(page).toHaveURL(/#practice=exam&theory=1/)
  expectNoErrors()
})

test('the header never overflows: three menus where they fit, one folded menu where they do not (375, 768, 1024, 1366, bigger text)', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  const cases: [number, number | null][] = [[375, null], [768, null], [1024, null], [1366, null], [1366, 1.92], [1920, null], [1920, 2.4]]
  for (const [width, zoom] of cases) {
    await page.setViewportSize({ width, height: 800 })
    await page.addInitScript((z) => { if (z) localStorage.setItem('stratalab.practiceZoom.v2', String(z)) }, zoom)
    await page.goto('/')
    await expect.poll(() => page.evaluate(() => document.body.innerText.includes('DuckDB'))).toBe(true)
    await page.waitForTimeout(300)
    expect(await headerFits(page), `header at ${width}px, text ${zoom ?? 'default'}`).toBe(true)
    const three = await page.locator('[data-menu-button="Courses"]').isVisible()
    if (width >= 1920 && !zoom) expect(three, 'three menus on a wide screen').toBe(true)
    if (width === 1920 && zoom === 2.4) expect(three, 'folded at the biggest text').toBe(false)
    console.log('HEADER', width, zoom ?? 'default', three ? 'three' : width < 640 ? 'phone' : 'folded')
    // whichever it is, the way to every menu item exists
    if (width >= 640) {
      await button(page, 'Practice').click()
      await expect(menu(page)).toBeVisible()
      await page.keyboard.press('Escape')
    }
  }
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

test('Courses leads to every course and to All courses, by their own addresses', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 1000 })
  await page.goto('/')
  await expect(button(page)).toBeEnabled()
  await button(page, 'Courses').click()
  await menu(page, 'Courses').getByRole('menuitem', { name: /^Data Mining/ }).click()
  await expect(page).toHaveURL(/#course=dm&theory=1/)
  await button(page, 'Courses').click()
  await menu(page, 'Courses').getByRole('menuitem', { name: 'All courses' }).click()
  await expect(page).toHaveURL(/#courses$/)
  expectNoErrors()
})

test('the section list of Database Development has a Mock exam link that opens #mock=dbms', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam')
  await page.getByTestId('rail-mock').click()
  await expect(page).toHaveURL(/#mock=dbms/)
  expectNoErrors()
})
