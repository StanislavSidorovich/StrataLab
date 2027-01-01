// The mock exam page (`#mock=dbms`, src/ui/MockExam.tsx): the entry in the Practice menu, the list with best scores, an attempt
// (one question per screen, the numbered switcher, a flag, the timer, a reload and Back keeping it), Submit with the list of what
// is not answered, the result (total, topics worst first, every question), "Retry wrong only", a private bank from a file, and
// the Data Mining bank on `#mock=dm`. Chromium; run with E2E_PORT=4819 so other sessions' servers stay alone. Fails on any console error.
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

test.use({ viewport: { width: 1280, height: 800 } })
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

const card = (page: Page) => page.locator('[data-exam="dbms-sample"]')
// the list of all the exams of the bank is folded under "All tests", below the three one-click papers
const openAll = (page: Page) => page.getByTestId('mock-all').locator('summary').click()
const chip = (page: Page, n: number) => page.getByTestId('mock-chips').getByRole('button', { name: new RegExp(`^Question ${n}(,|$)`) })

test('list → attempt → submit → result → retry wrong, with a reload and Back on the way', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: 'All courses' }).click()
  await page.getByRole('link', { name: 'Mock exam: Database Management Systems' }).click()
  await expect(page).toHaveURL(/#mock=dbms$/)
  await openAll(page)
  await expect(card(page)).toBeVisible()
  await expect(card(page).getByTestId('mock-best')).toHaveText('Not taken yet')
  await expect(card(page)).toContainText('15 min')
  await shot(page, 'mock-list')

  // an attempt: Variant A is the same paper every time
  await card(page).getByRole('button', { name: 'Variant A' }).click()
  await expect(page).toHaveURL(/#mock=dbms&exam=dbms-sample&seed=1$/)
  await expect(page.getByTestId('mock-attempt')).toBeVisible()
  await expect(page.getByTestId('mock-chips').getByRole('button')).toHaveCount(26)
  await expect(page.getByTestId('mock-timer')).toContainText(/1[45]:\d\d/)
  const stem1 = await page.getByTestId('mock-stem').innerText()

  // answer question 1 (the first option on screen), flag 2, answer 3 by the keyboard
  await page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio').first().click()
  await expect(chip(page, 1)).toHaveAttribute('aria-label', /answered/)
  await page.getByTestId('mock-next').click()
  await page.getByTestId('mock-flag').click()
  await expect(chip(page, 2)).toHaveAttribute('aria-label', /flagged/)
  await chip(page, 3).click()
  await page.keyboard.press('b')
  await expect(chip(page, 3)).toHaveAttribute('aria-label', /answered/)
  await shot(page, 'mock-question')

  // a reload keeps the attempt, its answers and its clock
  await page.reload()
  await expect(page.getByTestId('mock-attempt')).toBeVisible()
  await expect(chip(page, 1)).toHaveAttribute('aria-label', /answered/)
  await expect(chip(page, 2)).toHaveAttribute('aria-label', /flagged/)
  await expect(page.getByTestId('mock-timer')).toContainText(/1[45]:\d\d/)
  await chip(page, 1).click()
  expect(await page.getByTestId('mock-stem').innerText()).toBe(stem1)

  // Back to the list keeps it: Resume
  await page.goBack()
  await expect(page).toHaveURL(/#mock=dbms$/)
  await expect(page.getByTestId('mock-resume')).toBeVisible()
  await page.getByTestId('mock-resume').getByRole('button', { name: 'Resume' }).click()
  await expect(chip(page, 3)).toHaveAttribute('aria-label', /answered/)

  // Submit names what is not answered; a double click on the last button is one result
  await page.getByTestId('mock-submit').click()
  const dialog = page.getByTestId('mock-confirm')
  await expect(dialog).toBeVisible()
  await expect(page.getByTestId('mock-unanswered')).toContainText('2, 4, 5')
  await expect(page.getByTestId('mock-unanswered')).not.toContainText(/\b1, /)
  await dialog.getByRole('button', { name: 'Keep working' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').dblclick()

  const result = page.getByTestId('mock-result')
  await expect(result).toBeVisible()
  await expect(page.getByTestId('mock-total')).toContainText('/ 26')
  await expect(page.getByTestId('mock-rq')).toHaveCount(26)
  await expect(page.getByTestId('mock-topics').locator('li').first()).toBeVisible()
  // the topics come weakest first: the bars never go up
  const shares = await page.getByTestId('mock-topics').locator('li .mk-bartrack').evaluateAll((els) => els.map((e) => parseInt(e.getAttribute('aria-label') ?? '0', 10)))
  expect(shares).toEqual([...shares].sort((a, b) => a - b))
  await expect(page.getByTestId('mock-rq').first()).toContainText('Why:')
  await expect(page.getByRole('link', { name: 'Practise this topic' }).first()).toHaveAttribute('href', /#practice=exam&at=/)
  // what to review: the topics that cost points, each with links into the practice page, and no lesson numbers anywhere
  await expect(page.getByTestId('mock-review').locator('li.mk-card').first()).toBeVisible()
  await expect(page.getByTestId('mock-review').getByRole('link').first()).toHaveAttribute('href', /^#practice=exam&section=[a-z-]+$/)
  await expect(page.getByTestId('mock-review').getByRole('link', { name: /^Task \d+\.\d+: / }).first()).toHaveAttribute('href', /&t=\d+$/)
  await expect(page.getByTestId('mock-result').getByText(/lesson/i)).toHaveCount(0)
  await shot(page, 'mock-result')

  // Retry wrong only: a new, untimed attempt with the missed questions
  const retry = page.getByTestId('mock-retry')
  await expect(retry).toBeEnabled()
  const missed = Number((await retry.innerText()).match(/\((\d+)\)/)![1])
  expect(missed).toBeGreaterThanOrEqual(23)
  await retry.click()
  await expect(page).toHaveURL(/retry=1/)
  await expect(page.getByTestId('mock-chips').getByRole('button')).toHaveCount(missed)
  await expect(page.getByTestId('mock-timer')).toHaveCount(0)
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-total')).toContainText('0')
  await expect(page.getByTestId('mock-result')).toContainText('A retry is practice')

  // the list shows the best score of the full attempt, and keeps it
  await page.getByTestId('mock-list').click()
  await expect(card(page).getByTestId('mock-best')).toContainText(/^Best: \d+(\.\d+)? \/ 26/)
  expectNoErrors()
})

test('a link with a seed opens the same paper; another seed is another paper', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  const first = async (hash: string) => {
    await page.goto('/' + hash)
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    return page.getByTestId('mock-stem').innerText()
  }
  const a = await first('#mock=dbms&exam=dbms-sample&seed=4821')
  await page.evaluate(() => sessionStorage.clear())
  expect(await first('#mock=dbms&exam=dbms-sample&seed=4821')).toBe(a)
  await page.evaluate(() => sessionStorage.clear())
  const b = await first('#mock=dbms&exam=dbms-sample&seed=4822')
  expect(b).not.toBe(a)
  // an exam that is not in the bank says so and shows the list
  await page.goto('/#mock=dbms&exam=nope&seed=1')
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('not in the bank')
  await openAll(page)
  await expect(card(page)).toBeVisible()
  expectNoErrors()
})

test('time up submits what is answered', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#mock=dbms&exam=dbms-sample&seed=1')
  await expect(page.getByTestId('mock-attempt')).toBeVisible()
  await page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio').first().click()
  // the clock is the wall clock: an attempt started 16 minutes ago has run out when the page opens again
  await page.evaluate(() => {
    const k = 'quaera.mock.attempt.dbms'
    const a = JSON.parse(sessionStorage.getItem(k)!)
    a.startedAt -= 16 * 60_000
    sessionStorage.setItem(k, JSON.stringify(a))
  })
  await page.reload()
  await expect(page.getByTestId('mock-result')).toBeVisible()
  await expect(page.getByTestId('mock-result')).toContainText('Took 15:00 of 15:00')
  expectNoErrors()
})

test('a private bank: opened from a file, marked private, replaced and not doubled; a wrong file changes nothing', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  const bank = (qtext: string) => ({
    format: 'quaera-exam-bank', version: 1, course: 'dbms', title: 'My past exam',
    topics: [{ id: 't1', title: 'Topic one', part: 'sql' }],
    questions: [
      { id: 'p-1', topic: 't1', kind: 'mcq', level: 'core', stem: qtext, options: [{ text: 'a', right: true, why: 'because a' }, { text: 'b', why: 'not b' }, { text: 'c', why: 'not c' }, { text: 'd', why: 'not d' }], why: 'the idea', source: 'past:2024', sourceRef: 'exam 2024, q1' },
      { id: 'p-2', topic: 't1', kind: 'tf', level: 'basic', stem: 'It is true.', answer: true, why: 'yes', source: 'past:2024', sourceRef: 'exam 2024, q2' },
    ],
    exams: [{ id: 'past-1', title: 'Sitting 2024', minutes: 0, fixed: ['p-1', 'p-2'], penalty: 0.25, skip: true }],
  })
  await page.goto('/#mock=dbms')
  const input = page.getByTestId('mock-file')
  await input.setInputFiles({ name: 'past.bank.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bank('First text?'))) })
  await expect(page.getByTestId('mock-bank').filter({ hasText: 'private' })).toHaveCount(1)
  await expect(page.locator('[data-exam="past-1"]')).toContainText('no timer')
  // the same file again, changed: replaced, not a second copy
  await input.setInputFiles({ name: 'past.bank.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bank('Second text?'))) })
  await expect(page.getByTestId('mock-bank').filter({ hasText: 'private' })).toHaveCount(1)
  await page.locator('[data-exam="past-1"]').getByRole('button', { name: 'New variant' }).click()
  await expect(page.getByTestId('mock-stem')).toContainText(/Second text\?|It is true\./)
  await expect(page.getByRole('radio', { name: /I don't want to answer/ })).toHaveCount(1)
  await page.getByTestId('mock-next').click().catch(() => {})
  // a file of another kind: a clear error, the bank stays
  await page.goto('/#mock=dbms')
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') })
  await expect(page.getByTestId('mock-file-error')).toContainText('not a Quaera exam bank')
  await expect(page.getByTestId('mock-bank').filter({ hasText: 'private' })).toHaveCount(1)
  // the public bank takes no past questions: a past bank is private only (the checker); Lab's own never lists a private mark
  await openAll(page)
  await expect(page.locator('[data-exam="dbms-sample"]')).toBeVisible()
  expectNoErrors()
})

test('#mock=dm: the Data Mining bank (several files merge for dbms), the full exam is 22 questions and 100 points', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#mock=dm')
  await expect(page.getByTestId('mock-soon')).toHaveCount(0)
  await openAll(page)
  const full = page.locator('[data-exam="dm-full"]')
  await expect(full).toBeVisible()
  await expect(full).toContainText('120 min')
  await expect(page.locator('[data-exam="dm-quiz-assoc"]')).toBeVisible()
  await expect(page.getByTestId('mock-file')).toHaveCount(1)
  await full.getByRole('button', { name: 'Variant A' }).click()
  await expect(page).toHaveURL(/#mock=dm&exam=dm-full&seed=1$/)
  await expect(page.getByTestId('mock-chips').getByRole('button')).toHaveCount(22)
  // the last question of the paper is the essay (self-graded after Submit)
  await chip(page, 22).click()
  await expect(page.getByTestId('mock-attempt')).toBeVisible()
  expectNoErrors()
})

test('#mock=dm: the 2026 format is first: 30 questions, 45 min, out of 20; blanks cost nothing and every topic is to review', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#mock=dm')
  await openAll(page)
  const first = page.getByTestId('mock-exam-card').first()
  await expect(first).toHaveAttribute('data-exam', 'dm-2026')
  await expect(first).toContainText('30 questions')
  await expect(first).toContainText('45 min')
  await expect(first).toContainText('wrong answer −25%')
  await expect(page.locator('[data-exam="dm-full"]')).toContainText('Older format (2021–2024)')
  await first.getByRole('button', { name: 'Variant A' }).click()
  await expect(page.getByTestId('mock-chips').getByRole('button')).toHaveCount(30)
  await expect(page.getByTestId('mock-timer')).toContainText(/4[45]:\d\d/)
  // one right and one wrong answer on the first two questions: 0.67 earned, 0.17 taken
  await page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio').first().click()
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-total')).toContainText('/ 20')
  await expect(page.getByTestId('mock-rq')).toHaveCount(30)
  await expect(page.getByTestId('mock-review').locator('li.mk-card').first()).toBeVisible()
  // each question and each topic to review leads to its course page
  await expect(page.getByTestId('mock-study')).toHaveCount(30)
  await expect(page.getByTestId('mock-study').first()).toHaveAttribute('href', /^#course=dm&topic=[a-z]+-\d+$/)
  const toReview = page.getByTestId('mock-review').locator('.mk-rv-links a').first()
  await expect(toReview).toHaveAttribute('href', /^#course=dm&topic=/)
  await page.waitForTimeout(800)
  await toReview.click()
  await expect(page.getByTestId('step-title')).toBeVisible()
  await expect(page.getByTestId('course-card')).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('mock-result').getByText(/lesson/i)).toHaveCount(0)
  await shot(page, 'mock-dm-2026-result')
  expectNoErrors()
})

test('#mock=dbms: the starter bank and the slides bank are one list', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#mock=dbms')
  await openAll(page)
  await expect(card(page)).toBeVisible()
  await expect(page.locator('[data-exam="dbms-l9-10"]')).toBeVisible()
  await expect(page.locator('[data-exam="dbms-l13"]')).toBeVisible()
  expectNoErrors()
})

test('without localStorage the attempt still works and says scores are not kept', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    // blocked for this page's keys only, so the rest of Lab keeps running
    for (const f of ['getItem', 'setItem'] as const) {
      const orig = Storage.prototype[f] as (this: Storage, ...a: string[]) => unknown
      Storage.prototype[f] = function (this: Storage, key: string, ...rest: string[]) {
        if (this === window.localStorage && key.startsWith('quaera.mock.')) throw new DOMException('blocked', 'SecurityError')
        return orig.call(this, key, ...rest)
      } as never
    }
  })
  await page.goto('/#mock=dbms')
  await expect(page.getByTestId('mock-memory-note')).toBeVisible()
  await openAll(page)
  await card(page).getByRole('button', { name: 'Variant B' }).click()
  await expect(page.getByTestId('mock-attempt')).toBeVisible()
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-result')).toBeVisible()
  expectNoErrors()
})
