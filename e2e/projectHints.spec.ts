// Help that stays in its place, on the invented bike stand: one hint at a time with a way back (src/ui/project/Pager.tsx), and a
// mistake shown where it was made (src/core/typo.ts, the marks of a failed Check).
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

test('Type: a name written wrong is said once the field is left', async ({ page }) => {
  await open(page)
  await level(page, 'type')
  await blank(page, 4).fill('b.brokne = 0')
  await expect(page.getByTestId('typo-4')).toHaveCount(0)
  await blank(page, 3).focus()
  await expect(page.getByTestId('typo-4')).toContainText('BIKES has no column brokne. Did you mean broken?')
  await expect(blank(page, 4)).toHaveAttribute('data-typo', '')
  await blank(page, 4).fill('0 = b.broken')
  await blank(page, 3).focus()
  await expect(page.getByTestId('typo-4')).toHaveCount(0)
})

test('Type: after a failed Check the wrong blank is marked and the right ones ticked; a change takes the mark away', async ({ page }) => {
  await open(page)
  await level(page, 'type')
  // blank 4 is wrong; blank 3 stands with its two sides the other way round, which is right
  const values = ['INSTEAD OF INSERT', 'INSERT INTO', 'inserted', 'b.broken = 1']
  for (let n = 1; n <= 4; n++) await blank(page, n).fill(values[n - 1])
  await page.getByTestId('project-check').click()
  await expect(page.getByTestId('differ')).toContainText('Marked ✗')
  await expect(page.locator('[data-blank][data-wrong]')).toHaveCount(1)
  await expect(page.locator('.tp-mark[data-ok="true"]')).toHaveCount(3)
  await expect(page.getByTestId('differ')).not.toContainText('b.broken = 0')
  await page.locator('[data-blank][data-wrong]').fill('0 = b.broken')
  await expect(page.locator('[data-blank][data-wrong]')).toHaveCount(0)
  await expect(page.locator('.tp-mark[data-ok="false"]')).toHaveCount(0)
})

test('a press on Check right out of a field with a mistake is not lost', async ({ page }) => {
  await open(page)
  await level(page, 'type')
  const values = ['INSTEAD OF INSERT', 'INSERT INTO', 'inserted', 'b.brokne = 0']
  for (let n = 1; n <= 4; n++) await blank(page, n).fill(values[n - 1])
  await page.getByTestId('project-check').click()
  await expect(page.getByTestId('project-problem').or(page.getByTestId('project-score'))).toBeVisible()
  await expect(page.getByTestId('typo-4')).toBeVisible()
})

test('Blank: the word written wrong is underlined in the editor once it is left', async ({ page }) => {
  await open(page)
  await level(page, 'blank')
  const editor = page.locator('[data-stage="5"] .cm-content')
  await editor.fill('CREATE OR ALTER TRIGGER trg_loans_insert ON loans INSTEAD OF INSERT AS\nINSERT INTO loans (bike_id, rider)\nSELECT i.bike_id, i.ridre FROM inserted i;')
  await expect(page.getByTestId('typos')).toHaveCount(0)
  await editor.blur()
  await expect(page.getByTestId('typos')).toContainText('Line 3: LOANS has no column ridre. Did you mean rider?')
  await expect(page.getByTestId('typo-word')).toHaveText('ridre')
  await editor.focus()
  await expect(page.getByTestId('typos')).toHaveCount(0)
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
