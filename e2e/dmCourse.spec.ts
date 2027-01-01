// The Data Mining course page (`#course=dm`, src/ui/DmCourse.tsx): the entry in Courses, the part list, a topic's card and its
// questions (answer one, see the verdict and why), a topic with no question, an unknown topic, the deep link followed while Lab
// is open, and a phone width. Chromium; run with E2E_PORT=4820 so other sessions' servers stay alone. Fails on any console error.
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

test('Courses → Data Mining study page → a topic: card, then a question answered with its why', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: 'All courses' }).click()
  await page.getByRole('link', { name: 'Study cards and questions' }).click()
  await expect(page).toHaveURL(/#course=dm$/)
  await expect(page.getByTestId('course-parts')).toBeVisible()
  await expect(page.locator('.dc-topic')).toHaveCount(102)
  await shot(page, 'course-list-1366')

  await page.locator('[data-topic="clust-01"]').click()
  await expect(page).toHaveURL(/#course=dm&topic=clust-01$/)
  await expect(page.getByTestId('course-card')).toBeVisible()
  await expect(page.getByTestId('course-trap')).not.toBeEmpty()
  await expect(page.getByTestId('course-question')).toHaveCount(1)
  await shot(page, 'course-topic-1366')

  const q = page.getByTestId('course-question').first()
  await q.getByTestId('course-option').first().click()
  await q.getByTestId('course-check-btn').click()
  await expect(q.getByTestId('course-verdict')).toBeVisible()
  await expect(q.getByTestId('course-why')).toBeVisible()
  // Try again goes back to the unanswered question
  await q.getByRole('button', { name: 'Try again' }).click()
  await expect(q.getByTestId('course-verdict')).toHaveCount(0)
  expectNoErrors()
})

test('the deep link opens a topic, also followed while Lab is open; Quartile method shows on prep-07', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#course=dm&topic=prep-07')
  await expect(page.getByTestId('step-title')).toHaveText(/Outliers/)
  await expect(page.getByTestId('course-card')).toContainText('IQR = 6')
  await page.evaluate(() => (location.hash = '#course=dm&topic=vis-13'))
  await expect(page.getByTestId('step-title')).toHaveText(/Titanic/)
  await expect(page.getByTestId('course-card')).toContainText('891-row data set is not included')
  // past the last question the finish card goes on to the next topic of the course
  // (a topic of one question has no Next, only the next topic's button)
  for (let i = 0; i < 40 && (await page.getByTestId('step-next').count()) && !(await page.getByTestId('step-finish').isVisible()); i++) await page.getByTestId('step-next').click()
  await (await page.getByTestId('step-finish').isVisible() ? page.getByTestId('finish-next-section') : page.getByTestId('step-next-section')).click()
  await expect(page).toHaveURL(/topic=vis-14(&code=prep&t=\d+)?$/)
  expectNoErrors()
})

test('every topic has questions (none says "questions coming"); an unknown topic shows the list with a note', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.goto('/#course=dm&topic=clust-10')
  await expect(page.getByTestId('course-card')).toBeVisible()
  await expect(page.getByTestId('course-noquestions')).toHaveCount(0)
  await expect(page.getByTestId('course-question')).toHaveCount(1)
  await page.goto('/#course=dm&topic=nope-99')
  await page.reload()
  await expect(page.getByTestId('course-unknown')).toContainText('nope-99')
  await expect(page.locator('.dc-topic')).toHaveCount(102)
  expectNoErrors()
})

test('phone width: nothing runs off the screen', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#course=dm&topic=prep-08')
  // on a phone the card is behind "Show example", above the question
  await page.getByTestId('show-example').click()
  await expect(page.getByTestId('course-card')).toBeVisible()
  await shot(page, 'course-topic-375')
  const over = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('[data-testid="course-page"]')!
    return root.scrollWidth - root.clientWidth
  })
  expect(over).toBeLessThanOrEqual(0)
  await page.goto('/#course=dm')
  await page.reload()
  await expect(page.getByTestId('course-parts')).toBeVisible()
  await shot(page, 'course-list-375')
  expectNoErrors()
})
