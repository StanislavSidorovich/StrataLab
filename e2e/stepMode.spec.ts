// "One by one" on the practice pages: the topic's card on the left and one task on the right, the numbered switcher,
// Prev / Next and Alt+arrows, the address of a step, the switch to the list and back, the card after the last task, the
// note on leaving a section early, a narrow window, a phone, and no localStorage. On a 1366x768 screen the page itself
// never scrolls: each column does. Fails on any console error.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { JOINS } from '../src/data/examPrep/s02-joins'
import { tasksOf } from '../src/data/practiceBook'

/** the tasks of the section most walks use, as the book has them, and the place of the one they solve */
const JOIN_TASKS = tasksOf(JOINS).map((t) => t.id)
const FIX = JOIN_TASKS.indexOf('ex2-fix-left-join') + 1

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

const title = (page: Page) => page.getByTestId('step-title')
const next = (page: Page) => page.getByTestId('step-next')
const prev = (page: Page) => page.getByTestId('step-prev')
const card = (page: Page) => page.getByTestId('topic-card')
const chip = (page: Page, n: number) => page.getByRole('group', { name: 'Tasks in this section' }).getByRole('button', { name: new RegExp(`^Task ${n}(,|$)`) })
const tasks = (page: Page) => page.locator('[id^="task-"]:visible')
const item = (page: Page, name: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name })
/** How far the practice page scrolls: 0 when all of it is on screen. */
const overflow = (page: Page) => page.locator('[data-practice-scroll]').evaluate((e) => e.scrollHeight - e.clientHeight)
/** Set SHOTS=<folder> to keep screenshots. */
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${name}.png` })
}

test.use({ viewport: { width: 1366, height: 768 } })

test('two columns: the topic card stays while the tasks that share it change; chips, Prev, Next, Alt+arrows, the address', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&at=joins')
  await expect(title(page)).toHaveText(/^JOINs · 1 \/ \d+$/)
  const total = Number((await title(page).innerText()).split('/')[1])
  await expect(page).toHaveURL(/#practice=exam&section=joins&t=1$/)
  await expect(page.getByTestId('step-solved')).toHaveText(`0 of ${total} solved`)
  await expect(page.getByRole('group', { name: 'Tasks in this section' }).getByRole('button')).toHaveCount(total)
  await expect(tasks(page)).toHaveCount(1)
  await expect(prev(page)).toBeDisabled()
  // the card: the section, its note and an example to run, to the left of the task, both on screen
  await expect(card(page)).toContainText('JOINs')
  await expect(card(page).locator('#example-ex-join-left')).toBeVisible()
  await expect(page.getByTestId('show-example')).toBeHidden()
  const left = (await card(page).boundingBox())!
  const right = (await tasks(page).boundingBox())!
  expect(left.x + left.width).toBeLessThanOrEqual(right.x)
  await expect(next(page)).toBeInViewport()
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  await shot(page, 'step-two-columns')

  // a double click is one step; tasks under the same note share the card, so it holds still
  await next(page).dblclick()
  await expect(title(page)).toContainText('· 2 /')
  await expect(page).toHaveURL(/section=joins&t=2$/)
  await expect(tasks(page)).toHaveCount(1)
  await expect(card(page).locator('#example-ex-join-left')).toBeVisible()
  await next(page).click()
  await expect(title(page)).toContainText('· 3 /')
  await expect(card(page).locator('#example-ex-join-count')).toBeVisible()
  await next(page).click()
  await expect(title(page)).toContainText('· 4 /')
  await expect(card(page).locator('#example-ex-join-count')).toBeVisible()
  await prev(page).click()
  await prev(page).click()
  await expect(title(page)).toContainText('· 2 /')

  // a number jumps to its task
  await chip(page, 5).click()
  await expect(title(page)).toContainText('· 5 /')
  await expect(chip(page, 5)).toHaveAttribute('aria-current', 'step')
  await expect(page).toHaveURL(/section=joins&t=5$/)
  await chip(page, 1).click()

  // from inside the editor: Alt+arrows walk, plain arrows are the editor's
  await tasks(page).locator('.cm-content').click()
  await page.keyboard.press('ArrowRight')
  await expect(title(page)).toContainText('· 1 /')
  await page.keyboard.press('Alt+ArrowRight')
  await expect(title(page)).toContainText('· 2 /')
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(title(page)).toContainText('· 1 /')
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page).toHaveURL(/section=joins&t=1$/)

  // a reload keeps the step
  await next(page).click()
  await page.reload()
  await expect(title(page)).toContainText('· 2 /')

  // old links, and a number past the end
  await chip(page, 1).click()
  await page.evaluate(() => (location.hash = '#practice=exam&task=ex2-fix-left-join'))
  await expect(page.locator('#task-ex2-fix-left-join')).toBeInViewport()
  await expect(page).toHaveURL(new RegExp(`section=joins&t=${FIX}$`))
  await page.evaluate(() => (location.hash = '#practice=exam&section=joins&t=99'))
  await expect(title(page)).toHaveText(`JOINs · ${total} / ${total}`)
  expectNoErrors()
})

test('Check counts once; the list and back; the card after the last task', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto(`/#practice=exam&section=joins&t=${FIX}`)
  const task = page.locator('#task-ex2-fix-left-join')
  // the engine first: the editor is made again once the tables are there, and typed text would go to the old one
  await expect(task.getByRole('button', { name: 'Check', exact: true })).toBeEnabled()
  await expect(page.getByTestId('restore-tables')).toBeEnabled()
  await task.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText("SELECT m.full_name, COUNT(l.loan_id) AS loans FROM exam.members m LEFT JOIN exam.loans l ON l.member_id = m.member_id WHERE m.city = N'Lisbon' GROUP BY m.member_id, m.full_name ORDER BY m.full_name;")
  const check = task.getByRole('button', { name: 'Check', exact: true })
  await check.click()
  const right = task.getByRole('status').filter({ hasText: 'Correct!' })
  await expect(right).toBeInViewport()
  await expect(page.getByTestId('step-solved')).toContainText(/^1 of \d+ solved$/)
  await check.click()
  await expect(right).toBeVisible()
  await expect(page.getByTestId('step-solved')).toContainText(/^1 of \d+ solved$/)
  await expect(chip(page, FIX)).toHaveAttribute('data-solved', 'true')
  await expect(chip(page, FIX)).toHaveAccessibleName(`Task ${FIX}, solved`)
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  await shot(page, 'step-solved')

  // the same tasks as a list: all of the section's, the answer's verdict still there
  await page.getByRole('button', { name: 'All tasks in section' }).click()
  await expect(page).toHaveURL(/at=joins&task=ex2-fix-left-join$/)
  await expect.poll(() => tasks(page).count()).toBeGreaterThan(3)
  await expect(right).toBeVisible()
  // the choice is remembered
  await page.goto('/#practice=exam&at=joins')
  await page.reload()
  await expect(page.getByRole('button', { name: 'All tasks in section' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'One by one' }).click()
  await expect(tasks(page)).toHaveCount(1)

  // past the last task: the card, then the next section
  const total = Number((await title(page).innerText()).split('/')[1])
  await page.evaluate((t) => (location.hash = `#practice=exam&section=joins&t=${t}`), total)
  await expect(title(page)).toHaveText(`JOINs · ${total} / ${total}`)
  await next(page).click()
  const finish = page.getByTestId('step-finish')
  await expect(finish).toContainText(`End of the section: 1 of ${total} solved`)
  await expect(next(page)).toBeDisabled()
  await prev(page).click()
  await expect(finish).toBeHidden()
  await next(page).click()

  // on to the next section: one solved of two asked for, so the note comes first
  await finish.getByTestId('finish-next-section').click()
  await page.getByTestId('stay-notice').getByRole('button', { name: 'Go anyway' }).click()
  await expect(title(page)).toContainText('Subqueries · 1 /')
  expectNoErrors()
})

