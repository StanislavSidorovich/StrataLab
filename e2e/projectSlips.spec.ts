// Said at its place (src/core/codeSlips.ts): an unpaired bracket only once the field is left or Check pressed, a second WHERE also
// once the cursor has left its line; the outline beside the code; two columns of table cards on a wide window, one on a phone.
import { expect, test, type Page } from '@playwright/test'
import { tinyLevels } from './../tests/helpers/tinyLevels'

const body = () => {
  const p = tinyLevels() as ReturnType<typeof tinyLevels> & { lessons: { 'loan-1': { theory?: unknown[] } } }
  p.lessons['loan-1'].theory = [{ text: 'First the head, then the rows.', code: 'INSTEAD OF INSERT AS', outline: true }, 'A trigger runs once per command.']
  return JSON.stringify(p)
}
const open = async (page: Page) => {
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'slips.project.json', mimeType: 'application/json', buffer: Buffer.from(body()) })
  await expect(page.getByTestId('project-page').getByRole('heading', { level: 1 })).toContainText('Bike Stand')
}
const toStep = (page: Page) => page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()

test('brackets and a second WHERE: not while typing, then named at their line', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1500, height: 900 })
  await open(page)
  await toStep(page)
  await page.getByTestId('level-blank').click()
  await expect(page.getByTestId('project-outline')).toContainText('Outline')
  await page.getByTestId('project-outline').locator('summary').click()
  await expect(page.getByTestId('project-outline')).toContainText('First the head, then the rows.')
  await expect(page.getByTestId('project-outline')).not.toContainText('once per command')
  const editor = page.locator('.tp-editor .cm-content')
  await editor.click()
  await editor.fill('SELECT COUNT( FROM bikes') // typed by hand, the editor would add the closing one itself
  await expect(page.getByTestId('slips')).toHaveCount(0)
  await page.getByTestId('stage-now').click() // leaves the editor
  await expect(page.getByTestId('slips')).toContainText('Line 1: The bracket opened on line 1 is not closed.')
  await expect(page.locator('.tp-editor .tp-br-bad')).not.toHaveCount(0)

  await editor.fill('SELECT 1 FROM bikes\nWHERE (broken = 0) AND WHERE bike_id = 1')
  await editor.click()
  await page.keyboard.press('Control+End')
  await expect(page.getByTestId('slips')).toHaveCount(0) // still on its line
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('slips')).toContainText('Line 2: There is already a WHERE here.')

  // Type: a blank is looked at once it is left
  await page.getByTestId('level-type').click()
  await expect(page.getByTestId('project-outline')).toBeVisible()
  const first = page.getByTestId('level-board').locator('[data-blank="1"]')
  await first.pressSequentially('((x')
  await expect(page.getByTestId('slips')).toHaveCount(0)
  await page.getByTestId('stage-now').click()
  await expect(page.getByTestId('slips')).toContainText('The bracket opened in blank 1 is not closed.')
  await expect(first).toHaveAttribute('data-slip', 'true')
  expect(errors).toEqual([])
})

for (const [width, columns] of [[1920, 2], [375, 1]] as const)
  test(`the table cards stand in ${columns} column(s) at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page)
    const cards = page.getByTestId('table-card')
    await expect(cards).not.toHaveCount(0)
    const lefts = await cards.evaluateAll((list) => new Set(list.map((c) => Math.round(c.getBoundingClientRect().left))).size)
    expect(lefts).toBe(columns)
  })
