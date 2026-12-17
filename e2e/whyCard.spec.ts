// The "Why this topic" card (src/ui/WhyCard.tsx) on the exam prep page and in class mode: open above the first task, Hide folds it
// to a title line and the choice is kept per section, no localStorage means open, a phone width has no sideways scroll, and the
// class page shows it folded to the title and the problem. Fails on any console error.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

const card = (page: Page) => page.getByTestId('why-card').and(page.locator(':visible'))

test('the card is open above the first task, Hide folds it and the choice survives a reload', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.goto('/#practice=exam&at=joins')
  await expect(card(page)).toBeVisible()
  await expect(card(page).getByTestId('why-problem')).toContainText('A loan holds only a book number')
  await expect(card(page).getByTestId('why-strip')).toBeVisible()
  await expect(card(page).getByTestId('why-trap')).toContainText('LEFT JOIN')
  await card(page).getByTestId('why-toggle').click()
  await expect(card(page).getByTestId('why-strip')).toBeHidden()
  await expect(card(page).getByTestId('why-toggle')).toHaveText(/Show/)
  await page.reload()
  await expect(card(page)).toBeVisible()
  await expect(card(page).getByTestId('why-strip')).toBeHidden()
  // another section is not folded by it
  await page.goto('/#practice=exam&at=select-null')
  await expect(card(page).getByTestId('why-strip')).toBeVisible()
  noErrors()
})

test('without localStorage the card is simply open', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('storage disabled') } }))
  await page.goto('/#practice=exam&at=change')
  await expect(card(page).getByTestId('why-strip')).toBeVisible()
  await card(page).getByTestId('why-toggle').click()
  await expect(card(page).getByTestId('why-strip')).toBeHidden()
  noErrors()
})

test('the change strip marks the one cell that changes; the trigger strip shows a red refusal', async ({ page }) => {
  await page.goto('/#practice=exam&at=change')
  await expect(card(page).locator('td[data-changed]')).toHaveCount(1)
  await page.goto('/#practice=exam&at=triggers-views-instead')
  await expect(card(page).getByTestId('why-refused')).toContainText('This book is already out.')
})

test.describe('a phone', () => {
  test.use({ viewport: { width: 360, height: 740 } })
  test('the three panels stack and nothing makes the page wider', async ({ page }) => {
    await page.goto('/#practice=exam&at=triggers-views-instead')
    await expect(card(page)).toBeVisible()
    const strip = card(page).getByTestId('why-strip')
    await expect(strip).toHaveCSS('display', 'flex')
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(wide).toBe(0)
    const box = await card(page).boundingBox()
    expect(box!.x + box!.width).toBeLessThanOrEqual(360)
  })
})

test('class mode shows the lesson section\'s card folded to its title and problem', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.goto('/#practice=exam&class=1&t=1')
  const c = page.getByTestId('class-practice').getByTestId('why-card')
  await expect(c).toBeVisible()
  await expect(c.getByTestId('why-problem-folded')).toContainText('stored procedure')
  await expect(c.getByTestId('why-strip')).toBeHidden()
  await c.getByTestId('why-toggle').click()
  await expect(c.getByTestId('why-strip')).toBeVisible()
  noErrors()
})