test('with every task solved the card says the section is done', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  const n = JOIN_TASKS.length
  await page.addInitScript((ids) => localStorage.setItem('stratalab.exam-practice.v1', JSON.stringify({ solved: ids })), JOIN_TASKS)
  await page.goto(`/#practice=exam&section=joins&t=${n}`)
  await expect(page.getByTestId('step-solved')).toHaveText(`${n} of ${n} solved`)
  await next(page).click()
  await expect(page.getByTestId('step-finish')).toContainText(`Section done: ${n} / ${n}`)
  await shot(page, 'step-finish')
  await page.getByTestId('finish-next-section').click()
  await expect(title(page)).toContainText('Subqueries · 1 /')
  await expect(page.getByTestId('stay-notice')).toHaveCount(0)
  expectNoErrors()
})

test('leaving a section with little solved: a note, never a block', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  const note = page.getByTestId('stay-notice')
  await page.goto('/#practice=exam')
  // from All topics: nothing to say
  await item(page, 'JOINs').click()
  await expect(note).toHaveCount(0)
  await item(page, 'Subqueries').click()
  await expect(note).toContainText('Solve at least 2 tasks in JOINs to lock it in')
  await expect(title(page)).toContainText('JOINs')
  await shot(page, 'step-stay-notice')
  // still free to work here
  await next(page).click()
  await expect(note).toHaveCount(0)
  await item(page, 'Subqueries').click()
  await note.getByRole('button', { name: 'Go anyway' }).click()
  await expect(title(page)).toContainText('Subqueries')
  // asked twice goes
  await item(page, 'JOINs').click()
  await item(page, 'JOINs').click()
  await expect(title(page)).toContainText('JOINs')
  await item(page, 'GROUP BY').click()
  await note.getByRole('button', { name: "Don't show again" }).click()
  await expect(title(page)).toContainText('GROUP BY')
  await page.reload()
  await item(page, 'Subqueries').click()
  await expect(title(page)).toContainText('Subqueries')
  await expect(note).toHaveCount(0)
  expectNoErrors()
})

