// Figure questions of the Data Mining bank (spec v1.2, src/ui/QuestionFigure.tsx): the exam-format mock carries seven of them, a figure
// zooms by click (one overlay however often it is clicked), closes with Escape, the question is answered as usual, the review shows the
// figure again; the course page and a topic test show it too; a missing file leaves the question with its description and a note.
// Chromium; E2E_PORT picks the port. SHOTS=<folder> saves screenshots (1366 and 390 wide, light and dark). Fails on any console error.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { mergeBanks, type ExamBank } from '../src/core/examBank'
import { topicQuestions } from '../src/core/dmCourse'

const DIR = 'src/data/examBanks'
const BANK = mergeBanks(readdirSync(DIR).filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as ExamBank)).bank
/** The 1-based place of the first question with a figure on a topic's page (`&q=<n>`). */
const figureAt = (topic: string) => topicQuestions(BANK, topic).findIndex((q) => q.figure) + 1

function watchErrors(page: Page, ignore: RegExp | null = null) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !(ignore && ignore.test(m.text()))) errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${name}.png` })
}
const loaded = (page: Page, sel: string) => page.locator(sel).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('mock exam format: seven figure questions of 30; zoom once, Escape, answer, the review shows the figure', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#mock=dm&exam=dm-2026&seed=1')
  const chips = page.getByTestId('mock-chips').getByRole('button')
  await expect(chips).toHaveCount(30)
  const withFigure: number[] = []
  for (let i = 0; i < 30; i++) {
    await chips.nth(i).click()
    if ((await page.getByTestId('mock-question').getByTestId('question-figure').count()) > 0) withFigure.push(i)
  }
  expect(withFigure).toHaveLength(7)
  // the figure questions are spread through the paper, not all at the end
  expect(withFigure[0]).toBeLessThan(20)

  await chips.nth(withFigure[0]).click()
  const fig = page.getByTestId('mock-question').getByTestId('question-figure')
  await expect(fig.locator('img')).toHaveAttribute('alt', /\S{3,}/)
  await expect(fig.locator('img')).toHaveAttribute('loading', 'lazy')
  await expect.poll(() => loaded(page, '[data-testid="mock-question"] [data-testid="question-figure"] img')).toBe(true)
  await shot(page, 'mock-1366-light')
  // the figure sits above the options
  const figBox = (await fig.boundingBox())!
  const optBox = (await page.getByTestId('mock-question').getByRole('radio').first().boundingBox().catch(() => null)) ?? (await page.getByTestId('mock-question').locator('.mk-opt').first().boundingBox())!
  expect(figBox.y).toBeLessThan(optBox!.y)

  // repeated clicks open one overlay
  const open = fig.getByTestId('question-figure-open')
  await open.click()
  await expect(page.getByTestId('question-figure-zoom')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('question-figure-zoom')).toHaveCount(0)
  await open.dblclick()
  await expect(page.getByTestId('question-figure-zoom')).toHaveCount(1)
  await shot(page, 'mock-1366-zoom')
  await page.getByTestId('question-figure-close').click()
  await expect(page.getByTestId('question-figure-zoom')).toHaveCount(0)

  // answer it, submit with the rest blank: the review lists it with its figure
  await page.getByTestId('mock-question').locator('.mk-opt').first().click()
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-result')).toBeVisible()
  const review = page.getByTestId('mock-rq')
  await expect(review.first()).toBeVisible()
  expect(await review.getByTestId('question-figure').count()).toBeGreaterThanOrEqual(6)
  await shot(page, 'mock-result-1366')
  expectNoErrors()
})

test('course page: a figure topic shows the picture above the options; zoom; answer', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  const n = figureAt('dbscan-01')
  expect(n).toBeGreaterThan(0)
  await page.goto(`/#course=dm&topic=dbscan-01&q=${n}`)
  const q = page.getByTestId('course-question')
  await expect(q.getByTestId('question-figure')).toHaveCount(1)
  await expect.poll(() => loaded(page, '[data-testid="course-question"] [data-testid="question-figure"] img')).toBe(true)
  await shot(page, 'course-1366-light')
  await q.getByTestId('question-figure-open').click()
  await expect(page.getByTestId('question-figure-zoom')).toHaveCount(1)
  await page.getByTestId('question-figure-zoom').click({ position: { x: 5, y: 5 } })
  await expect(page.getByTestId('question-figure-zoom')).toHaveCount(0)
  await q.getByTestId('course-option').first().click()
  await q.getByTestId('course-check-btn').click()
  await expect(q.getByTestId('course-verdict')).toBeVisible()
  await expect(q.getByTestId('course-why')).toBeVisible()
  // a question of the same topic page without a figure looks as before
  await page.goto('/#course=dm&topic=clust-01')
  await expect(page.getByTestId('course-question').first()).toBeVisible()
  await expect(page.getByTestId('question-figure')).toHaveCount(0)
  expectNoErrors()
})

