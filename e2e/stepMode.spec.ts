// "One by one" on the practice pages: the topic's card on the left and one task on the right, the numbered switcher,
// Prev / Next and Alt+arrows, the address of a step, the switch to the list and back, the card after the last task, the
// tip about solving a couple, the mode choice on All topics, the expected box's height, a narrow window, a phone, and no localStorage. On a 1366x768 screen the page itself
// never scrolls: each column does. Fails on any console error.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { JOINS } from '../src/data/examPrep/s02-joins'
import { tasksOf } from '../src/data/practiceBook'

/** These walks measure the two columns of a task. The "Why this topic" card (its own tests: whyCard.spec.ts) sits above them on the first task, so it starts folded here. */
const foldWhy = (page: Page) => page.addInitScript(() => ['select-null', 'joins', 'subqueries', 'group-by', 'change', 'constraints', 'procedures', 'triggers-views'].forEach((id) => localStorage.setItem(`why.${id}`, 'hidden')))

/** the tasks of the section most walks use, as the book has them, and the place of the one they solve */
const JOIN_TASKS = tasksOf(JOINS).map((t) => t.id)
const FIX = JOIN_TASKS.indexOf('ex2-fix-left-join') + 1
// One by one walks the class tasks first (Basic, then Core), then the at-home ones (Exam+); a task keeps its number.
const WALK = [6, 11, 1, 2, 5, 9, 10, 12, 13, 3, 4, 7, 8, 14]
const FIRST = WALK[0]
const LAST = WALK[WALK.length - 1]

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
const chip = (page: Page, n: number) => page.getByTestId('step-header').getByRole('button', { name: new RegExp(`^Task ${n}(,|$)`) })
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
  await foldWhy(page)
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam&at=joins')
  await expect(title(page)).toHaveText(new RegExp(`^JOINs · ${FIRST} / \\d+$`))
  const total = Number((await title(page).innerText()).split('/').pop())
  await expect(page).toHaveURL(new RegExp(`#practice=exam&section=joins&t=${FIRST}$`))
  await expect(page.getByTestId('step-solved')).toHaveText(`0 of ${total} solved`)
  // the numbers in two groups, in the order they are walked: 9 in class with the Basic ones first, 5 at home
  await expect(page.getByRole('group', { name: 'In class' }).locator('.ps-chip')).toHaveText(WALK.slice(0, 9).map(String))
  await expect(page.getByRole('group', { name: 'At home' }).locator('.ps-chip')).toHaveText(WALK.slice(9).map(String))
  await expect(page.locator('.ps-chip:visible')).toHaveCount(total)
  await expect(tasks(page)).toHaveCount(1)
  await expect(prev(page)).toBeDisabled()
  // the card: the section, its note and an example to run, to the left of the task, both on screen
  await expect(card(page)).toContainText('JOINs')
  await expect(card(page).locator('#example-ex-join-self')).toBeVisible()
  await expect(page.getByTestId('show-example')).toBeHidden()
  const left = (await card(page).boundingBox())!
  const right = (await tasks(page).boundingBox())!
  expect(left.x + left.width).toBeLessThanOrEqual(right.x)
  await expect(next(page)).toBeInViewport()
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  await shot(page, 'step-two-columns')

  // a double click is one step; tasks under the same note share the card, so it holds still
  await next(page).dblclick()
  await expect(title(page)).toContainText('· 11 /')
  await expect(page).toHaveURL(/section=joins&t=11$/)
  await expect(tasks(page)).toHaveCount(1)
  await expect(card(page).locator('#example-ex-join-full')).toBeVisible()
  await next(page).click()
  await expect(title(page)).toContainText('· 1 /')
  await expect(card(page).locator('#example-ex-join-left')).toBeVisible()
  await next(page).click()
  await expect(title(page)).toContainText('· 2 /')
  await expect(card(page).locator('#example-ex-join-left')).toBeVisible()
  await next(page).click()
  await expect(title(page)).toContainText('· 5 /')
  await expect(card(page).locator('#example-ex-join-count')).toBeVisible()
  await prev(page).click()
  await prev(page).click()
  await expect(title(page)).toContainText('· 1 /')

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
  // nothing before the first task of the walk
  await chip(page, FIRST).click()
  await expect(prev(page)).toBeDisabled()
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page).toHaveURL(new RegExp(`section=joins&t=${FIRST}$`))

  // a reload keeps the step
  await next(page).click()
  await page.reload()
  await expect(title(page)).toContainText('· 11 /')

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
  // on a short screen the editor is below the fold of the task's column, and is made only near the screen
  await task.locator('.task-with-expected').evaluate((e) => e.scrollIntoView())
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
  await expect(chip(page, FIX)).toHaveAccessibleName(`Task ${FIX}, Fix, solved`)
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
  const total = Number((await title(page).innerText()).split('/').pop())
  await page.evaluate((t) => (location.hash = `#practice=exam&section=joins&t=${t}`), LAST)
  await expect(title(page)).toHaveText(`JOINs · ${LAST} / ${total}`)
  await next(page).click()
  const finish = page.getByTestId('step-finish')
  await expect(finish).toContainText(`End of the section: 1 of ${total} solved`)
  await expect(next(page)).toBeDisabled()
  await prev(page).click()
  await expect(finish).toBeHidden()
  await next(page).click()

  // on to the next section: one solved of two asked for, and nothing holds the learner back
  await finish.getByTestId('finish-next-section').click()
  await expect(title(page)).toContainText(/Subqueries · \d+ \//)
  await expect(page.getByTestId('lock-in-tip')).toContainText('Tip: solve 2 here before moving on · 0/2')
  expectNoErrors()
})