test('on 1366x768 the page never scrolls, whichever task of the book is shown', async ({ page }) => {
  test.setTimeout(300_000)
  const expectNoErrors = watchErrors(page)
  const scrolls: string[] = []
  const inside: string[] = []
  let seen = 0
  await page.goto('/#practice=exam')
  await expect(page.locator('#section-library')).toBeVisible()
  const ids = await page.locator('[data-section]').evaluateAll((els) => els.map((el) => el.getAttribute('data-section')!))
  for (const id of ids.filter((x) => x !== 'library')) {
    await page.goto(`/#practice=exam&section=${id}&t=1`)
    await expect(title(page)).toContainText('· 1 /')
    const total = Number((await title(page).innerText()).split('/')[1])
    for (let t = 1; t <= total; t++) {
      await expect(title(page)).toContainText(`· ${t} / ${total}`)
      await expect(tasks(page)).toHaveCount(1)
      await expect(next(page)).toBeInViewport()
      await page.waitForTimeout(100)
      await expect(page.locator('.ps-task:visible').getByRole('button', { name: 'Check', exact: true }), `${id} ${t}: Check in sight`).toBeInViewport()
      const over = await overflow(page)
      if (over > 0) scrolls.push(`${id} ${t}: ${over}px`)
      if ((await page.locator('.ps-task:visible').evaluate((e) => e.scrollHeight - e.clientHeight)) > 1) inside.push(`${id} ${t}`)
      seen++
      if (t < total) await next(page).click()
    }
  }
  console.log(`measured ${seen} tasks at 1366x768; the task column scrolls on ${inside.length}: ${inside.join(', ')}`)
  expect(scrolls, 'tasks where the page scrolls').toEqual([])
  expectNoErrors()
})

test('under 1000 px the columns stack and the card is behind "Show example"', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 960, height: 700 })
  await page.goto('/#practice=exam&section=joins&t=1')
  await expect(title(page)).toContainText('JOINs · 1 /')
  await expect(card(page)).toBeHidden()
  await page.getByTestId('show-example').click()
  await expect(card(page).locator('#example-ex-join-left')).toBeVisible()
  await shot(page, 'step-narrow')
  await page.getByTestId('show-example').click()
  await expect(card(page)).toBeHidden()
  expectNoErrors()
})

