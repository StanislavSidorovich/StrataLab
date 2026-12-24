// The Data Mining course page in the layout of the DBMS exam page: the chapter list on the left, the card in the middle, tasks on the
// right (questions and calculations), the chapter, topic and several-chapter tests, the mock exam button, and a phone at 360 px.
// Fails on any console or page error. Run with E2E_PORT=5193.
import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const topics = (JSON.parse(readFileSync('src/data/examBanks/dm.bank.json', 'utf8')) as { topics: { id: string }[] }).topics.map((t) => t.id)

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
/** how far anything on the course page runs off its side, and what */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const boxes = ['[data-testid="course-page"]', '.dc-main', '.mk-wrap', '.ps-grid', '.ps-task', '.ps-card'].map((s) => document.querySelector<HTMLElement>(s)).filter((e): e is HTMLElement => !!e && e.offsetParent !== null)
    const over = Math.max(0, document.documentElement.scrollWidth - innerWidth, ...boxes.map((e) => e.scrollWidth - e.clientWidth))
    if (!over) return ''
    const main = document.querySelector<HTMLElement>('.dc-main') ?? document.body
    const edge = main.getBoundingClientRect().left + main.clientWidth
    const wide = [...document.querySelectorAll<HTMLElement>('.dc-main *')].filter((e) => e.getBoundingClientRect().right > edge + 1 && !e.closest('.mk-tablewrap, pre'))
    return `${over}px [${boxes.map((e) => `${e.className.slice(0, 20)} ${e.scrollWidth}/${e.clientWidth}`).join(', ')}]: ${wide.slice(0, 4).map((e) => `${e.tagName}.${e.className} "${(e.textContent ?? '').slice(0, 40)}"`).join(' | ')}`
  })

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('desktop: chapters on the left fold out, a topic has its card, tasks and calculations; the mock exam is one press away', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm')
  await expect(page.getByTestId('dm-rail-chapter')).toHaveCount(9)
  await expect(page.getByTestId('dm-rail-topic')).toHaveCount(0)
  await expect(page.getByTestId('course-source')).toContainText('course slides and lectures')
  await expect(page.getByTestId('list-mock')).toBeVisible()
  await expect(page.getByTestId('dm-mock')).toBeVisible()
  await shot(page, 'layout-all-1366')

  await page.locator('[data-testid="dm-rail-chapter"][data-chapter="prep"]').click()
  await expect(page.getByTestId('dm-rail-topic')).toHaveCount(13)
  await page.locator('[data-topic-id="prep-08"]').click()
  // a topic with Code tasks opens on the first one, and the address says so
  await expect(page).toHaveURL(/#course=dm&topic=prep-08&code=prep&t=\d+$/)
  await expect(page.locator('[data-topic-id="prep-08"]')).toHaveAttribute('aria-current', 'true')
  await page.locator('.ps-chip[data-task^="dm-prep-08"]').first().click()
  const card = (await page.getByTestId('topic-card').boundingBox())!
  const task = (await page.getByTestId('course-question').boundingBox())!
  expect(card.x).toBeGreaterThan(200)
  expect(task.x).toBeGreaterThan(card.x + card.width - 1)
  await shot(page, 'layout-topic-1366')

  // the calculation is a task in the right column, and its address keeps the topic
  await page.locator('.ps-chip[data-task="scaling"]').click()
  await expect(page.getByTestId('gen-task')).toHaveAttribute('data-gen', 'scaling')
  await expect(page).toHaveURL(/#course=dm&topic=prep-08&gen=scaling&seed=\d+$/)
  await expect(page.getByTestId('topic-card')).toBeVisible()
  await shot(page, 'layout-calc-1366')
  await page.reload()
  await expect(page.getByTestId('gen-task')).toBeVisible()
  await page.locator('.ps-chip[data-task^="dm-prep-08"]').first().click()
  await expect(page.getByTestId('course-question')).toBeVisible()
  await expect(page).toHaveURL(/topic=prep-08&q=\d+$/)
  // the answered mark reaches the list on the left
  await page.getByTestId('course-option').first().click()
  await page.getByTestId('course-check-btn').click()

  await page.getByTestId('dm-mock').click()
  await expect(page).toHaveURL(/#mock=dm$/)
  done()
})

test('chapter test: answers, a reload keeps them, another topic and back, score, What to review, again without a second record', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm')
  await page.locator('[data-testid="list-chapter-test"][data-chapter="rfm"]').click()
  await expect(page).toHaveURL(/#course=dm&test=rfm$/)
  await expect(page.getByTestId('dm-test')).toHaveAttribute('data-kind', 'chapter')
  await expect(page.locator('.ps-chip')).toHaveCount(10)
  await page.getByTestId('dm-test-option').first().click()
  await page.getByTestId('dm-test-next').click()
  await page.getByTestId('dm-test-option').first().click()
  await page.reload()
  await expect(page.locator('.ps-chip[data-solved]')).toHaveCount(2)
  // leaving for a topic and coming back keeps the run
  await page.locator('[data-topic-id="rfm-01"]').click()
  await expect(page.getByTestId('course-question')).toBeVisible()
  await page.goBack()
  await expect(page.locator('.ps-chip[data-solved]')).toHaveCount(2)
  await expect(page.getByTestId('dm-test-finish')).toContainText('8 unanswered')
  await shot(page, 'layout-test-1366')
  await page.getByTestId('dm-test-finish').click()
  await expect(page.getByTestId('dm-score')).toHaveText(/^[0-2] \/ 10$/)
  await expect(page.getByTestId('dm-review').locator('[data-review^="rfm-"]').first()).toBeVisible()
  await shot(page, 'layout-result-1366')
  const bests = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('stratalab.dm-tests') ?? '{}')))
  expect(await bests()).toEqual(['dm-chapter-rfm'])
  await page.getByTestId('dm-again').click()
  await expect(page.locator('.ps-chip[data-solved]')).toHaveCount(0)
  await page.getByTestId('dm-test-finish').click()
  expect(await bests()).toEqual(['dm-chapter-rfm'])
  await page.getByTestId('dm-another').click()
  await expect(page).toHaveURL(/test=rfm&seed=2$/)
  await expect(page.getByTestId('dm-result')).toHaveCount(0)
  // changing chapter mid-test opens that chapter's own test, unanswered
  await page.goto('/#course=dm&test=som')
  await expect(page.locator('.ps-chip[data-solved]')).toHaveCount(0)
  // the review link lands on the topic's card
  await page.goto('/#course=dm&test=rfm&seed=2')
  await page.getByTestId('dm-test-finish').click()
  await page.getByTestId('dm-review').locator('a').first().click()
  await expect(page.getByTestId('topic-card')).toBeVisible()
  done()
})

