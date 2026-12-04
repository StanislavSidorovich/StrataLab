// The exam prep page (`#practice=exam`) as a learner uses it: a reading task, a task that changes data (wrong, then
// right, Check pressed twice), Restore tables (twice), a failed statement inside a transaction, a pick-one task, a phone
// width, and the page without localStorage. Fails on any console error or uncaught page error.
import { expect, test, type Locator, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

/** Replaces what is in a task's editor. */
async function write(page: Page, task: Locator, code: string) {
  const editor = task.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(code)
}

async function open(page: Page) {
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByText('Lab translates SQL Server syntax; when in doubt, check the behaviour in SQL Server.').first()).toBeVisible()
}

test('exam prep: read, write, restore, transaction, pick one', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await open(page)

  // A reading task, written the way people type: lower case, [brackets], a trailing GO.
  const nullTask = page.locator('#task-ex1-no-city')
  await nullTask.scrollIntoViewIfNeeded()
  await write(page, nullTask, 'select [full_name] from [exam].[members]\nwhere city is null\norder by full_name;\nGO')
  await nullTask.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(nullTask.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()

  // An empty result is the right answer.
  const japan = page.locator('#task-ex3-japan')
  await japan.scrollIntoViewIfNeeded()
  await write(page, japan, "SELECT b.title FROM exam.books b JOIN exam.authors a ON a.author_id = b.author_id JOIN exam.loans l ON l.book_id = b.book_id WHERE a.country = N'Japan' ORDER BY b.title;")
  await japan.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(japan.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()

  // A task that changes data: wrong first (the city), then right, with Check pressed twice.
  const insert = page.locator('#task-ex5-new-member')
  await insert.scrollIntoViewIfNeeded()
  await write(page, insert, "INSERT INTO exam.members (full_name, email, city, joined_on) VALUES (N'Laura Gomes', 'laura@mail.pt', N'Porto', '2026-07-01');")
  await insert.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(insert.getByRole('status').filter({ hasText: /differ/ })).toBeVisible()
  await write(page, insert, "INSERT INTO exam.members (full_name, email, city, joined_on) VALUES (N'Laura Gomes', 'laura@mail.pt', N'Lisbon', '2026-07-01');")
  const check = insert.getByRole('button', { name: 'Check', exact: true })
  await check.dblclick()
  await expect(insert.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()
  await expect(insert.getByTestId('task-why')).toBeVisible()

  // The header says the tables changed; Restore twice in a row is fine.
  const restore = page.getByTestId('restore-tables')
  await expect(restore).toContainText('Tables changed')
  await restore.click()
  await restore.click({ force: true }).catch(() => {})
  await expect(restore).toContainText('Restore tables')

  // A statement fails inside a transaction: rolled back, nothing kept; then the table is as it was.
  await write(page, insert, "BEGIN TRANSACTION;\nDELETE FROM exam.reviews;\nINSERT INTO exam.reviews VALUES (1, 1, 9, '2026-07-01');\nCOMMIT;")
  await insert.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(insert.getByTestId('run-messages')).toContainText('rolled it back')
  await write(page, insert, 'SELECT COUNT(*) AS reviews FROM exam.reviews;')
  await insert.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(insert.getByText('15', { exact: true }).first()).toBeVisible()

  // A pick-one task: try an option, pick a wrong one, then the right one.
  const pick = page.locator('#task-ex6-which-insert')
  await pick.scrollIntoViewIfNeeded()
  await pick.getByRole('button', { name: /Try it/ }).first().click()
  await pick.getByRole('button', { name: 'Run', exact: true }).first().click()
  await expect(pick.getByTestId('run-messages')).toContainText('Msg 547')
  await pick.getByRole('radio').nth(1).check()
  await pick.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(pick.getByRole('status').filter({ hasText: 'Not B' })).toBeVisible()
  await pick.getByRole('radio').nth(2).check()
  await pick.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(pick.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()
  await expect(pick.getByText('Msg 2627').first()).toBeVisible()

  expectNoErrors()
})

test('exam prep: a phone at 375 px, and no localStorage', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('storage disabled') } })
  })
  await page.setViewportSize({ width: 375, height: 812 })
  await open(page)
  // Nothing on the page reaches past the screen (the workbench under it is not part of the page).
  const right = await page.getByTestId('sql-practice').evaluate((root) => Math.max(...[...root.querySelectorAll('*')].map((el) => el.getBoundingClientRect().right)))
  expect(right).toBeLessThanOrEqual(376)
  const task = page.locator('#task-ex1-no-city')
  await task.scrollIntoViewIfNeeded()
  await write(page, task, 'SELECT full_name FROM exam.members WHERE city IS NULL ORDER BY full_name;')
  await task.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(task.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()
  expectNoErrors()
})
