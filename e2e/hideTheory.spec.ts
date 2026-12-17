// "Hide theory" on the exam page, one task per screen: the theory column folds to a rail, the choice is kept, Tables and the task's
// theory open under the task, a Fix task shows the rows it should give before Run. Screenshots go to $SHOTS when it is set.
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text()) && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${name}.png` })
}
const FIX = '/#practice=exam&task=ex2-fix-left-join'

test.use({ viewport: { width: 1366, height: 768 } })

test('hide folds the theory to a rail, the choice is kept, Tables and theory open under the task', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.goto(FIX)
  await expect(page.getByTestId('topic-card')).toBeVisible()
  await page.getByTestId('hide-theory').click()
  await expect(page.getByTestId('topic-card')).toBeHidden()
  await expect(page.getByTestId('theory-rail')).toBeVisible()
  // the expected rows of the Fix task, before any Run
  await expect(page.getByTestId('expected-rows').and(page.locator(':visible'))).toContainText('Expected')
  // Tables: folded under the task until the header button opens it
  await expect(page.getByTestId('tables-pane').and(page.locator(':visible'))).toHaveCount(1)
  await page.locator('button[aria-label="Tables"]:visible').click()
  await expect(page.getByTestId('under-task').getByTestId('tables-pane')).toHaveAttribute('data-open', 'true')
  // the task's theory
  await page.getByTestId('need-theory').click()
  await expect(page.getByTestId('need-theory-card')).toBeVisible()
  await shot(page, 'hide-tables-and-theory')
  await page.reload()
  await expect(page.getByTestId('theory-rail')).toBeVisible()
  await page.getByTestId('theory-rail').click()
  await expect(page.getByTestId('topic-card')).toBeVisible()
  await expect(page.getByTestId('need-theory')).toHaveCount(0)
  noErrors()
})

test('without localStorage the theory is open', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('storage disabled') } }))
  await page.goto(FIX)
  await expect(page.getByTestId('topic-card')).toBeVisible()
})

test('a Fix task shows its expected rows before Run, with theory hidden (screenshot)', async ({ page }) => {
  await page.goto(FIX)
  await page.getByTestId('hide-theory').click()
  await expect(page.getByTestId('expected-rows').and(page.locator(':visible')).locator('table')).toBeVisible()
  await shot(page, 'hide-fix-expected')
})

test('the Why card above both columns is not affected by hiding the theory', async ({ page }) => {
  await page.goto('/#practice=exam&at=joins')
  await page.getByTestId('hide-theory').click()
  await expect(page.getByTestId('why-card').and(page.locator(':visible'))).toBeVisible()
  await expect(page.getByTestId('theory-rail')).toBeVisible()
})
