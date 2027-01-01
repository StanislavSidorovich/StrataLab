// The Business Intelligence "Exam format" mock (`#mock=bi`): the start screen on a laptop and a phone, the whole paper, a
// section alone, marking the open answers, the optional timer, the links. Set SHOTS=<folder> to save screenshots.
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
async function shot(page: Page, name: string, fullPage = false) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}
const chips = (page: Page) => page.getByTestId('mock-chips').getByRole('button')
const noSideways = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.mk-root')].map((m) => m.scrollWidth - m.clientWidth)))
async function submit(page: Page) {
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').dblclick()
  await expect(page.getByTestId('mock-result')).toBeVisible()
}

test.use({ viewport: { width: 1536, height: 730 } })
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

for (const [w, h] of [[1536, 730], [1920, 950], [390, 844]] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`the start screen at ${w}x${h}, ${theme}`, async ({ page }) => {
      const clean = watchErrors(page)
      await page.setViewportSize({ width: w, height: h })
      await page.emulateMedia({ colorScheme: theme })
      await page.goto('/#mock=bi')
      await expect(page.getByTestId('preset-format')).toContainText('14 questions, 20 points')
      await expect(page.getByTestId('bi-format-note')).toContainText('approximate')
      await expect(page.getByTestId('exam-timer')).not.toBeChecked()
      expect(await noSideways(page)).toBeLessThanOrEqual(0)
      if (w === 1536) for (const b of await page.getByTestId('mock-start').locator('.mk-preset-go, .mk-alone button').all()) await expect(b).toBeInViewport({ ratio: 1 })
      await shot(page, `start-${w}x${h}-${theme}`, w === 390)
      await page.getByTestId('preset-format-start').click()
      await expect(chips(page)).toHaveCount(14)
      await expect(page.getByTestId('mock-timer')).toHaveCount(0)
      await chips(page).nth(11).click()
      await expect(page.getByTestId('mock-essay')).toBeVisible()
      await page.getByTestId('mock-essay').fill('First the rows are copied, then they are checked.\nThe reason is that a wrong row is cheaper to stop early.')
      expect(await noSideways(page)).toBeLessThanOrEqual(0)
      await shot(page, `open-question-${w}x${h}-${theme}`)
      await submit(page)
      expect(await noSideways(page)).toBeLessThanOrEqual(0)
      await shot(page, `result-top-${w}x${h}-${theme}`)
      await page.getByTestId('mock-model').nth(1).scrollIntoViewIfNeeded()
      await shot(page, `result-open-${w}x${h}-${theme}`)
      clean()
    })
  }
}

test('the total is not final until every written answer is marked; a reload keeps it all', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#mock=bi&exam=bi-exam-format&seed=11')
  await expect(chips(page)).toHaveCount(14)
  await chips(page).nth(10).click()
  await page.getByTestId('mock-essay').fill('x'.repeat(13_000))
  await expect(page.getByTestId('mock-essay')).toHaveValue('x'.repeat(12_000))
  await chips(page).nth(11).click()
  await page.getByTestId('mock-essay').fill('A short answer.')
  await page.reload()
  await expect(page.getByTestId('mock-essay')).toHaveValue('A short answer.')
  await submit(page)
  await expect(page.getByTestId('mock-unmarked')).toContainText('questions 11, 12')
  await expect(page.getByTestId('mock-total')).toContainText('not final')
  await page.getByTestId('mock-rubric').first().getByRole('checkbox').first().check()
  await expect(page.getByTestId('mock-unmarked')).toContainText('question 12')
  await page.getByTestId('mock-mark-none').click()
  await expect(page.getByTestId('mock-unmarked')).toHaveCount(0)
  await expect(page.getByTestId('mock-total')).toContainText('/ 20')
  await expect(page.getByTestId('mock-total')).toContainText('self-assessed')
  await page.reload()
  await expect(page.getByTestId('mock-unmarked')).toHaveCount(0)
  await shot(page, 'result-marked-1536x730-light')
  clean()
})