test('with every task solved the card says the section is done', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  const n = JOIN_TASKS.length
  await page.addInitScript((ids) => localStorage.setItem('stratalab.exam-practice.v1', JSON.stringify({ solved: ids })), JOIN_TASKS)
  await page.goto(`/#practice=exam&section=joins&t=${LAST}`)
  await expect(page.getByTestId('step-solved')).toHaveText(`${n} of ${n} solved`)
  await next(page).click()
  await expect(page.getByTestId('step-finish')).toContainText(`Section done: ${n} / ${n}`)
  await shot(page, 'step-finish')
  await page.getByTestId('finish-next-section').click()
  // the next section is not started: its own line says so, and the finished one has none
  await expect(title(page)).toContainText(/Subqueries · \d+ \//)
  await expect(page.getByTestId('lock-in-tip')).toHaveText(/· 0\/2$/)
  expectNoErrors()
})

test('a section asks for two solved in a steady line, never a pop-up and never a block', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  const tip = page.getByTestId('lock-in-tip')
  await page.goto('/#practice=exam')
  await item(page, 'JOINs').click()
  await expect(tip).toHaveText('Tip: solve 2 here before moving on · 0/2')
  await shot(page, 'step-lock-in-tip')
  // leaving goes straight: no notice in this section, none in the next; the line is there in every section alike
  await item(page, 'GROUP BY').click()
  await expect(title(page)).toContainText('GROUP BY')
  await expect(tip).toHaveText('Tip: solve 2 here before moving on · 0/2')
  await expect(page.getByTestId('stay-notice')).toHaveCount(0)
  await item(page, 'Subqueries').click()
  await expect(title(page)).toContainText('Subqueries')
  await expect(tip).toBeVisible()
  expectNoErrors()
})

test('the line counts what is solved, and is gone once two are solved, and for a section marked known', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript((ids) => localStorage.setItem('stratalab.exam-practice.v1', JSON.stringify({ solved: ids.slice(0, 2) })), JOIN_TASKS)
  await page.goto('/#practice=exam&section=joins&t=1')
  await expect(page.getByTestId('step-solved')).toHaveText(/^2 of \d+ solved$/)
  await expect(page.getByTestId('lock-in-tip')).toHaveCount(0)
  await page.goto('/#practice=exam&section=subqueries&t=1')
  await expect(page.getByTestId('lock-in-tip')).toHaveText('Tip: solve 2 here before moving on · 0/2')
  await page.addInitScript(() => localStorage.setItem('stratalab.exam-practice.v1', JSON.stringify({ known: ['subqueries'] })))
  await page.reload()
  await expect(title(page)).toContainText('Subqueries')
  await expect(page.getByTestId('lock-in-tip')).toHaveCount(0)
  expectNoErrors()
})

