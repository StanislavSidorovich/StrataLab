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

  // 1. File → Open a file
  await page.getByRole('button', { name: /^File/ }).click()
  const openItem = page.getByRole('menuitem', { name: /Open a file/ })
  await openItem.hover()
  await shot(page, 1)
  const chooser = page.waitForEvent('filechooser')
  await openItem.click()
  await (await chooser).setFiles({ name: COURSE_SCRIPT_NAME, mimeType: 'text/plain', buffer: Buffer.from(COURSE_SCRIPT) })
  await expect(page.locator('.cm-content').first()).toContainText('Bike shop')

  // 2. the dialect menu, T-SQL picked
  await page.getByRole('button', { name: /SQL · DuckDB/ }).click()
  await page.getByRole('menuitem', { name: /T-SQL \(SQL Server\)/ }).hover()
  await shot(page, 2)
  await page.getByRole('menuitem', { name: /T-SQL \(SQL Server\)/ }).click()
  await expect(page.getByRole('button', { name: /SQL · T-SQL/ })).toBeVisible()

  // 3. F5: the whole script, the last query's grid
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('F5')
  await expect(page.getByText('Swift R').first()).toBeVisible({ timeout: 120_000 })
  await expect(page.getByRole('log', { name: 'Messages of the script' })).toContainText('Rental 5')
  await shot(page, 3)

  // 4. Messages, close up
  const log = page.getByRole('log', { name: 'Messages of the script' })
  const box = (await log.boundingBox())!
  await shot(page, 4, { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 40), width: Math.min(900, box.width + 16), height: Math.min(360, box.height + 220) })

  // 5. the Translation view and its notes
  await page.getByRole('button', { name: /DuckDB \(\d+\)|T-SQL → DuckDB/ }).first().click()
  await expect(page.getByText(/IDENTITY becomes the sequence/).first()).toBeVisible()
  await shot(page, 5)

  // 6. a table's ⋯ menu in the tree
  await page.getByRole('button', { name: 'bikes', exact: true }).first().hover()
  await page.getByRole('button', { name: 'Actions for bikes', exact: true }).first().click()
  const drop = page.getByRole('menuitem', { name: /Drop table/ }).first()
  await drop.scrollIntoViewIfNeeded()
  await drop.hover()
  await shot(page, 6)
})
