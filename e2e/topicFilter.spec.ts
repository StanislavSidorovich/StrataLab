// One topic at a time on the practice pages: the list and `&at=` show one section, a task in another topic switches to it,
// All topics brings the page back, Back and Forward follow, the counter says both numbers, a phone picks from a select.
// Fails on any console error or uncaught page error.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

const section = (page: Page, id: string) => page.locator(`#section-${id}`)
/** The sections on screen, by id. */
const shown = (page: Page) => page.locator('section[data-section]:visible').evaluateAll((els) => els.map((el) => el.getAttribute('data-section')))
const counter = (page: Page) => page.getByTestId('practice-counter')
const item = (page: Page, title: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: title })
const EVERY = ['library', 'select-null', 'joins', 'subqueries', 'group-by', 'change', 'constraints', 'procedures-vars', 'procedures-procs', 'procedures-trigger-basics', 'procedures-trigger-rules', 'triggers-views-instead', 'triggers-views-summary', 'triggers-views-cursors', 'triggers-views-views', 'bonus']

// These walks are of a section as a list; "One by one", the default on this page, is e2e/stepMode.spec.ts.
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.practice-view.exam', 'list')
  } catch {
    /* the walk without storage */
  }
}))

test('a topic from the list: only it, in the address, counted; All topics and Back', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#practice=exam')
  await expect(section(page, 'library')).toBeVisible()
  expect(await shown(page)).toEqual(EVERY)
  await expect(page.getByTestId('all-topics')).toHaveAttribute('aria-current', 'true')
  await expect(counter(page)).toContainText(/^0 \/ \d+ solved · 0 known/)
  await expect(page.getByTestId('topic-pager')).toHaveCount(0)

  // a double click is one step in the history
  const before = await page.evaluate(() => history.length)
  await item(page, 'JOINs').dblclick()
  await expect(page).toHaveURL(/#practice=exam&at=joins$/)
  expect(await shown(page)).toEqual(['joins'])
  expect(await page.evaluate(() => history.length)).toBe(before + 1)
  await expect(item(page, 'JOINs')).toHaveAttribute('aria-current', 'true')
  await expect(section(page, 'joins').getByRole('heading', { level: 2 })).toBeInViewport()
  await expect(counter(page)).toHaveText(/^0 \/ \d+ solved$/)
  await expect(counter(page)).toHaveAttribute('title', /^All topics 0 \/ \d+ solved/)

  // previous and next walk the topics
  await page.getByTestId('next-topic').click()
  await expect(page).toHaveURL(/at=subqueries$/)
  expect(await shown(page)).toEqual(['subqueries'])
  await expect(section(page, 'subqueries').getByRole('heading', { level: 2 })).toBeInViewport()
  await page.getByTestId('prev-topic').click()
  await expect(page).toHaveURL(/at=joins$/)

  await page.getByTestId('all-topics').click()
  await expect(page).toHaveURL(/#practice=exam$/)
  expect(await shown(page)).toEqual(EVERY)

  // Back and Forward follow the filter
  await page.goBack()
  await expect(page).toHaveURL(/at=joins$/)
  await expect.poll(() => shown(page)).toEqual(['joins'])
  await page.goBack()
  await expect(page).toHaveURL(/at=subqueries$/)
  await expect.poll(() => shown(page)).toEqual(['subqueries'])
  await page.goForward()
  await expect.poll(() => shown(page)).toEqual(['joins'])

  // a reload keeps the topic
  await page.reload()
  await expect(section(page, 'joins')).toBeVisible()
  expect(await shown(page)).toEqual(['joins'])

  // the ends have one button each
  await item(page, 'The library').click()
  await expect(page.getByTestId('prev-topic')).toHaveCount(0)
  await expect(counter(page)).toHaveText('0 / 6 solved')
  // section 8 is a row that unfolds its parts: the last part has no next topic
  await item(page, 'Triggers, cursors and views').click()
  await item(page, 'Views and WITH').click()
  await expect(page.getByTestId('next-topic')).toHaveCount(0)
  expectNoErrors()
})

test('a link to a task in another topic switches to it; a solved task counts in both; unknown ids show everything', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&at=group-by')
  await expect(section(page, 'group-by')).toBeVisible()
  await page.evaluate(() => (location.hash = '#practice=exam&task=ex2-fix-left-join'))
  const task = page.locator('#task-ex2-fix-left-join')
  await expect(task).toBeInViewport()
  await expect(page).toHaveURL(/#practice=exam&at=joins&task=ex2-fix-left-join$/)
  expect(await shown(page)).toEqual(['joins'])

  // Run and Check work in a topic shown alone, and Restore tables stays in the header
  const editor = task.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText("SELECT m.full_name, COUNT(l.loan_id) AS loans FROM exam.members m LEFT JOIN exam.loans l ON l.member_id = m.member_id WHERE m.city = N'Lisbon' GROUP BY m.member_id, m.full_name ORDER BY m.full_name;")
  await task.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(task.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()
  await expect(counter(page)).toHaveText(/^1 \/ \d+ solved$/)
  await expect(counter(page)).toHaveAttribute('title', /^All topics 1 \/ \d+ solved/)
  await expect(page.getByTestId('restore-tables')).toBeEnabled()

  // another topic, and back: the overall number stays, the answer's verdict is still there
  await item(page, 'Subqueries').click()
  await expect(counter(page)).toHaveText(/^0 \/ \d+ solved$/)
  await expect(counter(page)).toHaveAttribute('title', /^All topics 1 \/ \d+ solved/)
  await item(page, 'JOINs').click()
  await expect(task.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()

  for (const hash of ['at=no-such-topic', 'task=no-such-task']) {
    await page.goto('/')
    // a link followed while the page is still starting (WebKit, Firefox: a hash change before the app listens) is not seen: wait for the engine, as a person who has the page open does
    await expect(page.getByText(/^DuckDB \d/)).toBeVisible({ timeout: 120_000 })
    await page.goto(`/#practice=exam&${hash}`)
    await expect(section(page, 'library')).toBeVisible()
    expect(await shown(page)).toEqual(EVERY)
    await expect(page).toHaveURL(/#practice=exam$/)
  }
  expectNoErrors()
})

test('Continue and "Where was it" switch topics when the target is in another one', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=sql&at=group-by')
  await expect(section(page, 'group-by')).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/at=select&task=/)
  await expect.poll(() => shown(page)).toEqual(['select'])
  await page.goBack()
  await expect.poll(() => shown(page)).toEqual(['group-by'])

  await page.locator('#recall-rail').fill('distinct')
  await page.locator('.recall-results:visible button').first().click()
  await expect.poll(() => shown(page)).not.toEqual(['group-by'])
  expect(await shown(page)).toHaveLength(1)
  expectNoErrors()
})

test('a phone with no localStorage: the select filters, nothing reaches past the screen', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('storage disabled') } })
  })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/#practice=exam')
  const select = page.getByRole('combobox', { name: 'Go to section' })
  await expect(select.locator('option[value="test:joins"]')).toHaveText('2 Test this section')
  await select.selectOption('joins')
  // nothing remembered: the section opens one task per screen, on the first class task (the Basic one, number 6)
  await expect(page).toHaveURL(/section=joins&t=6$/)
  await expect.poll(() => shown(page)).toEqual(['joins'])
  const wide = await page.getByTestId('sql-practice').evaluate((root) => Math.max(...[...root.querySelectorAll('*')].map((el) => el.getBoundingClientRect().right)))
  expect(wide).toBeLessThanOrEqual(376)
  await select.selectOption('subqueries')
  await expect.poll(() => shown(page)).toEqual(['subqueries'])
  await select.selectOption('')
  await expect(page).toHaveURL(/#practice=exam$/)
  expect(await shown(page)).toEqual(EVERY)
  expectNoErrors()
})