test('All topics: a small switch says how a section opens; the big button says where to go', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=sql')
  // SQL for Analysis opens as a list by default; the switch on All topics sets how a section opens
  const overview = page.getByRole('group', { name: 'How a section opens' })
  await expect(overview.getByRole('button', { name: 'All tasks in section' })).toHaveAttribute('aria-pressed', 'true')
  const header = page.locator('[data-practice-scroll] > header')
  const startBox = (await header.boundingBox())!
  await overview.getByRole('button', { name: 'One by one' }).click()
  await expect(overview.getByRole('button', { name: 'One by one' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('section-start').first().scrollIntoViewIfNeeded()
  await expect(page.getByTestId('section-start').first()).toHaveText(/^Start/)
  await page.getByTestId('section-start').first().click()
  await expect(title(page)).toContainText('· 1 /')
  // the header is as tall in a section as on All topics
  expect(Math.abs((await header.boundingBox())!.height - startBox.height)).toBeLessThan(4)
  // the big button: a fresh visit starts at section 1; the switch alone moves nowhere
  await page.getByRole('button', { name: 'All topics' }).first().click()
  await expect(page.getByTestId('continue-big')).toHaveText(/^Start: section 1/)
  // the other way: a section opens as a list
  await page.getByRole('group', { name: 'How a section opens' }).getByRole('button', { name: 'All tasks in section' }).click()
  await page.getByTestId('section-start').nth(1).click()
  await expect(title(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'All tasks in section' })).toHaveAttribute('aria-pressed', 'true')
  expectNoErrors()
})

test('a started section says Continue; an unstarted one says Start', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript((ids) => localStorage.setItem('stratalab.exam-practice.v1', JSON.stringify({ solved: ids.slice(0, 1) })), JOIN_TASKS)
  await page.goto('/#practice=exam')
  const joins = page.locator('[data-section="joins"]')
  await expect(joins.getByTestId('section-start')).toHaveText(/^Continue/)
  await expect(page.locator('[data-section="select-null"]').getByTestId('section-start')).toHaveText(/^Start/)
  // The library has its warm-up tasks since v0.150, so it has a Start too
  await expect(page.locator('[data-section="library"]').getByTestId('section-start')).toHaveText(/^Start/)
  await joins.getByTestId('section-start').click()
  await expect(title(page)).toContainText('JOINs')
  expectNoErrors()
})

test('the expected rows and the task take their own height: no empty framed box under them', async ({ page }) => {
  await foldWhy(page)
  // the practice page's own default text is larger (1.5), and at that size this task is taller than its column and scrolls in it
  await page.addInitScript(() => localStorage.setItem('stratalab.practiceZoom.v2', '1.2'))
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1600, height: 1200 })
  await page.goto('/#practice=exam&at=select-null')
  await expect(title(page)).toContainText('· 1 /')
  const expected = page.locator('[data-section="select-null"]').getByTestId('expected-rows').first()
  await expect(expected).toBeVisible()
  const task = (await tasks(page).boundingBox())!
  const column = (await page.locator('[data-practice-scroll]').boundingBox())!
  // the card ends well above the window's bottom, so what is left is page background; Expected ends with its last row
  expect(task.y + task.height).toBeLessThan(column.y + column.height - 40)
  const rows = await expected.locator('tbody tr').count()
  expect(rows).toBeGreaterThan(0)
  const box = (await expected.boundingBox())!
  const lastRow = (await expected.locator('tbody tr').last().boundingBox())!
  expect(box.y + box.height - (lastRow.y + lastRow.height)).toBeLessThan(40)
  await shot(page, 'step-natural-height')
  expectNoErrors()
})

