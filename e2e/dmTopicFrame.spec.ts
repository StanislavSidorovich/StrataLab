// The right column of a Data Mining topic as on the DBMS exam page: In class / At home / Test for that topic only (questions, Code
// tasks, the topic's calculation), the project link, "Theory only", and every old address (`&code=<chapter>&t=<n>`, `&gen=`, `&q=`).
// Chromium; SHOTS=<dir> saves screenshots. Fails on any console or page error.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${name}.png` })
}
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

const chips = (page: Page, group: string) => page.locator(`[data-testid="${group}"] .ps-chip`)
const tasksOf = (page: Page, group: string) => chips(page, group).evaluateAll((l) => l.map((c) => (c as HTMLElement).dataset.task!))
const current = (page: Page) => page.locator('.ps-chip[aria-current="step"]').getAttribute('data-task')

test('a topic with questions, Code tasks and a calculation: In class, At home, Test and the project stage', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm&topic=prep-08')
  await expect(page.getByTestId('task-groups')).toBeVisible()
  const inClass = await tasksOf(page, 'group-class')
  const home = await tasksOf(page, 'group-home')
  // the calculation of the topic is a chip in class; Basic/Core questions and Fix/Pick tasks too
  expect(inClass).toContain('scaling')
  expect(inClass.some((id) => id.startsWith('dm-prep-08-'))).toBe(true)
  expect(inClass.some((id) => id.startsWith('dm-code-'))).toBe(true)
  // only this topic's tasks: a Code task of another topic of the chapter is not here
  expect([...inClass, ...home].filter((id) => id.startsWith('dm-code-')).length).toBeGreaterThan(5)
  expect([...inClass, ...home].some((id) => id.startsWith('dm-prep-14'))).toBe(false)
  // At home: Exam+ questions and "Write it yourself" tasks, then the project stage
  expect(home.length).toBeGreaterThan(0)
  await expect(page.getByTestId('group-test')).toBeVisible()
  await expect(page.getByTestId('project-row')).toContainText('Stage 3')
  // questions come before Code tasks before the calculation inside the group, the easier question first
  const levels = await page.locator('[data-testid="group-class"] .ps-chip').evaluateAll((l) => l.map((c) => c.querySelector('.ps-mark')?.getAttribute('data-level') ?? ''))
  const q = inClass.map((id, i) => ({ id, level: levels[i] })).filter((x) => x.id.startsWith('dm-prep-08-'))
  expect(q.map((x) => ['basic', 'core'].indexOf(x.level))).toEqual([...q.map((x) => ['basic', 'core'].indexOf(x.level))].sort())
  // the Code tasks sit in a row of their own, each chip naming its kind; the calculation in a Calc row under it
  const rows = page.locator('[data-testid="code-row"] .ps-chip')
  expect((await rows.evaluateAll((l) => l.map((c) => (c as HTMLElement).dataset.task!))).every((id) => id.startsWith('dm-code-'))).toBe(true)
  await expect(page.locator('[data-testid="group-class"] [data-testid="code-row"] .ps-chip-kind').first()).toHaveText(/^(Fix the code|Pick the line)$/)
  await expect(page.locator('[data-testid="group-home"] [data-testid="code-row"] .ps-chip-kind').first()).toHaveText('Write it yourself')
  await expect(page.locator('[data-testid="calc-row"] .ps-chip')).toHaveAttribute('data-task', 'scaling')
  await shot(page, 'topic-all-groups-1366')

  await page.getByTestId('group-test').click()
  await expect(page).toHaveURL(/#course=dm&test=prep-08$/)
  await page.goBack()
  await page.getByTestId('project-row').locator('a').first().click()
  await expect(page).toHaveURL(/#course=dm&project=scale&t=\d+&from=prep-08$/)
  await page.getByTestId('project-back').click()
  await expect(page.getByTestId('task-groups')).toBeVisible()
  done()
})

test('a topic with no Code task and no calculation: In class and At home from its questions; a group with nothing is not drawn', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm&topic=intro-01')
  await expect(page.getByTestId('course-question')).toBeVisible()
  await expect(page.getByTestId('task-groups')).toBeVisible()
  const all = [...(await tasksOf(page, 'group-class')), ...(await tasksOf(page, 'group-home'))]
  expect(all.length).toBeGreaterThan(3)
  expect(all.every((id) => id.startsWith('dm-intro-01-'))).toBe(true)
  await expect(page.getByTestId('dm-code')).toHaveCount(0)
  await expect(page.getByTestId('group-project')).toHaveCount(0) // the project does not use this topic
  // a topic with only Exam+ and Write tasks has no In class row of tasks; here the rows that exist are all non-empty
  for (const g of ['group-class', 'group-home']) if (await page.getByTestId(g).count()) expect(await chips(page, g).count() + (await page.getByTestId(g).locator('.ps-extra').count())).toBeGreaterThan(0)
  await shot(page, 'topic-questions-only-1366')
  done()
})