/** Next until the finish card of the topic (a topic now walks its questions, Code tasks and calculation). */
async function toTheEnd(page: Page) {
  for (let i = 0; i < 40 && (await page.getByTestId('topic-test').count()) === 0; i++) await page.getByTestId('step-next').click()
}

test('every topic has a topic test since v0.146.0 (4 questions at least); the finish card offers both tests; unknown test says so', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/#course=dm&topic=kmeans-03&q=5')
  await toTheEnd(page)
  await page.getByTestId('topic-test').click()
  await expect(page).toHaveURL(/test=kmeans-03$/)
  await expect(page.locator('.ps-chip')).toHaveCount(4)
  // intro-04 had too few questions for a test before v0.146.0 (the cases of a thin topic are in tests/dmTest.test.ts)
  await page.goto('/#course=dm&topic=intro-04&q=5')
  await toTheEnd(page)
  await expect(page.getByTestId('topic-test')).toHaveCount(1)
  await page.goto('/#course=dm&test=nope')
  await expect(page.getByTestId('dm-test-none')).toContainText('questions coming')
  done()
})

test('several chapters: tick, size, mock scoring, choose again', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/#course=dm')
  await page.getByTestId('list-mix').click()
  await expect(page.getByTestId('dm-pick-start')).toBeDisabled()
  await page.locator('[data-testid="dm-pick-chapter"][data-chapter="rfm"]').check()
  await page.locator('[data-testid="dm-pick-chapter"][data-chapter="som"]').check()
  await page.getByLabel('10', { exact: true }).check()
  await page.getByTestId('dm-pick-start').dblclick()
  await expect(page).toHaveURL(/test=mix&parts=rfm,som&n=10&seed=\d+$/)
  await expect(page.locator('.ps-chip')).toHaveCount(10)
  await page.getByTestId('dm-test-option').first().click()
  await page.getByTestId('dm-test-finish').click()
  await expect(page.getByTestId('dm-score')).toHaveText(/^(0\.67|-0\.17) \/ 6\.67$/)
  await page.getByRole('link', { name: 'Choose chapters again' }).click()
  await expect(page.getByTestId('dm-picker')).toBeVisible()
  await expect(page.locator('[data-testid="dm-pick-chapter"]:checked')).toHaveCount(2)
  done()
})

