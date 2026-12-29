// The bonus block of the exam prep page: last on the page, says it is not in the slides, and stays out of the page's counts.
import { expect, test, type Page } from '@playwright/test'

const counter = (page: Page) => page.getByTestId('practice-counter')
const total = async (page: Page) => Number(/\/ (\d+)/.exec((await counter(page).textContent())!)![1])
const solved = (page: Page, ids: string[]) =>
  page.addInitScript((ids) => {
    const key = 'stratalab.exam-practice.v1'
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ solved: ids, known: [], hideKnown: false }))
  }, ids)

test('the bonus block: last, labelled, not counted; old links open it', async ({ page }) => {
  await solved(page, ['ex7-try'])
  await page.goto('/#practice=exam')
  // solved before the move: still solved in the bonus, and not in the course's count
  await expect(counter(page)).toContainText(/^0 \/ \d+ solved/)
  const rail = page.getByRole('navigation', { name: 'Sections' })
  await expect(rail.getByRole('button', { name: 'Bonus: not in the course slides' })).toBeVisible()

  await page.goto('/#practice=exam&task=ex7-try')
  await expect(page).toHaveURL(/bonus/)
  await expect(page.getByTestId('section-lead')).toHaveText("Not in this year's slides. Skip it before the exam, useful at work.")
  await expect(counter(page)).toContainText('1 / 1 solved')

  await page.goto('/#practice=exam&at=procedures-vars&deeper=procedures-2-try-catch')
  await expect(page.getByTestId('section-lead')).toBeVisible()

  await page.goto('/#practice=exam&at=procedures-vars')
  await expect(page.locator('[data-section="procedures-vars"]')).toBeVisible()
  await expect(page.locator('[data-section="procedures-vars"]').getByText('TRY/CATCH')).toHaveCount(0)
  // 4 tasks: the TRY one left
  expect(await total(page)).toBe(4)
})

test('the last course section does not lead into the bonus, and 375 px keeps the line readable', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 })
  await page.goto('/#practice=exam&at=bonus')
  const lead = page.getByTestId('section-lead')
  await expect(lead).toBeVisible()
  const box = (await lead.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(375)
  await expect(page.getByLabel('Go to section')).toHaveValue('bonus')
  await expect(page.locator('option[value="bonus"]')).toHaveText('B Bonus: not in the course slides')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
