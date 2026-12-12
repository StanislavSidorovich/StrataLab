// The trigger trace (src/ui/TriggerTrace.tsx) on #practice=exam: a nested pair of triggers, one INSERT of two loans,
// a line per firing (the second one level deeper), a click shows inserted and deleted; a statement with no trigger
// shows no trace. Fails on any console error or uncaught page error.
import { expect, test, type Locator, type Page } from '@playwright/test'

async function write(page: Page, task: Locator, code: string) {
  await task.evaluate((e) => e.scrollIntoView())
  await task.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(code)
  await page.keyboard.press('Escape')
}

test('trigger trace: nested triggers, one line each, rows of inserted on click', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByTestId('tsql-support')).toContainText("What works in Lab's T-SQL")
  const task = page.locator('#task-ex7-log-insert')
  await task.scrollIntoViewIfNeeded()
  await write(
    page,
    task,
    `CREATE TRIGGER exam.trg_log_loans ON exam.loans AFTER INSERT AS
  INSERT INTO exam.log (event, book_id, member_id) SELECT 'lend', book_id, member_id FROM inserted;
GO
CREATE TRIGGER exam.trg_log_seen ON exam.log AFTER INSERT AS
  UPDATE exam.log SET note = 'seen' WHERE log_id IN (SELECT log_id FROM inserted);
GO
INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) VALUES (4, 5, '2026-07-01', '2026-07-15'), (6, 7, '2026-07-02', '2026-07-16');`,
  )
  await task.getByRole('button', { name: 'Run', exact: true }).click()
  const trace = task.getByTestId('trigger-trace')
  await expect(trace).toBeVisible()
  const firings = trace.getByTestId('trace-firing')
  await expect(firings).toHaveCount(2)
  await expect(firings.nth(0)).toContainText('trg_log_loans fired · AFTER INSERT on exam.loans · inserted 2 rows · deleted 0 rows · level 1')
  await expect(firings.nth(1)).toContainText('trg_log_seen fired · AFTER INSERT on exam.log · inserted 2 rows · deleted 0 rows · level 2')
  await expect(firings.nth(1)).toHaveAttribute('data-level', '2')
  await firings.nth(0).getByRole('button').click()
  await expect(firings.nth(0).getByTestId('trace-inserted')).toContainText('book_id')
  await expect(firings.nth(0).getByTestId('trace-deleted')).toContainText('empty')
  await firings.nth(1).getByRole('button').click()
  await trace.scrollIntoViewIfNeeded()
  await page.screenshot({ path: process.env.TRACE_SHOT ?? 'test-results/trigger-trace.png' })

  // Without a trigger: nothing.
  await page.getByTestId('restore-tables').click()
  await write(page, task, 'SELECT COUNT(*) AS n FROM exam.loans;')
  await task.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(task.getByTestId('trigger-trace')).toHaveCount(0)
  expect(errors).toEqual([])
})