test('without localStorage and sessionStorage a test still runs to its score', async ({ page }) => {
  const done = watchErrors(page)
  await page.addInitScript(() => {
    for (const m of ['getItem', 'setItem'] as const) {
      const real = Storage.prototype[m] as (...a: string[]) => string | null
      Storage.prototype[m] = function (this: Storage, ...a: string[]) {
        if (a[0].startsWith('stratalab.dm')) throw new DOMException('blocked', 'SecurityError')
        return real.apply(this, a)
      } as never
    }
  })
  await page.goto('/#course=dm&test=superv')
  await page.getByTestId('dm-test-option').first().click()
  await page.getByTestId('dm-test-finish').click()
  await expect(page.getByTestId('dm-score')).toBeVisible()
  done()
})

test('phone 360 px: the select goes everywhere and no topic runs off the side', async ({ page }) => {
  test.setTimeout(600_000)
  const done = watchErrors(page)
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/#course=dm')
  await expect(page.getByTestId('dm-rail')).toBeHidden()
  await expect(page.getByTestId('dm-select')).toBeVisible()
  await expect(page.getByTestId('course-parts')).toBeVisible()
  expect(await overflow(page)).toBe('')
  const bad: string[] = []
  for (const id of topics) {
    await page.evaluate((h) => (location.hash = h), `#course=dm&topic=${id}`)
    await expect(page.locator(`[data-testid="topic-card"]`)).toHaveCount(1)
    await expect(page.getByTestId('dm-select')).toHaveValue(id)
    const a = await overflow(page)
    if (a) bad.push(`${id} ${a}`)
    await page.getByTestId('show-example').click()
    const b = await overflow(page)
    if (b) bad.push(`${id} card ${b}`)
  }
  expect(bad).toEqual([])
  await page.getByTestId('dm-select').selectOption('test:clust')
  await expect(page.getByTestId('dm-test')).toBeVisible()
  expect(await overflow(page)).toBe('')
  await page.getByTestId('dm-test-finish').click()
  expect(await overflow(page)).toBe('')
  await page.getByTestId('dm-select').selectOption('test:pick')
  expect(await overflow(page)).toBe('')
  done()
})

test('screenshots at 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#course=dm')
  await expect(page.getByTestId('course-parts')).toBeVisible()
  await shot(page, 'layout-all-375')
  await page.goto('/#course=dm&topic=prep-08')
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await shot(page, 'layout-topic-375')
  await page.goto('/#course=dm&test=clust')
  await expect(page.getByTestId('dm-test')).toBeVisible()
  await shot(page, 'layout-test-375')
})