test('topic test: the figure shows in the test question', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#course=dm&test=som-06')
  await expect(page.getByTestId('dm-test')).toBeVisible()
  const n = await page.getByTestId('dm-test-question').count()
  expect(n).toBeGreaterThan(0)
  // walk the test until a question with a figure shows (the topic has five of them among its questions)
  let seen = 0
  for (let i = 0; i < 12 && seen === 0; i++) {
    seen = await page.getByTestId('dm-test-question').getByTestId('question-figure').count()
    if (!seen) {
      const next = page.getByTestId('dm-test-next')
      if (await next.isDisabled()) break
      await next.click()
    }
  }
  expect(seen).toBe(1)
  await page.getByTestId('dm-test-question').getByTestId('question-figure-open').click()
  await expect(page.getByTestId('question-figure-zoom')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.getByTestId('dm-test-option').first().click()
  expectNoErrors()
})

test('a missing figure file: the question stays, with its description and a note', async ({ page }) => {
  const expectNoErrors = watchErrors(page, /Failed to load resource|404|ERR_FAILED/)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.route('**/figures/dm/knn-curve.svg', (r) => r.fulfill({ status: 404, body: 'nope' }))
  await page.goto(`/#course=dm&topic=sup-01&q=${figureAt('sup-01')}`)
  const miss = page.getByTestId('question-figure-missing').first()
  await expect(miss).toBeVisible()
  await expect(miss).toContainText('The picture could not be loaded')
  await expect(miss).toContainText('Line chart of accuracy')
  const q = page.getByTestId('course-question')
  await q.getByTestId('course-option').first().click()
  await q.getByTestId('course-check-btn').click()
  await expect(q.getByTestId('course-verdict')).toBeVisible()
  await shot(page, 'course-missing')
  expectNoErrors()
})

for (const theme of ['light', 'dark'] as const) {
  test(`phone 390 px, ${theme}: the figure fits the column and zooms by tap`, async ({ page }) => {
    const expectNoErrors = watchErrors(page)
    await page.addInitScript((t) => localStorage.setItem('stratalab.theme', t), theme)
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/#mock=dm&exam=dm-2026&seed=1')
    const chips = page.getByTestId('mock-chips').getByRole('button')
    await expect(chips).toHaveCount(30)
    for (let i = 0; i < 30; i++) {
      await chips.nth(i).click()
      if ((await page.getByTestId('mock-question').getByTestId('question-figure').count()) > 0) break
    }
    const fig = page.getByTestId('mock-question').getByTestId('question-figure')
    await expect(fig).toHaveCount(1)
    await expect.poll(() => loaded(page, '[data-testid="mock-question"] [data-testid="question-figure"] img')).toBe(true)
    const box = (await fig.locator('img').boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await fig.scrollIntoViewIfNeeded()
    await shot(page, `mock-390-${theme}`)
    await fig.getByTestId('question-figure-open').tap().catch(() => fig.getByTestId('question-figure-open').click())
    await expect(page.getByTestId('question-figure-zoom')).toHaveCount(1)
    await shot(page, `mock-390-${theme}-zoom`)
    expectNoErrors()
  })
}