test('a phone with no localStorage: one column, the example on request, no note on leaving', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('storage disabled') } })
  })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/#practice=exam&at=joins')
  await expect(title(page)).toContainText('JOINs · 1 /')
  const wide = () => page.getByTestId('sql-practice').evaluate((root) => Math.max(...[...root.querySelectorAll('[data-section] *')].filter((el) => !el.closest('.cm-editor, pre, .overflow-x-auto, .rc-scroll')).map((el) => el.getBoundingClientRect().right)))
  expect(await wide()).toBeLessThanOrEqual(376)
  await expect(card(page)).toBeHidden()
  await page.getByTestId('show-example').click()
  await expect(card(page)).toBeVisible()
  expect(await wide()).toBeLessThanOrEqual(376)
  await page.getByTestId('show-example').click()
  await chip(page, 2).click()
  await expect(title(page)).toContainText('· 2 /')
  expect(await wide()).toBeLessThanOrEqual(376)
  await shot(page, 'step-phone')
  await page.getByRole('combobox', { name: 'Go to section' }).selectOption('subqueries')
  await expect(title(page)).toContainText('Subqueries')
  await expect(page.getByTestId('stay-notice')).toHaveCount(0)
  expectNoErrors()
})

test('SQL for Analysis keeps the list, and can go one by one', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  // the title, subtitle and overall counter belong to the overview; a section's header is the switch, its name and its own count
  await page.goto('/#practice=sql')
  await expect(page.getByTestId('practice-subtitle')).toContainText('answer business questions')
  await page.goto('/#practice=sql&at=group-by')
  await expect(page.getByTestId('practice-subtitle')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'All tasks in section' })).toHaveAttribute('aria-pressed', 'true')
  await expect(title(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'One by one' }).click()
  await expect(title(page)).toContainText('· 1 /')
  await expect(page).toHaveURL(/#practice=sql&section=group-by&t=1$/)
  await expect(tasks(page)).toHaveCount(1)
  expectNoErrors()
})

test('difficulty: a mark under each number, a label by the task, in both views; code in the card is never cut', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  const all = tasksOf(JOINS)
  const hard = all.findIndex((t) => t.level === 'exam') + 1
  const { trap } = all[hard - 1]
  await page.goto(`/#practice=exam&section=joins&t=${hard}`)
  await expect(page.getByTestId('level-legend')).toHaveText('BasicCoreExam+')
  await expect(page.locator('.ps-chip .ps-mark')).toHaveCount(all.length)
  await expect(chip(page, hard)).toHaveAttribute('title', `Exam+: ${trap}`)
  await expect(chip(page, hard).locator('.ps-mark i')).toHaveCount(3)
  await expect(tasks(page).getByTestId('task-level')).toHaveText(`Exam+: ${trap}`)
  // every line of code in the card is inside its box
  const cut = () => card(page).locator('pre').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))
  for (let t = 1; t <= all.length; t++) {
    await chip(page, t).click()
    await expect(title(page)).toContainText(`· ${t} /`)
    expect(await cut(), `card of task ${t}`).toEqual([])
  }
  await chip(page, 1).click()
  await expect(card(page).locator('#example-ex-join-left .cm-content')).toBeVisible()
  await shot(page, 'levels-joins')
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await shot(page, 'levels-joins-dark')
  await page.getByRole('button', { name: 'All tasks in section' }).click()
  await expect(page.locator('#section-joins [data-testid="task-level"]:visible')).toHaveCount(all.length)
  // the other book has no levels
  await page.goto('/#practice=sql&section=group-by&t=1')
  await expect(title(page)).toContainText('· 1 /')
  await expect(page.getByTestId('level-legend')).toHaveCount(0)
  await expect(page.locator('.ps-mark')).toHaveCount(0)
  expectNoErrors()
})
