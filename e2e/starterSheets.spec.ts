// Free-practice starter sheets: Practice > Free practice on the workbench opens a T-SQL tab with the tasks as comments; a second click focuses the
// same tab; Ctrl+Enter in the room under task 1 gives the rows the sheet states; Reset puts the text back; #sheet= opens one.
// Fails on any console error or uncaught page error. The answers' row counts are tested against the engine in tests/starterSheets.test.ts.
import { expect, test, type Page } from '@playwright/test'
import { classHomeIds } from '../src/core/classHome'
import { PAGE_SECTIONS } from '../src/data/examPrep'
import { tasksOf } from '../src/data/practiceBook'

/** The task walked last in the last part of section 8 (class tasks first, then at home), by its number in the address. */
const VIEWS = tasksOf(PAGE_SECTIONS.find((s) => s.id === 'triggers-views-views')!)
const LAST_WALKED = VIEWS.findIndex((t) => t.id === classHomeIds(VIEWS).at(-1)) + 1

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

async function helpItem(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name: 'Practice', exact: true }).click()
  await page.getByRole('menu', { name: 'Practice' }).getByRole('menuitem', { name }).click()
}

test('free practice: library sheet opens once, task 1 runs under the cursor, Reset restores the text', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeEnabled()

  await helpItem(page, /^Library sheet/)
  const tab = page.getByText('Free practice: library', { exact: true })
  await expect(tab.first()).toBeVisible()
  await expect(page.locator('.cm-content')).toContainText('Free practice · the library')
  // the same entry again: the same tab, not a second one
  await helpItem(page, /^Library sheet/)
  await expect(page.getByText('Free practice: library', { exact: true })).toHaveCount(1)

  // task 1 stands for 3 rows: type its answer in the room under it and run only that query
  const line = page.locator('.cm-line', { hasText: '→ 3 rows' }).first()
  await line.click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.insertText("SELECT title, published_year FROM exam.books WHERE published_year < 2015;")
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(page.getByText(/\b3 rows\b/).first()).toBeVisible()

  // Reset: asks, then the original text is back (the typed answer is gone)
  page.once('dialog', (d) => void d.accept())
  await helpItem(page, 'Reset this sheet…')
  await expect(page.locator('.cm-content')).not.toContainText('published_year < 2015;\n')
  await expect(page.locator('.cm-content')).toContainText('More task sets coming soon')
  expectNoErrors()
})

test('free practice: #sheet=demo opens the demo sheet and its first task gives 3 rows', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/#sheet=demo')
  await expect(page.locator('.cm-content')).toContainText('Free practice · the demo shop')
  expect(page.url()).not.toContain('sheet=')
  const line = page.locator('.cm-line', { hasText: '→ 3 rows' }).first()
  await line.click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.insertText("SELECT product_name, price FROM demo.products WHERE category = 'Tea' ORDER BY price;")
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(page.getByText(/\b3 rows\b/).first()).toBeVisible()
  expectNoErrors()
})

test('free practice: the last card of the T-SQL practice offers the sheet, and the click opens it', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  // past the last task walked in the last part of section 8 the finish card shows
  await page.goto(`/#practice=exam&section=triggers-views-views&t=${LAST_WALKED}`)
  await page.getByTestId('step-next').click()
  const finish = page.getByTestId('step-finish')
  await expect(finish).toBeVisible()
  await page.getByTestId('finish-free-practice').click()
  await expect(page.locator('.cm-content')).toContainText('Free practice · the library')
  await expect(page.getByTestId('sql-practice')).toBeHidden()
  expectNoErrors()
})
