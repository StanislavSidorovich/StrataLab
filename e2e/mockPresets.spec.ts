// The start card of `#mock=`: each one-click paper on both courses is started, submitted and reviewed, the topic filter, the
// link with a seed, and a phone. Run with E2E_PORT=4821 so other sessions' servers stay alone. Fails on any console error.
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

test.use({ viewport: { width: 1440, height: 900 } })
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

const chips = (page: Page) => page.getByTestId('mock-chips').getByRole('button')
async function submit(page: Page) {
  await page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio').first().click()
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-review')).toBeVisible()
}

for (const course of ['dbms', 'dm']) {
  // DBMS "Exam format" is the exam `dbms-exam-format`: 10 pick-one + 3 open questions, 90 minutes (e2e/mockExamFormat.spec.ts walks it)
  for (const [preset, n, minutes] of [['quick', 10, 0], ['standard', 20, 30], ['exam', course === 'dbms' ? 13 : 30, course === 'dbms' ? 90 : 45]] as const) {
    test(`${course}: ${preset} starts in one click, is submitted and reviewed`, async ({ page }) => {
      const expectNoErrors = watchErrors(page)
      await page.goto(`/#mock=${course}`)
      await expect(page.getByTestId('mock-start')).toBeVisible()
      if (preset === 'quick') await shot(page, `presets-${course}-1440`)
      // the DBMS Exam format card holds the open-question choice, so its Start button is the target
      await page.getByTestId(preset === 'exam' && course === 'dbms' ? 'preset-exam-start' : `preset-${preset}`).click()
      await expect(chips(page)).toHaveCount(n)
      // "Exam-like" (DM) and "Exam format" (DBMS) are exams of the bank
      await expect(page).toHaveURL(new RegExp(preset === 'exam' ? `#mock=${course}&exam=${course === 'dm' ? 'dm-exam-level' : 'dbms-exam-format'}&seed=\\d+$` : `#mock=${course}&preset=${preset}&seed=\\d+$`))
      if (minutes) await expect(page.getByTestId('mock-timer')).toContainText(new RegExp(`${minutes - 1}:\\d\\d|${minutes}:00`))
      else await expect(page.getByTestId('mock-timer')).toHaveCount(0)
      await submit(page)
      await expect(page.getByTestId('mock-slides').first()).toContainText(course === 'dbms' ? /Lecture \d+/ : /Deck /)
      if (preset === 'standard') await shot(page, `presets-${course}-review-1440`)
      expectNoErrors()
    })
  }
}

test('topics: chosen ones only, none disables, a short pool says so, the choice is remembered, the link repeats the paper', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#mock=dm')
  await page.getByTestId('topics-choose').click()
  await page.getByTestId('topics-clear').click()
  await expect(page.getByTestId('topics-none')).toBeVisible()
  await expect(page.getByTestId('preset-quick')).toBeDisabled()
  await expect(page.getByTestId('preset-standard')).toBeDisabled()
  await expect(page.getByTestId('preset-exam')).toBeEnabled()
  await page.getByTestId('mock-units').getByRole('checkbox', { name: /^Dimension reduction/ }).check()
  await expect(page.getByTestId('preset-short-quick')).toContainText(/Only \d+ questions/)
  await page.getByTestId('standard-timer').uncheck()
  await shot(page, 'presets-dm-topics-1440')
  await page.reload()
  await expect(page.getByTestId('topics-count')).toHaveText('1 chosen')
  await expect(page.getByTestId('standard-timer')).not.toBeChecked()
  await page.getByTestId('preset-standard').click()
  await expect(page).toHaveURL(/#mock=dm&preset=standard&topics=reduct&seed=\d+&timer=off$/)
  await expect(page.getByTestId('mock-timer')).toHaveCount(0)
  await expect(page.getByTestId('mock-short')).toContainText(/Only \d+ questions/)
  const url = page.url()
  const stem = await page.getByTestId('mock-stem').innerText()
  // a reload keeps the attempt; a fresh tab with the link draws the same paper
  await chips(page).nth(1).click()
  await page.reload()
  await expect(chips(page).nth(1)).toHaveAttribute('aria-current', 'step')
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
  await expect(page).toHaveURL(url)
  await expect(page.getByTestId('mock-stem')).toHaveText(stem, { useInnerText: true })
  expectNoErrors()
})

test('the "Mock exam" buttons say what they hold', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('rail-mock')).toContainText('10, 20 or 30 questions')
  await expect(page.getByTestId('rail-mock')).toBeInViewport({ ratio: 1 })
  await shot(page, 'presets-button-dbms-1440')
  await page.goto('/#course=dm')
  await expect(page.getByTestId('dm-rail-mock')).toContainText('10, 20 or 30 questions')
  await expect(page.getByTestId('dm-rail-mock')).toBeInViewport({ ratio: 1 })
  await shot(page, 'presets-button-dm-1440')
  expectNoErrors()
})

test('phone 375: the three choices stack and nothing is wider than the screen', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 812 })
  for (const course of ['dbms', 'dm']) {
    await page.goto(`/#mock=${course}`)
    await page.getByTestId('mock-start').waitFor()
    // DBMS puts the exam format first, above the short papers
    const ids = course === 'dm' ? ['quick', 'standard', 'exam', 'exam-hard'] : ['exam', 'quick', 'standard']
    const boxes = await Promise.all(ids.map((p) => page.getByTestId(`preset-${p}`).boundingBox()))
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.y).toBeGreaterThan(boxes[i - 1]!.y + boxes[i - 1]!.height)
    await page.getByTestId('topics-choose').click()
    expect(await page.evaluate(() => document.querySelector('.mk-root')!.scrollWidth)).toBeLessThanOrEqual(375)
    await page.getByTestId('topics-choose').click()
    await shot(page, `presets-${course}-375`)
  }
  expectNoErrors()
})
