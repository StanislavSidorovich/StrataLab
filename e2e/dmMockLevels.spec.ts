// The two exam-format cards of `#mock=dm`: "Exam level" and "Harder than the exam", the line under the score, the old dm-2026 link,
// a double click on Start, storage that is off, and a phone. Run with E2E_PORT=4821. Fails on any console error.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
test.use({ viewport: { width: 1366, height: 800 } })
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

const chips = (page: Page) => page.getByTestId('mock-chips').getByRole('button')
async function submit(page: Page) {
  await page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio').first().click()
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-review')).toBeVisible()
}

test('two cards, each starts its paper and shows its own line under the score', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  // the retry of the first paper is still "in progress" when the second one starts: the page asks, we say yes
  page.on('dialog', (d) => void d.accept())
  await page.goto('/#mock=dm')
  await expect(page.getByTestId('preset-exam')).toContainText('Close to past exams in difficulty')
  await expect(page.getByTestId('preset-exam-hard')).toContainText('Harder than past exams: a pass here is a good sign')
  for (const [id, exam, line, other] of [['preset-exam', 'dm-exam-level', 'Similar difficulty to past exams', 'harder than past exams'], ['preset-exam-hard', 'dm-2026', 'This paper is harder than past exams, so expect a higher mark on the real one', 'Similar difficulty']] as const) {
    await page.goto('/#mock=dm')
    await page.getByTestId(id).click()
    await expect(page).toHaveURL(new RegExp(`#mock=dm&exam=${exam}&seed=\\d+$`))
    await expect(chips(page)).toHaveCount(30)
    await expect(page.getByTestId('mock-timer')).toContainText(/44:\d\d|45:00/)
    await submit(page)
    await expect(page.getByTestId('mock-level-note')).toContainText(line)
    await expect(page.getByTestId('mock-level-note')).not.toContainText(other)
    await expect(page.getByTestId('mock-retry')).toBeEnabled()
    await page.getByTestId('mock-retry').click()
    await expect(page.getByTestId('mock-level-note')).toHaveCount(0)
    await page.goto('/#mock=dm')
    await expect(page.locator(`[data-exam="${exam}"]`).getByTestId('mock-best')).toContainText('Best:')
  }
  expectNoErrors()
})

test('the same link gives the same paper; an old dm-2026 link still opens; a double click on Start makes one attempt', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#mock=dm&exam=dm-exam-level&seed=7')
  await expect(chips(page)).toHaveCount(30)
  const stem = await page.getByTestId('mock-stem').innerText()
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
  await expect(page.getByTestId('mock-stem')).toHaveText(stem, { useInnerText: true })
  await page.goto('/#mock=dm&exam=dm-2026&seed=1')
  await expect(chips(page)).toHaveCount(30)
  await page.evaluate(() => sessionStorage.clear())
  await page.goto('/#mock=dm')
  await page.reload()
  await page.getByTestId('preset-exam').dblclick()
  await expect(chips(page)).toHaveCount(30)
  await expect(page).toHaveURL(/#mock=dm&exam=dm-exam-level&seed=\d+$/)
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.includes('mock')).length)).toBeLessThanOrEqual(1)
  expectNoErrors()
})

test('storage that is off: both cards start; the phone stacks four cards', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    const boom = () => { throw new DOMException('no', 'SecurityError') }
    for (const k of ['localStorage']) Object.defineProperty(window, k, { get: boom })
  })
  await page.goto('/#mock=dm')
  await page.getByTestId('preset-exam-hard').click()
  await expect(chips(page)).toHaveCount(30)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#mock=dm')
  await page.getByTestId('mock-start').waitFor()
  const boxes = await Promise.all(['quick', 'standard', 'exam', 'exam-hard'].map((p) => page.getByTestId(`preset-${p}`).boundingBox()))
  for (let i = 1; i < 4; i++) expect(boxes[i]!.y).toBeGreaterThan(boxes[i - 1]!.y + boxes[i - 1]!.height - 1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expectNoErrors()
})
