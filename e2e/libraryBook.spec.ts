// The library book (`#practice=exam`) as used in class: a link straight to one "Fix the query" task, its starting query
// and expected rows, the learner's own text across a reload, Reset to start, an example that changes data, an unknown id,
// a phone width, no localStorage. Fails on any console error or uncaught page error.
import { expect, test, type Locator, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

async function write(page: Page, task: Locator, code: string) {
  const editor = task.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  if (code) await page.keyboard.insertText(code)
}

// These walks are of a section as a list; "One by one", the default on this page, is e2e/stepMode.spec.ts.
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.practice-view.exam', 'list')
  } catch {
    /* the walk without storage */
  }
}))

const check = (task: Locator) => task.getByRole('button', { name: 'Check', exact: true }).click()
const editorText = (task: Locator) => task.locator('.cm-content').innerText()
const right = (task: Locator) => task.getByRole('status').filter({ hasText: 'Correct!' })

test('a link to a Fix the query task: start, expected, fix, reload, reset', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  // the text size 100%: at the practice page's 125% this task is taller than the window
  await page.addInitScript(() => localStorage.setItem('stratalab.practiceZoom.v2', '1.2'))
  await page.goto('/#practice=exam&task=ex1-fix-distinct')
  const task = page.locator('#task-ex1-fix-distinct')
  await expect(task).toBeInViewport({ ratio: 0.9 })
  await expect(task.getByTestId('expected-rows')).toContainText('6 rows')
  await expect(task.locator('.cm-content')).toContainText('SELECT city')
  const reset = task.getByRole('button', { name: 'Reset to start' })
  await expect(reset).toBeDisabled()

  // Unchanged: it runs, and Check says it is still the starting query.
  await check(task)
  await expect(task.getByRole('status')).toContainText('still the starting query')
  await expect(task.getByTestId('task-why')).toHaveCount(0)

  // An empty cell.
  await write(page, task, '')
  await check(task)
  await expect(task.getByRole('status')).toContainText('There is no query to run yet.')

  // Fixed, with a closing GO.
  await write(page, task, 'SELECT DISTINCT city\nFROM exam.members\nORDER BY city;\nGO')
  await check(task)
  await expect(right(task)).toBeVisible()
  await expect(task.getByTestId('task-why')).toBeVisible()

  // The learner's own text stays after a reload; the starting query does not come back over it.
  await page.reload()
  await expect(task.locator('.cm-content')).toContainText('SELECT DISTINCT city')
  page.on('dialog', (d) => void d.accept())
  await task.getByRole('button', { name: 'Reset to start' }).click()
  await expect(task.locator('.cm-content')).not.toContainText('DISTINCT')
  await page.reload()
  await expect(task.locator('.cm-content')).toContainText('SELECT city')
  expect(await editorText(task)).not.toContain('DISTINCT')
  expectNoErrors()
})

test('the other broken queries fail or differ, and pass once fixed', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&task=ex2-fix-left-join')
  const join = page.locator('#task-ex2-fix-left-join')
  await expect(join).toBeInViewport()
  await check(join)
  await expect(join.getByRole('status').first()).toContainText('still the starting query')
  await write(page, join, "SELECT m.full_name, COUNT(l.loan_id) AS loans FROM exam.members m LEFT JOIN exam.loans l ON l.member_id = m.member_id WHERE m.city = N'Lisbon' GROUP BY m.member_id, m.full_name ORDER BY m.full_name;")
  await check(join)
  await expect(right(join)).toBeVisible()

  // A second link in the same tab.
  await page.evaluate(() => (location.hash = '#practice=exam&task=ex4-fix-group-by'))
  const group = page.locator('#task-ex4-fix-group-by')
  await expect(group).toBeInViewport()
  await group.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(group.getByRole('status')).toContainText("Msg 8120, Level 16: Column 'city'")
  await expect(group.getByText('Done: no rows to show.')).toHaveCount(0)
  await write(page, group, 'SELECT city, COUNT(*) AS members FROM exam.members GROUP BY city ORDER BY city')
  await check(group)
  await expect(right(group)).toBeVisible()

  const having = page.locator('#task-ex4-fix-having')
  await having.scrollIntoViewIfNeeded()
  await having.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(having.getByRole('status')).toContainText('Msg 147')
  await write(page, having, 'SELECT a.full_name, COUNT(*) AS books FROM exam.authors a JOIN exam.books b ON b.author_id = a.author_id GROUP BY a.author_id, a.full_name HAVING COUNT(*) >= 3 ORDER BY a.full_name;')
  await check(having)
  await expect(right(having)).toBeVisible()
  expectNoErrors()
})

test('an example that changes data puts the tables back', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&at=change')
  const example = page.locator('#example-ex-change-insert')
  await example.scrollIntoViewIfNeeded()
  const run = example.getByRole('button', { name: 'Run', exact: true })
  await run.click()
  await expect(example.getByText('6 rows')).toBeVisible()
  await expect(page.getByTestId('restore-tables')).toContainText('Restore tables')
  // twice: no duplicate shelf, because the first run was undone
  await run.click()
  await expect(example.getByText('6 rows')).toBeVisible()
  await expect(example.getByTestId('run-messages')).toHaveCount(0)
  expectNoErrors()
})

test('an unknown task id opens the book at the top', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&task=no-such-task')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByTestId('sql-switch')).toBeInViewport()
  await page.waitForTimeout(2000)
  await expect(page.getByTestId('sql-switch')).toBeInViewport()
  await expect(page.getByText('practice task called')).toHaveCount(0)
  expectNoErrors()
})

test('a phone at 375 px with no localStorage: the link, the fix, no sideways scroll', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('storage disabled') } })
  })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/#practice=exam&task=ex1-fix-distinct')
  const task = page.locator('#task-ex1-fix-distinct')
  await expect(task).toBeInViewport()
  const wide = await page.getByTestId('sql-practice').evaluate((root) => Math.max(...[...root.querySelectorAll('*')].map((el) => el.getBoundingClientRect().right)))
  expect(wide).toBeLessThanOrEqual(376)
  await write(page, task, 'SELECT DISTINCT city FROM exam.members ORDER BY city;')
  await check(task)
  await expect(right(task)).toBeVisible()
  expectNoErrors()
})

// Each example in the browser itself, as on the projector: it runs, and says what it shows. Two examples show an error on purpose.
test('every example of the book runs', async ({ page }) => {
  test.setTimeout(480_000) // about 60 examples, one engine: 2.6 minutes on WebKit, more on Firefox
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  const examples = page.locator('[id^="example-"]')
  const count = await examples.count()
  expect(count).toBe(43)
  for (let i = 0; i < count; i++) {
    const example = examples.nth(i)
    const id = (await example.getAttribute('id'))!.replace('example-', '')
    await example.scrollIntoViewIfNeeded()
    await example.getByRole('button', { name: 'Run', exact: true }).click()
    await expect(example.getByText(/^What you see:/), id).toBeVisible()
    // 2627 on purpose: a second shelf A1; 50000 on purpose: the trigger of try-after-rollback refuses the rows
    await expect(example.getByTestId('run-messages'), id).toHaveCount(id === 'ex-con-unique' ? 1 : 0)
    await expect(example.getByTestId('run-output').filter({ hasText: /Msg \d+/ }), id).toHaveCount(id === 'try-after-rollback' ? 1 : 0)
  }
  expectNoErrors()
})
