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
  // an editor exists only while it is on screen: results under a task can push it off, so go to the task's top first
  await task.evaluate((e) => e.scrollIntoView())
  const editor = task.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(code)
  await page.keyboard.press('Escape') // the completion list would cover Check
}

async function open(page: Page) {
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByTestId('tsql-support')).toContainText("What works in Lab's T-SQL")
}

// Visible since v0.98.0 (owner 2026-12-06): the Practice menu lists it, a switch at the top of both SQL books moves between them.
test('T-SQL practice: in the Practice menu, a switch between the two books, the old link opens straight', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/')
  // the engine is ready once Practice works: the address listener (Back) is in place from then on
  await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeEnabled()
  // Help > Practice is the folded menu, with every entry whatever the width
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Practice…' }).click()
  const menu = page.getByRole('menu', { name: 'Practice' })
  await expect(menu.getByRole('menuitem', { name: /^SQL for Analysis/ })).toBeVisible()
  await menu.getByRole('menuitem', { name: /^Database Development \(T-SQL\)/ }).click()
  await expect(page).toHaveURL(/#practice=exam/)
  const sw = page.getByTestId('sql-switch')
  await expect(sw.getByRole('button', { name: /^Database Development/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('exam prep', { exact: false })).toHaveCount(0)
  // the other book, then Back returns to the one we came from
  await sw.getByRole('button', { name: /^SQL for Analysis/ }).click()
  await expect(page).toHaveURL(/#practice=sql/)
  await expect(page.getByTestId('sql-switch').getByRole('button', { name: /^SQL for Analysis/ })).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(page).toHaveURL(/#practice=exam/)
  await expect(page.getByTestId('sql-switch').getByRole('button', { name: /^Database Development/ })).toHaveAttribute('aria-pressed', 'true')
  expectNoErrors()
  // the link, opened as a classmate opens it: a fresh page, straight in, whatever an older version had remembered
  const linked = await page.context().newPage()
  await linked.addInitScript(() => localStorage.setItem('stratalab.sql-practice-choice', 'sql'))
  const expectNoLinkErrors = watchErrors(linked)
  await open(linked)
  await expect(linked.getByTestId('sql-switch').getByRole('button', { name: /^Database Development/ })).toHaveAttribute('aria-pressed', 'true')
  expectNoLinkErrors()
  // storage that refuses and a stale value: the switch still works
  const bad = await page.context().newPage()
  await bad.addInitScript(() => {
    localStorage.setItem('stratalab.welcome-seen', '1')
    Storage.prototype.setItem = () => {
      throw new Error('blocked')
    }
  })
  const expectNoBadErrors = watchErrors(bad)
  await bad.goto('/#practice=sql')
  await bad.getByTestId('sql-switch').getByRole('button', { name: /^Database Development/ }).click()
  await expect(bad).toHaveURL(/#practice=exam/)
  expectNoBadErrors()
})

// v0.99.0: after a visit to the library, both Kaiyo entries led to it. Each entry opens its own book.
test('each SQL practice entry opens its own book, also after the other one', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    localStorage.setItem('stratalab.welcome-seen', '1')
    localStorage.setItem('stratalab.sql-practice-choice', 'exam') // left by v0.98
  })
  // Help > Practice opens the same menu (it is the way in on a phone, where the button is not in the header)
  const fromHelp = async (name: RegExp) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeEnabled()
    await page.getByRole('button', { name: 'Help', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Practice…' }).click()
    await page.getByRole('menu', { name: 'Practice' }).getByRole('menuitem', { name }).click()
  }
  const fromMenu = async (name: RegExp) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeEnabled()
    await page.getByRole('button', { name: 'Help', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Practice…' }).click()
    await page.getByRole('menu', { name: 'Practice' }).getByRole('menuitem', { name }).click()
  }
  await fromMenu(/^Database Development \(T-SQL\)/)
  await expect(page).toHaveURL(/#practice=exam/)
  await fromMenu(/^SQL for Analysis/)
  await expect(page).toHaveURL(/#practice=sql/)
  await fromHelp(/^Database Development \(T-SQL\)/)
  await expect(page).toHaveURL(/#practice=exam/)
  await fromHelp(/^SQL for Analysis/)
  await expect(page).toHaveURL(/#practice=sql/)
  expectNoErrors()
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