test('each section alone is out of its own points; 2 practical questions and the timer go into the link', async ({ page }) => {
  const clean = watchErrors(page)
  for (const [id, n, max] of [['bi-exam-pick', 10, '/ 9'], ['bi-exam-lecture', 1, '/ 5'], ['bi-exam-practice', 3, '/ 6']] as const) {
    await page.goto('/#mock=bi')
    await page.getByTestId(`section-${id}`).click()
    await expect(page).toHaveURL(new RegExp(`exam=${id}&seed=\\d+$`))
    await expect(chips(page)).toHaveCount(n)
    await expect(page.getByTestId('mock-timer')).toHaveCount(0)
    await submit(page)
    await expect(page.getByTestId('mock-total')).toContainText(max)
    await page.evaluate(() => sessionStorage.clear())
  }
  await page.goto('/#mock=bi')
  await page.getByTestId('open-2').click()
  await page.getByTestId('exam-timer').check()
  await expect(page.getByTestId('preset-format')).toContainText('13 questions')
  await page.getByTestId('preset-format-start').dblclick()
  await expect(page).toHaveURL(/exam=bi-exam-format&seed=\d+&timer=on&open=2$/)
  await expect(chips(page)).toHaveCount(13)
  await expect(page.getByTestId('mock-timer')).toContainText(/(49:\d\d|50:00)/)
  const url = page.url()
  await page.evaluate(() => sessionStorage.clear())
  await page.goto('/')
  await page.goto(url)
  await expect(chips(page)).toHaveCount(13)
  await expect(page.getByTestId('mock-timer')).toBeVisible()
  clean()
})

test('without localStorage the paper still starts and finishes', async ({ page }) => {
  const clean = watchErrors(page)
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('blocked') } }))
  await page.goto('/#mock=bi&exam=bi-exam-lecture&seed=3')
  await expect(chips(page)).toHaveCount(1)
  await submit(page)
  await expect(page.getByTestId('mock-model')).toHaveCount(1)
  clean()
})

test('the old papers keep their links and have no clock unless they had one', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#mock=bi&preset=quick&seed=1234')
  await expect(chips(page)).toHaveCount(10)
  await page.goto('/#mock=bi&preset=exam&seed=1234')
  await expect(chips(page)).toHaveCount(30)
  await expect(page.getByTestId('mock-timer')).toBeVisible()
  clean()
})

// the long ones, with tables and SQL: their data stands where the stem has it, before and after Submit, no sideways scroll
for (const [w, h] of [[1536, 730], [390, 844]] as const) {
  for (const id of ['bi-open-005', 'bi-open-015', 'bi-open-024', 'bi-open-026']) {
    test(`${id} at ${w}x${h}`, async ({ page }) => {
      const clean = watchErrors(page)
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/#mock=bi')
      await expect(page.getByTestId('mock-start')).toBeVisible()
      await page.evaluate((q) => sessionStorage.setItem('quaera.mock.attempt.bi', JSON.stringify({ bank: 'public', course: 'bi', examId: 'bi-exam-lecture', seed: 1, startedAt: Date.now(), minutes: 0, answers: {}, essays: {}, flags: [], index: 0, ticks: {}, picks: [{ id: q, points: 5 }] })), id)
      await page.goto('/#mock=bi&exam=bi-exam-lecture&seed=1&retry=1')
      await expect(chips(page)).toHaveCount(1)
      await expect(page.getByTestId('mock-stem')).not.toContainText('```')
      await expect(page.getByTestId('mock-stem')).not.toContainText('|---')
      expect(await noSideways(page)).toBeLessThanOrEqual(0)
      await shot(page, `${id}-before-${w}`, true)
      await page.getByTestId('mock-question').scrollIntoViewIfNeeded()
      await page.setViewportSize({ width: w, height: 2200 })
      await shot(page, `${id}-question-${w}`)
      await page.getByTestId('mock-essay').fill('(a) My answer.')
      await submit(page)
      expect(await noSideways(page)).toBeLessThanOrEqual(0)
      await page.getByTestId('mock-rq').screenshot(process.env.SHOTS ? { path: `${process.env.SHOTS}/${id}-after-${w}.png` } : {})
      clean()
    })
  }
}
