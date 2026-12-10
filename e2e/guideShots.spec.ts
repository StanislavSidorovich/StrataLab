// The screenshots of Help → "Load your course script (T-SQL)" (src/ui/CourseScriptDialog.tsx), taken on the production
// build with the guide's own example script (src/data/courseScript.ts). Runs only when asked, in Chromium:
//   SHOTS=1 npx playwright test e2e/guideShots.spec.ts --project=chromium
// and writes public/help/course-script-1.jpg … 6.jpg (commit them when they change).
import { expect, test, type Page } from '@playwright/test'
import { COURSE_SCRIPT, COURSE_SCRIPT_NAME } from '../src/data/courseScript'

test.skip(!process.env.SHOTS, 'screenshots only on SHOTS=1')
test.use({ viewport: { width: 1280, height: 760 } })

const shot = (page: Page, n: number, clip?: { x: number; y: number; width: number; height: number }) => page.screenshot({ path: `public/help/course-script-${n}.jpg`, type: 'jpeg', quality: 72, ...(clip ? { clip } : {}) })

test('course script guide: six screenshots', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('stratalab.welcome-seen', '1')
    // the file picker as a plain <input type=file>, which Playwright can answer
    delete (window as { showOpenFilePicker?: unknown }).showOpenFilePicker
  })
  await page.goto('/')
  await expect(page.getByRole('banner').getByText(/DuckDB [\d.]+ · saved in this browser/)).toBeVisible({ timeout: 60_000 })

  // 1. File → Open a file (cut to the menu: the guide shows steps 1–3 small, beside their text)
  await page.getByRole('button', { name: /^File/ }).click()
  const openItem = page.getByRole('menuitem', { name: /Open a file/ })
  await openItem.hover()
  await shot(page, 1, { x: 184, y: 6, width: 400, height: 188 })
  const chooser = page.waitForEvent('filechooser')
  await openItem.click()
  await (await chooser).setFiles({ name: COURSE_SCRIPT_NAME, mimeType: 'text/plain', buffer: Buffer.from(COURSE_SCRIPT) })
  await expect(page.locator('.cm-content').first()).toContainText('Bike shop')

  // 2. the dialect menu, T-SQL picked
  const dialect = page.getByRole('button', { name: /SQL · DuckDB/ })
  await dialect.click()
  const tsql = page.getByRole('menuitem', { name: /T-SQL \(SQL Server\)/ })
  await tsql.hover()
  const item = (await tsql.boundingBox())!
  await shot(page, 2, { x: item.x - 2, y: item.y - 38, width: item.width + 4, height: item.height + 42 })
  await tsql.click()
  await expect(page.getByRole('button', { name: /SQL · T-SQL/ })).toBeVisible()

  // F5: the whole script
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('F5')
  await expect(page.getByText('Swift R').first()).toBeVisible({ timeout: 120_000 })
  const log = page.getByRole('log', { name: 'Messages of the script' })
  await expect(log).toContainText('Rental 5')

  // 4. Messages, close up
  const box = (await log.boundingBox())!
  await shot(page, 4, { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 40), width: Math.min(900, box.width + 16), height: Math.min(360, box.height + 220) })

  // 5. the Translation view and its notes
  await page.getByRole('button', { name: /DuckDB \(\d+\)|T-SQL → DuckDB/ }).first().click()
  await expect(page.getByText(/IDENTITY becomes the sequence/).first()).toBeVisible()
  await shot(page, 5)

  // 6. the database's ⋯ menu in the tree
  await page.getByRole('button', { name: 'bike_shop', exact: true }).first().hover()
  await page.getByRole('button', { name: 'Actions for bike_shop', exact: true }).first().click()
  const drop = page.getByRole('menuitem', { name: /Drop database/ }).first()
  await drop.hover()
  await shot(page, 6)
  await page.keyboard.press('Escape')

  // 3. a query typed below the script, selected, and run on its own
  await page.getByRole('button', { name: 'Result', exact: true }).click()
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('SELECT model, price FROM bikes;')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(page.locator('[data-cell][title="640.00"]')).toBeVisible()
  const line = (await page.locator('.cm-line', { hasText: 'SELECT model, price' }).boundingBox())!
  await shot(page, 3, { x: line.x - 52, y: line.y - 40, width: 420, height: 192 })
})
