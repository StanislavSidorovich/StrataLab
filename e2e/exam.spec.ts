// The exam prep page (`#practice=exam`) as a learner uses it: a reading task, a task that changes data (wrong, then
// right, Check pressed twice), Restore tables (twice), a failed statement inside a transaction, a pick-one task, a phone
// width, the page without localStorage, and section 7: a trigger checked by table state, Restore dropping it, and a
// script checked by its PRINT lines. Fails on any console error or uncaught page error.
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
  await expect(page.getByTestId('sqlserver-closeness')).toContainText('How close is this to SQL Server?')
}

// Link-only on purpose (owner decision 2026-12-05): neither the Practice dialog nor the Help menu leads here, the link does.
test('exam prep: not in Practice or Help, the link still opens it', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  const help = page.getByRole('menu')
  await expect(help.getByRole('menuitem', { name: 'SQL practice on Kaiyo Trading' })).toBeVisible()
  await expect(help.getByRole('menuitem', { name: /exam prep/i })).toHaveCount(0)
  await help.getByRole('menuitem', { name: /Practice on the demo shop/ }).click()
  const practice = page.getByRole('dialog', { name: 'Practice' })
  await expect(practice.getByText('SQL practice on Kaiyo Trading: one long page in T-SQL')).toBeVisible()
  await expect(practice.getByText(/exam prep/i)).toHaveCount(0)
  await practice.getByRole('button', { name: 'Close' }).click()
  expectNoErrors()
  // the link, opened as a classmate opens it: a fresh page
  const linked = await page.context().newPage()
  const expectNoLinkErrors = watchErrors(linked)
  await open(linked)
  expectNoLinkErrors()
})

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

test('exam prep, section 7: a trigger, Restore, Messages', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await open(page)

  // A script checked by its PRINT lines: wrong (no singular), then right; the lines show under Run.
  const floors = page.locator('#task-ex7-floors')
  await floors.scrollIntoViewIfNeeded()
  const loop = (one: string) =>
    `DECLARE @floor INT = 0, @n INT;
WHILE @floor <= 2
BEGIN
  SELECT @n = COUNT(*) FROM exam.shelves WHERE floor_no = @floor;
  PRINT CONCAT('Floor ', @floor, ': ', @n, IIF(@n = 1, ${one}, ' shelves'));
  SET @floor += 1;
END`
  await write(page, floors, loop("' shelves'"))
  await floors.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(floors.getByRole('status').filter({ hasText: 'Correct!' })).toHaveCount(0)
  await expect(floors.getByTestId('prints-said')).toBeVisible()
  await write(page, floors, loop("' shelf'"))
  await floors.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(floors.getByTestId('run-output')).toContainText('Floor 2: 1 shelf')
  await floors.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(floors.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()

  // A trigger, checked by what the INSERT after it leaves in the tables.
  const trigger = page.locator('#task-ex7-log-insert')
  await trigger.scrollIntoViewIfNeeded()
  await write(page, trigger, `CREATE TRIGGER exam.trg_loans_lend ON exam.loans AFTER INSERT AS
INSERT INTO exam.log (event, book_id, member_id) SELECT 'lend', book_id, member_id FROM inserted;`)
  await trigger.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(trigger.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()

  // Restore drops the trigger: an INSERT afterwards logs nothing.
  const restore = page.getByTestId('restore-tables')
  await expect(restore).toContainText('Tables changed')
  await restore.click()
  await expect(restore).toContainText('Restore tables')
  await write(page, trigger, `INSERT INTO exam.loans (book_id, member_id, loaned_at, due_on) VALUES (4, 5, '2026-07-01', '2026-07-15');
SELECT COUNT(*) AS logged FROM exam.log;`)
  await trigger.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(trigger.getByText('0', { exact: true }).first()).toBeVisible()
  await restore.click()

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
