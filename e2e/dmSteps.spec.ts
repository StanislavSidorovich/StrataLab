// The Data Mining course as the DBMS practice works (`#course=dm`): All topics with counts and one big Start / Continue, a topic
// One by one (card on the left, one question per screen on the right, chips by level, Check, answer and why, Prev / Next, x of n),
// progress in localStorage per question, a double click on Check counting once, deep links with &q=, topics with no questions,
// no localStorage, the Practice menu's Continue, and a phone. Chromium; run with E2E_PORT=4832. Fails on any console or page error.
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

const progress = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('stratalab.dm-progress') ?? '{}') as Record<string, string>)

test('All topics → Start → One by one: answer with Check (double click counts once), Prev / Next, reload keeps it', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: 'All courses' }).click()
  await page.getByRole('link', { name: 'Study cards and questions' }).click()
  await expect(page.getByTestId('course-parts')).toBeVisible()
  await expect(page.getByTestId('course-progress')).toContainText('0 of')
  const big = page.getByTestId('continue-big')
  await expect(big).toContainText('Start:')
  await shot(page, 'dm-all-topics-1366')
  await page.locator('[data-topic="kmeans-01"]').click()
  // the first Code task leads: the topic opens on it, then the questions
  await expect(page).toHaveURL(/#course=dm&topic=kmeans-01&code=clust&t=\d+$/)
  await expect(page.getByTestId('dm-code')).toBeVisible()
  // the topic's questions, Code tasks and calculation are one row of chips (src/core/dmTopicSteps.ts)
  await expect(page.getByTestId('step-title')).toContainText(/Code 1 of \d+$/)
  await expect(page.getByTestId('topic-card')).toBeVisible()
  expect(await page.locator('.ps-chip').count()).toBeGreaterThanOrEqual(9)
  await expect(page.locator('.ps-chip .ps-mark[data-level]').first()).toBeVisible()
  await expect(page.getByTestId('step-solved')).toHaveText(/^0 of \d+ solved$/)
  const here = () => page.locator('.ps-chip[aria-current="step"]').getAttribute('data-task')
  await page.getByTestId('step-next').click()
  await expect(page.getByTestId('course-question')).toBeVisible()
  await expect(page.getByTestId('step-title')).toContainText(/\d+ \/ \d+$/)
  const first = await here()

  const q = page.getByTestId('course-question')
  await expect(q).toHaveCount(1)
  await expect(page.getByTestId('course-check-btn')).toBeDisabled()
  await q.getByTestId('course-option').first().click()
  await page.getByTestId('course-check-btn').dblclick()
  await expect(q.getByTestId('course-verdict')).toBeVisible()
  await expect(q.getByTestId('course-why')).toBeVisible()
  const saved = await progress(page)
  expect(Object.keys(saved)).toHaveLength(1)
  await shot(page, 'dm-step-answered-1366')

  await page.getByTestId('step-next').click()
  await expect(page).toHaveURL(/topic=kmeans-01&(q=\d+|code=\w+&t=\d+|gen=[\w-]+)$/)
  expect(await here()).not.toBe(first)
  await page.getByTestId('step-prev').click()
  expect(await here()).toBe(first)
  // the answer is still there after Prev
  await expect(page.getByTestId('course-verdict')).toBeVisible()

  await page.reload()
  expect(await here()).toBe(first)
  expect(await progress(page)).toEqual(saved)
  // Alt+→ goes on too
  await page.keyboard.press('Alt+ArrowRight')
  expect(await here()).not.toBe(first)
  expectNoErrors()
})

test('deep links: &q= lands on that question, a number past the end clamps, the last Next is the finish card', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#course=dm&topic=kmeans-03&q=3')
  await expect(page.getByTestId('step-title')).toContainText(/· 3 \/ \d+$/)
  await page.goto('/#course=dm&topic=kmeans-03&q=99')
  await page.reload()
  // the last question of the topic: its number is the number of questions, whichever group it is in
  await expect(page.locator('.ps-chip').first()).toBeVisible()
  const questions = await page.locator('button.ps-chip:not([data-task^="dm-code-"])').count()
  await expect(page.getByTestId('step-title')).toContainText(new RegExp(`· ${questions} / \\d+$`))
  for (let i = 0; i < 30 && (await page.getByTestId('step-finish').count()) === 0; i++) await page.getByTestId('step-next').click()
  await expect(page.getByTestId('step-finish')).toContainText(/End of the topic: 0 of \d+ solved/)
  await page.getByTestId('finish-next-section').click()
  await expect(page).toHaveURL(/#course=dm&topic=[a-z0-9-]+(&code=\w+&t=\d+)?$/)
  // the link from the mock exam result still lands on a topic's page
  await page.goto('/#course=dm&topic=nope-99')
  await page.reload()
  await expect(page.getByTestId('course-unknown')).toContainText('nope-99')
  expectNoErrors()
})

