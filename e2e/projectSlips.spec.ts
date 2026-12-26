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
  // closed until asked for, then it stays open from level to level
  await expect(page.getByTestId('project-outline')).toHaveCount(0)
  await page.getByTestId('skeleton-toggle').click()
  await expect(page.getByTestId('project-outline')).toContainText('Trigger skeleton')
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

// the page of a rule, not only the page that is read: four tables of different heights use the whole card
const four = () => {
  const p = tinyLevels()
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `Fact ${i + 1} about it.`).join('\n')
  const tables = [['loans', 8], ['bikes', 2], ['riders', 4], ['docks', 3]] as const
  p.project.tables = tables.map(([name, n]) => ({ name, columns: `${name}_id (IDENTITY), note`, about: lines(n) }))
  p.project.steps.find((s) => s.id === 'loan-1')!.tables = tables.map(([name]) => name)
  return JSON.stringify(p)
}

test('the tables of a rule stand in two columns over the whole card, in one on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 950 })
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'four.project.json', mimeType: 'application/json', buffer: Buffer.from(four()) })
  await toStep(page)
  const box = page.locator('.tp-tables-box').first()
  const look = () => box.evaluate((el) => {
    const card = el.closest('.tp-place')!.getBoundingClientRect()
    const lists = [...el.children].map((c) => c.getBoundingClientRect())
    return {
      columns: lists.length,
      free: (card.right - lists[lists.length - 1].right) / card.width, // no empty column at the right
      names: [...el.querySelectorAll('dt')].map((d) => d.textContent),
      lefts: [...el.children].map((c) => new Set([...c.querySelectorAll('dt, .tp-about, .tp-cols')].map((e) => Math.round(e.getBoundingClientRect().left - c.getBoundingClientRect().left))).size),
    }
  })
  for (const width of [1920, 1500]) {
    await page.setViewportSize({ width, height: 950 })
    await expect(box).toHaveAttribute('data-columns', '2')
    const seen = await look()
    expect(seen.columns).toBe(2)
    expect(seen.free).toBeLessThan(0.05)
    // read column by column: the tallest first on the left, then the right column in the order of the file
    expect(seen.names).toEqual(['loans', 'bikes', 'riders', 'docks'])
    expect(seen.lefts).toEqual([1, 1]) // names, lists and Columns start at one left edge
  }
  await page.setViewportSize({ width: 375, height: 800 })
  await expect(box).toHaveAttribute('data-columns', '1')
  expect((await look()).names).toEqual(['loans', 'bikes', 'riders', 'docks'])
})
