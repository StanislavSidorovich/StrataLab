// The Lab side of the pictures on "Checked against SQL Server 2025" (src/ui/SqlServerCheck.tsx): the three hand checks of
// docs/sqlserver/trigger-hand-check.sql, each pasted into the task "Off, on, gone" (section 7.4) and run, then the result cut out.
// Runs only when asked, in Chromium, on the production build:
//   SHOTS=1 E2E_PORT=4881 npx playwright test e2e/sqlserverShots.spec.ts --project=chromium
// and writes lab-check1.png ... 3 (into SHOT_DIR, default public/sqlserver; convert them to .webp there) (run again, and commit them, when the page or Lab's results change).
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.skip(!process.env.SHOTS, 'screenshots only on SHOTS=1')
test.use({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })

const FILE = readFileSync('docs/sqlserver/trigger-hand-check.sql', 'utf8')
/** check n: from its "-- ===== Check n" line to the next one (or the end) */
function check(n: number): string {
  const at = FILE.indexOf(`-- ===== Check ${n}.`)
  const next = FILE.indexOf(`-- ===== Check ${n + 1}.`)
  return FILE.slice(at, next === -1 ? undefined : next).replace(/\r\n/g, '\n').trim()
}

async function runCheck(page: Page, code: string) {
  const task = page.locator('#task-ex7-disable')
  await task.scrollIntoViewIfNeeded()
  await page.getByTestId('restore-tables').click().catch(() => undefined)
  await task.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(code)
  await page.keyboard.press('Escape')
  await task.getByRole('button', { name: 'Run', exact: true }).click()
  return task
}

test('Lab side of the three hand checks', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  const heads = ['event', 'lend_rows_in_log', 'kept_reviews']
  for (const n of [1, 2, 3]) {
    const task = await runCheck(page, check(n))
    const grid = task.getByText(heads[n - 1], { exact: true }).first().locator('xpath=ancestor::div[contains(@class,"rounded")][1]')
    await expect(grid).toBeVisible()
    const messages = task.getByText(/Msg 50000/).first().locator('xpath=ancestor::div[contains(@class,"rounded")][1]')
    if (n === 3) await expect(messages).toBeVisible()
    await grid.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(300)
    const g = (await grid.boundingBox())!
    const m = n === 3 ? await messages.boundingBox() : null
    const bottom = m ? m.y + m.height : g.y + g.height
    await page.screenshot({ path: `${process.env.SHOT_DIR ?? 'public/sqlserver'}/lab-check${n}.png`, clip: { x: g.x, y: g.y, width: g.width, height: bottom - g.y } })
  }
})