test('the ten topics added by the second bank pass have questions in every level; calc and true/false questions render; nothing says "Questions coming"', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  for (const id of ['intro-06', 'intro-08', 'intro-09', 'vis-07', 'rfm-04', 'clust-05', 'clust-06', 'clust-09', 'eval-04', 'sup-02']) {
    await page.goto(`/#course=dm&topic=${id}&q=1`) // a topic with Code tasks would open on one
    await expect(page.getByTestId('step-title')).toContainText(/\d \/ 5$/)
    await expect(page.getByTestId('course-question')).toHaveCount(1)
    await expect(page.getByTestId('course-noquestions')).toHaveCount(0)
    await expect(page.locator('.ps-chip:not([data-task^="dm-code-"]) .ps-mark[data-level]')).toHaveCount(5)
  }
  // all five questions of clust-05 (calc with a table, true/false, multiple choice) open one by one and can be checked
  for (let n = 1; n <= 5; n++) {
    await page.goto(`/#course=dm&topic=clust-05&q=${n}`)
    await page.reload()
    await expect(page.getByTestId('course-question')).toHaveCount(1)
    if (n === 1) await shot(page, 'dm-clust-05-1366')
    await page.getByTestId('course-option').first().click()
    await page.getByTestId('course-check-btn').click()
    await expect(page.getByTestId('course-review')).toBeVisible()
  }
  expectNoErrors()
})

test('without localStorage the course still works (progress in memory)', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    const boom = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    const real = Storage.prototype.getItem
    Storage.prototype.getItem = function (k: string) {
      return k.startsWith('stratalab.dm') || k === 'stratalab.practice-last' ? boom() : real.call(this, k)
    }
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (k: string, v: string) {
      return k.startsWith('stratalab.dm') || k === 'stratalab.practice-last' ? boom() : set.call(this, k, v)
    }
  })
  await page.goto('/#course=dm&topic=kmeans-03&q=1')
  const q = page.getByTestId('course-question')
  await q.getByTestId('course-option').first().click()
  await page.getByTestId('course-check-btn').click()
  await expect(q.getByTestId('course-verdict')).toBeVisible()
  const before = await page.locator('.ps-chip[aria-current="step"]').getAttribute('data-task')
  await page.getByTestId('step-next').click()
  expect(await page.locator('.ps-chip[aria-current="step"]').getAttribute('data-task')).not.toBe(before)
  expectNoErrors()
})

test('the Practice menu Continue knows the last Data Mining topic; the big button continues there', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm&topic=kmeans-03&q=1')
  await page.getByTestId('course-option').first().click()
  await page.getByTestId('course-check-btn').click()
  await page.getByTestId('course-all-topics').click()
  // the first topic touched by an answer is where Continue goes
  await expect(page.getByTestId('continue-big')).toContainText(/Continue: .* · question \d/)
  await page.getByRole('button', { name: 'Close the course page' }).click()
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: 'All courses' }).click()
  await expect(page.getByTestId('courses-continue')).toContainText('Continue: Data Mining')
  expectNoErrors()
})

test('phone width: a question with a table does not run off the screen; chips are thumb-sized', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#course=dm&topic=kmeans-01&q=1')
  await expect(page.getByTestId('course-question')).toBeVisible()
  await expect(page.getByTestId('show-example')).toBeVisible()
  await shot(page, 'dm-step-375')
  await page.getByTestId('show-example').click()
  await expect(page.getByTestId('topic-card')).toBeVisible()
  await shot(page, 'dm-step-card-375')
  const over = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('[data-testid="course-page"]')!
    return Math.max(root.scrollWidth - root.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth)
  })
  expect(over).toBeLessThanOrEqual(0)
  const chip = await page.locator('.ps-chip').first().boundingBox()
  expect(chip!.height).toBeGreaterThanOrEqual(38)
  await page.goto('/#course=dm')
  await page.reload()
  await expect(page.getByTestId('course-parts')).toBeVisible()
  await shot(page, 'dm-all-topics-375')
  expectNoErrors()
})