test('on 1366x768 the page never scrolls, whichever task of the book is shown', async ({ page }) => {
  await foldWhy(page)
  test.setTimeout(300_000)
  const expectNoErrors = watchErrors(page)
  const scrolls: string[] = []
  const inside: string[] = []
  let seen = 0
  await page.goto('/#practice=exam')
  await expect(page.locator('#section-library')).toBeVisible()
  const ids = await page.locator('section[data-section]').evaluateAll((els) => els.map((el) => el.getAttribute('data-section')!))
  for (const id of ids.filter((x) => x !== 'library')) {
    await page.goto(`/#practice=exam&section=${id}&t=1`)
    await expect(title(page)).toContainText('· 1 /')
    const total = Number((await title(page).innerText()).split('/').pop())
    // the numbers in the order they are walked, starting at the first of them
    const chips = page.locator('.ps-chip:visible')
    const walk = (await chips.allInnerTexts()).map(Number)
    expect(walk).toHaveLength(total)
    await chips.first().click()
    for (let t = 1; t <= total; t++) {
      await expect(title(page)).toContainText(`· ${walk[t - 1]} / ${total}`)
      await expect(tasks(page)).toHaveCount(1)
      // a part with one task has no Next, only the way to the next part
      // the bonus block is last and has one task: nothing to go on to
      if (id !== 'bonus') await expect(total === 1 ? page.getByTestId('step-next-section') : next(page)).toBeInViewport()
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
  await expect(title(page)).toContainText(`JOINs · ${FIRST} /`)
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
  await expect(chip(page, hard)).toHaveAttribute('title', new RegExp(`· Exam\\+: `)) // the type first, then the level
  await expect(chip(page, hard)).toHaveAttribute('title', new RegExp(trap!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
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
  await card(page).locator('#example-ex-join-left').scrollIntoViewIfNeeded()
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

test('Course coverage on All topics: a percentage by each section, the lesson table; Esc closes the table, a second press clears; none on a book without it', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam')
  const button = page.getByTestId('coverage-overview-button')
  await expect(page.getByTestId('rail-coverage')).toHaveCount(0)
  await button.click()
  const panel = page.getByTestId('coverage-overview')
  await expect(panel).toContainText('Lesson 9')
  await expect(panel).toContainText('SELECT, joins, set operations, NULL')
  await expect(panel.getByRole('row')).toHaveCount(5)
  await expect(panel.getByRole('row', { name: /Lesson 13/ })).toContainText('90%')
  await expect(panel).toContainText('100% = every topic of the lesson has at least one task.')
  await expect(panel.getByRole('link', { name: 'Full list by topic' })).toHaveAttribute('href', /docs\/exam-coverage-2026-12-11\.md$/)
  // a percentage by each section of the list, the numbers of the sections' own data
  await expect(page.getByTestId('rail-coverage').first()).toHaveText(/^\d+%$/)
  expect(await page.getByTestId('rail-coverage').count()).toBeGreaterThanOrEqual(8)
  await shot(page, 'coverage-overview')
  // Esc and a click outside close the table; the percentages stay
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(page.getByTestId('rail-coverage').first()).toBeVisible()
  await button.click() // off
  await expect(page.getByTestId('rail-coverage')).toHaveCount(0)
  await button.click()
  await expect(panel).toBeVisible()
  await page.mouse.click(700, 700)
  await expect(panel).toHaveCount(0)
  // inside a section the list has no percentages
  await item(page, 'JOINs').click()
  await expect(page.getByTestId('rail-coverage')).toHaveCount(0)
  expectNoErrors()
})

test('a book whose sections have no coverage shows no Course coverage button', async ({ page }) => {
  await page.goto('/#practice=sql')
  await expect(page.getByTestId('section-head')).toBeVisible()
  await expect(page.getByTestId('coverage-overview-button')).toHaveCount(0)
})

test('the big button continues in the section touched last, and opens that task', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript((ids) => localStorage.setItem('stratalab.exam-practice.v1', JSON.stringify({ solved: ids.slice(0, 1) })), JOIN_TASKS)
  await page.goto('/#practice=exam&section=joins&t=1')
  await expect(title(page)).toContainText('JOINs')
  await page.getByRole('button', { name: 'All topics' }).first().click()
  const big = page.getByTestId('continue-big')
  await expect(big).toHaveText(new RegExp(`^Continue: section \\d+, task ${FIRST}\\s*$`))
  await big.click()
  await expect(title(page)).toContainText('JOINs')
  await expect(title(page)).toContainText(`· ${FIRST} /`)
  expectNoErrors()
})

test('a phone with no localStorage: the big button says Start: section 0 and fits 375 px', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 700 })
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked') } }))
  await page.goto('/#practice=exam')
  const big = page.getByTestId('continue-big')
  await expect(big).toHaveText(/^Start: section 0/)
  const box = (await big.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
  expectNoErrors()
})
