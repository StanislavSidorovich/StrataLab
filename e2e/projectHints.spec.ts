// Help that stays in its place, on the invented bike stand: one hint at a time with a way back (src/ui/project/Pager.tsx).
import { expect, test, type Page } from '@playwright/test'
import { tinyLevels } from '../tests/helpers/tinyLevels'

async function open(page: Page) {
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'levels.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyLevels())) })
  await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
}

const level = (page: Page, name: string) => page.getByTestId(`level-${name}`).click()
const blank = (page: Page, n: number) => page.locator(`[data-blank="${n}"]`)

test('one hint on screen, the arrows lead back, and looking back opens nothing', async ({ page }) => {
  await open(page)
  await level(page, 'type')
  const button = page.getByTestId('hints-4').getByRole('button')
  const text = page.getByTestId('hint-text-4')
  const seen = text.locator('[data-kind]:not([data-hidden])')
  await button.click()
  await expect(text).toContainText('Hint 1 of 2')
  await expect(seen).toHaveText('The bike works.')
  await button.click()
  await expect(text).toContainText('Hint 2 of 2')
  await expect(seen).toContainText('First letters')
  await expect(seen).toHaveCount(1)
  await text.getByRole('button', { name: 'Previous hint' }).click()
  await expect(seen).toHaveText('The bike works.')
  await expect(button).toHaveAccessibleName('Blank 4: show the answer')
  await button.click()
  await expect(text).toContainText('Answer')
  await expect(seen).toHaveText('b.broken = 0')
})

test('Blank: the hints of the rule take each other’s place', async ({ page }) => {
  await open(page)
  await level(page, 'blank')
  const hints = page.getByTestId('project-hints')
  await page.getByTestId('project-hint').click()
  await page.getByTestId('project-hint').click()
  await expect(hints).toContainText('Hint 2 of 3')
  await expect(hints).toContainText('Filter on')
  await expect(hints).not.toContainText('Join the parent table.')
  await hints.getByRole('button', { name: 'Previous hint' }).click()
  await expect(hints).toContainText('Join the parent table.')
})
