// "My mistakes" of the Data Mining course (`#course=dm&mistakes=1`, src/ui/DmMistakes.tsx): a wrong answer on a topic's page
// and wrong answers of a mock both arrive, one put right leaves, a reload keeps it, a second tab and blocked storage, a phone
// and the dark theme. Run with E2E_PORT=5195. SHOTS=<dir> saves screenshots. Fails on any console error.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { mergeBanks, optionOrder, type BankQuestion, type ExamBank } from '../src/core/examBank'
import { topicQuestions } from '../src/core/dmCourse'

const DIR = 'src/data/examBanks'
const bank = mergeBanks(readdirSync(DIR).filter((f) => /^dm(-.*)?\.bank\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as ExamBank)).bank
/** a pick-one question with a picture */
const pictured = bank.questions.find((q) => q.kind === 'mcq' && q.figure)!
const address = (q: BankQuestion) => `/#course=dm&topic=${q.topic}&q=${topicQuestions(bank, q.topic).findIndex((x) => x.id === q.id) + 1}`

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
test.use({ viewport: { width: 1366, height: 800 } })
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.welcome-seen', '1')
  } catch {
    /* the blocked-storage test */
  }
}))

const marks = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('stratalab.dm-progress') ?? '{}') as Record<string, string>)
const wrongOnes = async (page: Page) => Object.entries(await marks(page)).filter(([, m]) => m === 'w').map(([id]) => id).sort()
const entry = (page: Page) => page.getByTestId('list-mistakes')

/** Pick the right or a wrong option of the question on the course's question view, and check it (a double click: one Check). */
async function answer(page: Page, right: boolean) {
  const card = page.getByTestId('course-question')
  const id = (await card.getAttribute('data-q'))!
  const it = bank.questions.find((x) => x.id === id)!
  if (it.kind === 'tf') await card.getByTestId('course-option').nth(it.answer === right ? 0 : 1).click()
  else {
    const order = optionOrder(it, 1)
    await card.getByTestId('course-option').nth(order.findIndex((oi) => !!it.options![oi].right === right)).click()
  }
  await card.getByTestId('course-check-btn').dblclick()
  await expect(card).toHaveAttribute('data-state', right ? 'right' : 'wrong')
  return id
}

/** A fixed paper with the first option picked on eight questions: how many of them were wrong. */
async function mock(page: Page) {
  await page.goto('/#mock=dm&exam=dm-exam-level&seed=1234')
  await expect(page.getByTestId('mock-question')).toBeVisible()
  for (let i = 0; i < 8; i++) {
    await page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio').first().click()
    await page.getByTestId('mock-next').click()
  }
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-review')).toBeVisible()
  return page.locator('[data-testid="mock-rq"][data-state="wrong"]').count()
}

test('wrong in the course and in a mock both arrive; one put right leaves and a reload keeps it', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#course=dm')
  await expect(entry(page)).toContainText('My mistakes (0)')
  await expect(entry(page)).toContainText('Questions you get wrong are collected here')
  await shot(page, 'all-topics-none')
  await entry(page).click()
  await expect(page.getByTestId('mistakes-empty')).toBeVisible()

  await page.goto(address(pictured))
  await answer(page, false)
  expect(await wrongOnes(page)).toEqual([pictured.id])

  const wrong = await mock(page)
  expect(wrong).toBeGreaterThan(0)
  const all = await wrongOnes(page)
  expect(all.length).toBeGreaterThanOrEqual(Math.max(wrong, 2))
  const resultUrl = page.url()
  // a reload of the result records nothing again
  const saved = await marks(page)
  await page.reload()
  await expect(page.getByTestId('mock-review')).toBeVisible()
  expect(await marks(page)).toEqual(saved)

  await page.getByTestId('mock-mistakes').click()
  await expect(page).toHaveURL(/#course=dm&mistakes=1&at=/)
  await expect(page.getByTestId('course-question')).toContainText(`Question 1 of ${all.length}`)
  await shot(page, 'mistakes-1366')
  const chips = page.getByRole('group', { name: 'Mistakes' }).getByRole('button')
  await expect(chips).toHaveCount(all.length)

  const put = await answer(page, true)
  expect((await marks(page))[put]).toBe('c')
  // the list stays as it was opened
  await expect(chips).toHaveCount(all.length)
  await page.getByTestId('mistakes-finish').click()
  await expect(page.getByTestId('mistakes-done')).toContainText(`1 of ${all.length} put right`)
  await expect(page.getByTestId('mistakes-left')).toContainText(`${all.length - 1} mistake`)
  await shot(page, 'mistakes-done')
  await page.getByTestId('mistakes-again').click()
  await expect(chips).toHaveCount(all.length - 1)

  // a reload keeps the list and the question on screen
  await page.getByTestId('mistakes-next').click()
  const on = await page.getByTestId('course-question').getAttribute('data-q')
  await page.reload()
  await expect(chips).toHaveCount(all.length - 1)
  await expect(page.getByTestId('course-question')).toHaveAttribute('data-q', on!)
  // the study card and Back
  await page.getByTestId('mistakes-card').click()
  await expect(page.getByTestId('course-card')).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('course-question')).toHaveAttribute('data-q', on!)

  // the result page again: the question put right does not come back
  await page.goto(resultUrl)
  await expect(page.getByTestId('mock-review')).toBeVisible()
  expect((await marks(page))[put]).toBe('c')

  // a "retry wrong only" answered wrong brings nothing back
  await page.getByTestId('mock-retry').click()
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-review')).toBeVisible()
  expect((await marks(page))[put]).toBe('c')

  await page.goto('/#course=dm')
  await expect(entry(page)).toContainText(`My mistakes (${all.length - 1})`)
  await shot(page, 'all-topics-some')
  expectNoErrors()
})

