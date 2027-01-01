// The DBMS "Exam format" mock (`#mock=dbms`): the start cards, a running paper with its 90-minute clock, the result with the
// model answer, the rubric, the self-assessed total out of 20, "Copy for an AI check" and its fallback, "Open questions only",
// a phone. Set SHOTS=<folder> to save the screenshots. Fails on any console error.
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

test.use({ viewport: { width: 1440, height: 900 } })
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

const chips = (page: Page) => page.getByTestId('mock-chips').getByRole('button')
const ANSWER = 'SELECT b.title FROM books b WHERE NOT EXISTS (SELECT 1 FROM loans l WHERE l.book_id = b.book_id);'

async function startFormat(page: Page, seed = 2027) {
  await page.goto(`/#mock=dbms&exam=dbms-exam-format&seed=${seed}`)
  await expect(chips(page)).toHaveCount(13)
}
async function writeOpen(page: Page, text: string) {
  await chips(page).nth(10).click()
  await expect(page.getByTestId('mock-essay')).toBeVisible()
  await page.getByTestId('mock-essay').fill(text)
}
async function submit(page: Page) {
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-result')).toBeVisible()
}

for (const [label, size] of [['1440', { width: 1440, height: 900 }], ['375', { width: 375, height: 800 }]] as const) {
  test.describe(`at ${label}px`, () => {
    test.use({ viewport: size })

    test('the start card replaces "Exam-like 30" and adds "Open questions only"', async ({ page }) => {
      const expectNoErrors = watchErrors(page)
      await page.goto('/#mock=dbms')
      await expect(page.getByTestId('mock-start')).toBeVisible()
      await expect(page.getByTestId('preset-exam')).toContainText('Exam format')
      await expect(page.getByTestId('preset-exam')).toContainText('13 questions')
      await expect(page.getByTestId('preset-exam')).toContainText('90 minutes')
      await expect(page.getByTestId('mock-start')).not.toContainText('Exam-like')
      await expect(page.getByTestId('preset-open')).toContainText('3 questions')
      await shot(page, `exam-format-card-${label}`)
      expectNoErrors()
    })

    test('the card asks 1, 2 or 3 open questions: 3 by default, the choice goes into the link, an old link means 3', async ({ page }) => {
      const expectNoErrors = watchErrors(page)
      await page.goto('/#mock=dbms')
      const card = page.getByTestId('preset-exam')
      await expect(card.getByTestId('open-3')).toHaveAttribute('aria-pressed', 'true')
      await expect(card).toContainText('13 questions')
      await card.getByTestId('open-1').click()
      await expect(card.getByTestId('open-1')).toHaveAttribute('aria-pressed', 'true')
      await expect(card).toContainText('11 questions')
      await expect(card.getByTestId('open-what')).toContainText('One of:')
      await expect(page.getByTestId('open-short')).toHaveCount(0)
      // no sideways scroll on the card, and the choice buttons are big enough to tap
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      const box = await card.getByTestId('open-2').boundingBox()
      expect(box!.height).toBeGreaterThanOrEqual(40)
      await shot(page, `exam-format-card-open1-${label}`)
      if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/exam-format-card-only-${label}.png` })
      await card.getByTestId('preset-exam-start').click()
      await expect(chips(page)).toHaveCount(11)
      await expect(page).toHaveURL(/exam=dbms-exam-format&seed=\d+&open=1/)
      const url = page.url()
      await expect(page.getByTestId('mock-timer')).toContainText(/89:\d\d|90:00/)
      // the link opens the same paper with the same count
      const titles = await chips(page).allTextContents()
      await page.goto('/#mock=dbms')
      await page.goto(url)
      await expect(chips(page)).toHaveCount(11)
      expect(await chips(page).allTextContents()).toEqual(titles)
      // 2, and a link without the parameter (starting over drops the paper in progress: accept the question)
      page.on('dialog', (d) => void d.accept())
      await page.goto('/#mock=dbms')
      await page.getByTestId('open-2').click()
      await expect(page.getByTestId('preset-exam')).toContainText('12 questions')
      await page.getByTestId('preset-exam-start').click()
      await expect(chips(page)).toHaveCount(12)
      await page.goto('/#mock=dbms&exam=dbms-exam-format&seed=2027')
      await expect(chips(page)).toHaveCount(13)
      // an old link that asked for 4 opens with 3
      await page.goto('/#mock=dbms&exam=dbms-exam-format&seed=2028&open=4')
      await expect(chips(page)).toHaveCount(13)
      expectNoErrors()
    })

    test('a running paper, then the result with the model answer and the self-assessed total', async ({ page }) => {
      const expectNoErrors = watchErrors(page)
      await startFormat(page)
      await expect(page.getByTestId('mock-timer')).toContainText(/89:\d\d|90:00/)
      await shot(page, `exam-format-running-mcq-${label}`)
      // one pick-one answer, then an open answer
      await page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio').first().click()
      await writeOpen(page, ANSWER)
      await expect(page.getByTestId('mock-question')).toContainText('Open question')
      // code font in the answer box, wrapping kept
      await expect(page.getByTestId('mock-essay')).toHaveCSS('font-family', /mono|Consolas/i)
      await shot(page, `exam-format-running-open-${label}`)
      // a reload keeps the answer and the clock
      await page.reload()
      await expect(chips(page)).toHaveCount(13)
      await chips(page).nth(10).click()
      await expect(page.getByTestId('mock-essay')).toHaveValue(ANSWER)
      await expect(page.getByTestId('mock-timer')).toContainText(/89:\d\d|90:00/)

      await submit(page)
      await expect(page.getByTestId('mock-format-total')).toContainText('self-assessed')
      await expect(page.getByTestId('mock-total')).toContainText('/ 20')
      await expect(page.getByTestId('mock-total')).toContainText('self-assessed')
      const models = page.getByTestId('mock-model')
      await expect(models).toHaveCount(3)
      await expect(page.getByTestId('mock-rubric').first().getByRole('checkbox').first()).toBeVisible()
      // tick the first criterion of the first open question: the open points move, the total stays out of 20
      const open0 = await page.getByTestId('mock-open-total').innerText()
      expect(open0).toMatch(/^0 \/ 10$/)
      await page.getByTestId('mock-rubric').first().getByRole('checkbox').first().check()
      await expect(page.getByTestId('mock-open-total')).not.toHaveText(open0)
      await expect(page.getByTestId('mock-selfscore').first()).toContainText('(self-assessed)')
      await expect(page.getByTestId('mock-format-sum')).toContainText('/ 20')
      await page.getByTestId('mock-total').scrollIntoViewIfNeeded()
      await shot(page, `exam-format-result-top-${label}`)
      await page.getByTestId('mock-model').first().scrollIntoViewIfNeeded()
      await shot(page, `exam-format-result-open-${label}`)
      expectNoErrors()
    })
  })
}

test('an empty open answer is allowed, scores nothing and still shows the model answer', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await startFormat(page, 5)
  await submit(page)
  await expect(page.getByTestId('mock-model')).toHaveCount(3)
  await expect(page.getByTestId('mock-myanswer').first()).toHaveText('You wrote nothing.')
  await expect(page.getByTestId('mock-open-total')).toHaveText('0 / 10')
  expectNoErrors()
})

test('Copy for an AI check puts the question, the answer and the rubric on the clipboard', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright can grant clipboard permissions in Chromium only')
  const expectNoErrors = watchErrors(page)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await startFormat(page)
  await writeOpen(page, ANSWER)
  await submit(page)
  const first = page.getByTestId('mock-copy-ai').first()
  // the first open question is the first of the three; its answer is the one written on the paper's 11th question
  await first.click()
  await expect(page.getByTestId('mock-copied').first()).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('QUESTION')
  expect(text).toContain('MY ANSWER')
  expect(text).toContain('RUBRIC')
  expect(text).toContain('1. ')
  expect(text).toContain(ANSWER)
  expectNoErrors()
})

test('without a clipboard the text is shown in a box to copy by hand', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true }))
  await startFormat(page)
  await writeOpen(page, 'my words')
  await submit(page)
  await page.getByTestId('mock-copy-ai').first().click()
  const box = page.getByTestId('mock-copy-box')
  await expect(box).toBeVisible()
  await expect(box).toHaveValue(/MY ANSWER\n(my words|\(I wrote nothing\))/)
  expectNoErrors()
})

test('ten minutes left warns, and time up submits what is there (the wall clock, not the ticks)', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await startFormat(page, 8)
  await writeOpen(page, ANSWER)
  const age = async (minutes: number) => {
    await page.evaluate((m) => {
      const k = 'quaera.mock.attempt.dbms'
      const a = JSON.parse(sessionStorage.getItem(k)!)
      a.startedAt = Date.now() - m * 60_000
      sessionStorage.setItem(k, JSON.stringify(a))
    }, minutes)
    await page.reload()
  }
  await age(85)
  await expect(page.getByTestId('mock-timewarn')).toBeVisible()
  await expect(page.getByTestId('mock-timer')).toContainText(/4:\d\d/)
  await age(91)
  await expect(page.getByTestId('mock-result')).toBeVisible()
  await expect(page.getByTestId('mock-myanswer').first()).toBeVisible()
  await expect(page.getByTestId('mock-myanswer').first()).toHaveCSS('font-family', /mono|Consolas/i)
  await expect(page.getByTestId('mock-myanswer').first()).toHaveCSS('white-space', 'pre-wrap')
  expectNoErrors()
})

test('Open questions only: three open questions, no timer', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#mock=dbms')
  await page.getByTestId('preset-open').click()
  await expect(page).toHaveURL(/#mock=dbms&exam=dbms-open-only&seed=\d+$/)
  await expect(chips(page)).toHaveCount(3)
  await expect(page.getByTestId('mock-timer')).toHaveCount(0)
  await expect(page.getByTestId('mock-question')).toContainText('Open question')
  await submit(page)
  await expect(page.getByTestId('mock-model')).toHaveCount(3)
  expectNoErrors()
})

test('the same seed is the same paper for a class', async ({ page }) => {
  await startFormat(page, 4242)
  const stems = await page.evaluate(() => document.querySelector('[data-testid="mock-stem"]')!.textContent)
  await page.evaluate(() => sessionStorage.clear())
  await startFormat(page, 4242)
  expect(await page.evaluate(() => document.querySelector('[data-testid="mock-stem"]')!.textContent)).toBe(stems)
})

// one new question of each kind: its own tables and parts on their own lines, the library's list hidden, no sideways scroll
for (const [label, size] of [['1536', { width: 1536, height: 864 }], ['390', { width: 390, height: 844 }]] as const) {
  test.describe(`open questions at ${label}px`, () => {
    test.use({ viewport: size })
    for (const [kind, seedOf, tables] of [['model', 'dbms-open-028', 0], ['conversion', 'dbms-open-026', 5], ['query', 'dbms-open-023', 3]] as const) {
      test(`${kind}: ${seedOf} before and after Submit`, async ({ page }) => {
        const expectNoErrors = watchErrors(page)
        // a paper with this question first: the attempt kept by the page, with its picks
        await page.goto('/#mock=dbms')
        await expect(page.getByTestId('mock-start')).toBeVisible()
        if (kind === 'model') await shot(page, `open-start-${label}`, true)
        await page.evaluate((id) => sessionStorage.setItem('quaera.mock.attempt.dbms', JSON.stringify({ bank: 'public', course: 'dbms', examId: 'dbms-open-only', seed: 1, startedAt: Date.now(), minutes: 0, answers: {}, essays: {}, flags: [], index: 0, ticks: {}, picks: [{ id, points: 10 }] })), seedOf)
        await page.goto('/#mock=dbms&exam=dbms-open-only&seed=1&retry=1')
        await expect(chips(page)).toHaveCount(1)
        await expect(page.getByTestId('mock-tables').locator('li')).toHaveCount(tables)
        await expect(page.getByTestId('mock-parts').locator('li')).toHaveCount(2)
        await expect(page.getByText('Tables of the exam library')).toHaveCount(0)
        const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
        expect(await noScroll()).toBe(true)
        await page.getByTestId('mock-essay').fill(ANSWER)
        await shot(page, `open-${kind}-before-${label}`, true)
        await submit(page)
        await expect(page.getByTestId('mock-model')).toHaveCount(1)
        expect(await noScroll()).toBe(true)
        await page.getByTestId('mock-rq').scrollIntoViewIfNeeded()
        await shot(page, `open-${kind}-after-${label}`, true)
        expectNoErrors()
      })
    }
  })
}

test('on a 1536x730 laptop all four Start buttons are in the window, with and without an unfinished paper', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1536, height: 730 })
  const starts = page.getByTestId('mock-start').locator('.mk-preset-go')
  const allInWindow = async () => {
    await expect(starts).toHaveCount(4)
    for (const start of await starts.all()) await expect(start).toBeInViewport({ ratio: 1 })
  }
  await page.goto('/#mock=dbms')
  await allInWindow()
  await page.getByTestId('preset-exam-start').click()
  await expect(chips(page)).toHaveCount(13)
  await page.goto('/#mock=dbms')
  await expect(page.getByTestId('mock-resume')).toBeVisible()
  await allInWindow()
  expectNoErrors()
})