test('Theory only: no tasks column on any topic, remembered, and it works with storage blocked', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm&topic=kmeans-01')
  await expect(page.getByTestId('theory-only')).toHaveAttribute('aria-pressed', 'false')
  await page.getByTestId('theory-only').click()
  await expect(page.getByTestId('theory-only')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('course-question')).toHaveCount(0)
  await expect(page.getByTestId('task-groups')).toHaveCount(0)
  await expect(page.getByTestId('topic-card')).toBeVisible()
  await shot(page, 'theory-only-1366')
  // another topic and a reload stay theory only
  await page.goto('/#course=dm&topic=som-02')
  await page.reload()
  await expect(page.getByTestId('course-question')).toHaveCount(0)
  await expect(page.getByTestId('topic-card')).toBeVisible()
  // Show tasks (in the page) turns it off
  await page.getByTestId('theory-only-off').click()
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await expect(page.getByTestId('theory-only')).toHaveAttribute('aria-pressed', 'false')
  done()
})

test('Theory only with localStorage that throws: the switch works for the session', async ({ page }) => {
  const done = watchErrors(page)
  await page.addInitScript(() => {
    const boom = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    const get = Storage.prototype.getItem
    Storage.prototype.getItem = function (k: string) {
      return k.startsWith('stratalab.dm-theory') ? boom() : get.call(this, k)
    }
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (k: string, v: string) {
      return k.startsWith('stratalab.dm-theory') ? boom() : set.call(this, k, v)
    }
  })
  await page.goto('/#course=dm&topic=kmeans-01')
  await page.getByTestId('theory-only').click()
  await expect(page.getByTestId('course-question')).toHaveCount(0)
  done()
})

test('old addresses: a Code task lands on its topic, a calculation on its chip, a question on its number; a number past the end is not an error', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  // `&code=<chapter>&t=<n>` without a topic: the topic of that task, the task on screen
  await page.goto('/#course=dm&code=vis&t=2')
  await expect(page.getByTestId('dm-code')).toBeVisible()
  expect(await current(page)).toBe('dm-code-vis-02')
  await expect(page).toHaveURL(/#course=dm&topic=vis-01&code=vis&t=2$/)
  // a topic in the address that is not the task's: the task's own topic wins
  await page.goto('/#course=dm&topic=vis-12&code=vis&t=2')
  expect(await current(page)).toBe('dm-code-vis-02')
  // a task number past the end: the topic's first Code task, no error
  await page.goto('/#course=dm&topic=vis-01&code=vis&t=999')
  await expect(page.getByTestId('dm-code')).toBeVisible()
  // no task number: the address's topic
  await page.goto('/#course=dm&topic=prep-05&code=prep')
  await expect(page.getByTestId('step-title')).toContainText('Missing Value')
  expect(await current(page)).toMatch(/^dm-code-prep-/)
  // a chapter with no tasks: the topic, as before
  await page.goto('/#course=dm&topic=intro-01&code=intro')
  await expect(page.getByTestId('course-question')).toBeVisible()
  // `&gen=` on a topic: its calculation chip
  await page.goto('/#course=dm&topic=prep-08&gen=scaling&seed=777')
  await expect(page.getByTestId('gen-seed')).toHaveText('777')
  expect(await current(page)).toBe('scaling')
  // `&q=n`: that question, in whatever group it is
  await page.goto('/#course=dm&topic=prep-08&q=3')
  await expect(page.getByTestId('course-question')).toBeVisible()
  expect(await current(page)).toBe('dm-prep-08-003')
  // the calculation is also a page of its own, and the list stays
  await page.goto('/#course=dm&gen=scaling&seed=5')
  await expect(page.getByTestId('gen-task')).toBeVisible()
  // an unknown topic still says so
  await page.goto('/#course=dm&topic=nope-99')
  await expect(page.getByTestId('course-unknown')).toContainText('nope-99')
  done()
})

test('progress is kept between the groups: an answer, a Code task chip and back', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm&topic=kmeans-03&q=1')
  const first = (await current(page))!
  await page.getByTestId('course-option').first().click()
  await page.getByTestId('course-check-btn').click()
  await expect(page.getByTestId('course-verdict')).toBeVisible()
  await page.locator('.ps-chip[data-task^="dm-code-"]').first().click()
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await page.locator(`.ps-chip[data-task="${first}"]`).click()
  await expect(page.getByTestId('course-verdict')).toBeVisible() // the checked answer is still there
  done()
})

test('a phone: the select, the groups wrap, nothing runs off the screen', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 800 })
  for (const h of ['#course=dm&topic=kmeans-01', '#course=dm&topic=prep-08&gen=scaling', '#course=dm&code=vis&t=2']) {
    await page.goto('/' + h)
    await expect(page.getByTestId('dm-rail')).toBeHidden()
    await expect(page.getByTestId('dm-select')).toBeVisible()
    await expect(page.getByTestId('task-groups')).toBeVisible()
    const over = await page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll<HTMLElement>('.dc-main, .ps-head')].map((e) => e.scrollWidth - e.clientWidth)))
    expect(over, h).toBeLessThanOrEqual(0)
  }
  await page.goto('/#course=dm&topic=kmeans-01')
  await shot(page, 'topic-375')
  await page.getByTestId('theory-only').click()
  await expect(page.getByTestId('topic-card')).toBeVisible()
  await shot(page, 'theory-only-375')
  done()
})