test('a mock marks wrong even what the course had right; all put right during a run', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript((ids) => {
    if (!localStorage.getItem('stratalab.dm-progress')) localStorage.setItem('stratalab.dm-progress', JSON.stringify(Object.fromEntries([...ids.map((id) => [id, 'r']), ['gone-question', 'w']])))
  }, bank.questions.map((q) => q.id))
  await page.goto('/#course=dm')
  // a saved id the bank no longer has is not counted
  await expect(entry(page)).toContainText('My mistakes (0)')
  const wrong = await mock(page)
  await page.getByTestId('mock-mistakes').click()
  await expect(page.getByRole('group', { name: 'Mistakes' }).getByRole('button')).toHaveCount(wrong)
  for (let i = 0; i < wrong; i++) {
    await answer(page, true)
    if (i < wrong - 1) await page.getByTestId('mistakes-next').click()
  }
  await page.getByTestId('mistakes-finish').click()
  await expect(page.getByTestId('mistakes-left')).toHaveText('No mistakes left.')
  await expect(page.getByTestId('mistakes-again')).toHaveCount(0)
  expectNoErrors()
})

test('a second tab: its answers are followed and not written over', async ({ page, context }) => {
  const expectNoErrors = watchErrors(page)
  const [a, b] = bank.questions.filter((q) => q.kind === 'mcq')
  await page.goto('/#course=dm')
  await expect(entry(page)).toContainText('My mistakes (0)')
  const other = await context.newPage()
  await other.goto(address(a))
  await answer(other, false)
  await expect(entry(page)).toContainText('My mistakes (1)')
  await page.goto(address(b))
  await answer(page, false)
  expect(await wrongOnes(page)).toEqual([a.id, b.id].sort())
  expectNoErrors()
})

test('blocked storage: the list works until the page is closed', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    for (const m of ['getItem', 'setItem', 'removeItem'] as const)
      Storage.prototype[m] = () => {
        throw new DOMException('blocked', 'SecurityError')
      }
  })
  await page.goto(address(pictured))
  const welcome = page.getByRole('button', { name: 'Close' })
  if (await page.getByRole('dialog').isVisible()) await welcome.first().click()
  await answer(page, false)
  await page.getByTestId('course-all-topics').click()
  await expect(entry(page)).toContainText('My mistakes (1)')
  await entry(page).click()
  await answer(page, true)
  await page.getByTestId('mistakes-finish').click()
  await expect(page.getByTestId('mistakes-left')).toHaveText('No mistakes left.')
  expectNoErrors()
})

test('a phone, both themes: the screen fits', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 740 })
  await page.addInitScript((id) => localStorage.setItem('stratalab.dm-progress', JSON.stringify({ [id]: 'w' })), pictured.id)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('/#course=dm')
    // the theme is read when the page loads, and a change of the # alone is not a load
    await page.reload()
    await expect(page.locator('html')).toHaveClass(scheme === 'dark' ? /dark/ : /^(?!.*dark)/)
    await expect(entry(page)).toContainText('My mistakes (1)')
    await entry(page).scrollIntoViewIfNeeded()
    await shot(page, `all-topics-375-${scheme}`)
    await entry(page).click()
    await expect(page.getByTestId('course-question').locator('img')).toBeVisible()
    expect(await page.evaluate(() => document.querySelector('.dc-main')!.scrollWidth - document.querySelector('.dc-main')!.clientWidth)).toBeLessThanOrEqual(0)
    await shot(page, `mistakes-375-${scheme}`)
  }
  expectNoErrors()
})

test('the DBMS mock result has no such link', async ({ page }) => {
  await page.goto('/#mock=dbms')
  await page.getByTestId('mock-all').locator('summary').click()
  await page.getByTestId('mock-new-variant').first().click()
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-total')).toBeVisible()
  await expect(page.getByTestId('mock-mistakes')).toHaveCount(0)
})
