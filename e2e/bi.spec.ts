// Business Intelligence, the fifth course: every chapter and tab of the theory, a chapter test, the Exam sprint, the three mock
// papers (10, 20, 30) answered and finished with their "select all" questions, and "My mistakes" after a paper, on a wide
// screen and a phone. No console error.
import { expect, test, type Page } from '@playwright/test'
import type { ExamBank } from '../src/core/examBank'
import bankFile from '../src/data/examBanks/bi.bank.json' with { type: 'json' }

const bank = bankFile as unknown as ExamBank
const plain = (s: string) => s.replace(/`/g, '')

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
const sideways = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.dc-main, .mk-root')].map((m) => m.scrollWidth - m.clientWidth)))
const chips = (page: Page) => page.getByTestId('mock-chips').getByRole('button')

/** The question on screen, found by its options (their order differs from the bank's). */
async function onScreen(page: Page) {
  const texts = await page.locator('[aria-label="Answers"] .mk-opttext').allTextContents()
  const key = [...texts].sort().join('|')
  const q = bank.questions.find((x) => x.options!.map((o) => plain(o.text)).sort().join('|') === key)
  expect(q, `a bank question with the options ${key}`).toBeTruthy()
  return { q: q!, right: texts.map((t) => q!.options!.find((o) => plain(o.text) === t)!.right === true) }
}
/** Ticks the right answer(s), or one wrong option. */
async function answer(page: Page, right: boolean) {
  const { q, right: isRight } = await onScreen(page)
  const options = page.locator('[aria-label="Answers"] .mk-opt')
  if (right) {
    for (let i = 0; i < isRight.length; i++) if (isRight[i]) await options.nth(i).click()
  } else await options.nth(isRight.indexOf(false)).click()
  return q
}

test.use({ viewport: { width: 1536, height: 864 } })
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('the theory: from the Courses menu, every chapter and tab, with a picture for every idea', async ({ page }) => {
  test.setTimeout(120_000)
  const clean = watchErrors(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: /^Business Intelligence/ }).click()
  await expect(page).toHaveURL(/#course=bi&theory=1$/)
  await expect(page.getByTestId('theory-chapter')).toHaveCount(8)
  for (let c = 1; c <= 7; c++) {
    for (const tab of ['ideas', 'tab1', 'tab2', 'howto', 'mix', 'try', 'more']) {
      await page.goto(`/#course=bi&theory=ch${c}&tab=${tab}`)
      await expect(page.locator('.th-panel.th-text')).toBeVisible()
      await expect(page.getByTestId('theory-unknown')).toHaveCount(0)
      if (tab === 'ideas') await expect(page.locator('.th-panel .ideas svg')).toHaveCount(6)
      expect(await sideways(page), `ch${c} ${tab}`).toBeLessThanOrEqual(1)
    }
  }
  await page.goto('/#course=bi&theory=sprint')
  await expect(page.locator('body')).toContainText('Exam sprint')
  clean()
})

test('the theory on a phone', async ({ page }) => {
  const clean = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 740 })
  for (const address of ['ch1&tab=ideas', 'ch3&tab=tab1', 'ch4&tab=tab1', 'ch5&tab=tab2', 'ch6&tab=tab1', 'ch7&tab=tab1', 'sprint']) {
    await page.goto(`/#course=bi&theory=${address}`)
    await expect(page.locator('.mk-root')).toBeVisible()
    await page.waitForTimeout(150)
    expect(await sideways(page), address).toBeLessThanOrEqual(1)
  }
  clean()
})

test('a chapter test from its last tab', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=bi&theory=ch6&tab=more')
  await page.getByTestId('chapter-test').click()
  await expect(page).toHaveURL(/#course=bi&test=ch6$/)
  await expect(page.getByTestId('test-count')).toHaveText('Question 1 of 10')
  await answer(page, true)
  await page.getByTestId('test-check').click()
  await expect(page.getByTestId('test-verdict')).toContainText('Right.')
  clean()
})

for (const [preset, size] of [['quick', 10], ['standard', 20], ['exam', 30]] as const) {
  test(`the paper of ${size}: opens, is answered and finished; its mistakes are kept`, async ({ page }) => {
    test.setTimeout(120_000)
    const clean = watchErrors(page)
    await page.goto('/#mock=bi')
    await page.getByTestId(`preset-${preset}`).click()
    await expect(chips(page)).toHaveCount(size)
    let multi = 0
    const missed: string[] = []
    for (let i = 0; i < size; i++) {
      await chips(page).nth(i).click()
      // every third question wrong
      const q = await answer(page, i % 3 !== 0)
      if (q.kind === 'multi') multi++
      if (i % 3 === 0) missed.push(q.id)
    }
    expect(multi).toBe(size / 5)
    await page.getByTestId('mock-submit').click()
    await page.getByTestId('mock-submit-final').click()
    await expect(page.getByTestId('mock-review')).toBeVisible()
    await expect(page.getByTestId('mock-total')).toContainText('/')
    await page.setViewportSize({ width: 375, height: 740 })
    const wide = await page.evaluate(() => [...document.querySelectorAll('.mk-root *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => `${e.tagName}.${e.className} ${(e.textContent ?? '').slice(0, 60)}`).slice(0, 8))
    expect(await sideways(page), `result on a phone: ${wide.join(' | ')}`).toBeLessThanOrEqual(1)
    await page.setViewportSize({ width: 1536, height: 864 })

    await page.goto('/#course=bi&mistakes=1')
    const count = page.getByTestId('test-count')
    await expect(count).toHaveText(`Question 1 of ${missed.length}`)
    for (let i = 0; i < missed.length; i++) {
      await expect(count).toHaveText(`Question ${i + 1} of ${missed.length}`)
      expect(missed).toContain((await answer(page, true)).id)
      await page.getByTestId('test-check').click()
      await page.getByTestId('test-next').click()
    }
    await expect(page.getByTestId('test-result')).toBeVisible()
    clean()
  })
}
