// What a trigger project says of a mistake, on River Kayaks: the shape of the code before a run, one main mistake beside the
// database's words, the check of one block, numbered blocks, a hint folded away, the allowed values and the capitals of a text.
import { expect, test, type Page } from '@playwright/test'
import { KAYAKS } from '../src/data/triggerProject/kayaks'

const SAMPLE = KAYAKS.steps.find((s) => s.id === 'status')!.solution.at(-1)!

async function open(page: Page, level: string) {
  await page.goto('/#project=kayaks&step=status')
  await page.getByTestId(`level-${level}`).click()
}
const editor = (page: Page) => page.locator('.tp-editor .cm-content')
const check = (page: Page) => page.getByTestId('project-check').click()

test('the parts of a rule are numbered the same everywhere', async ({ page }) => {
  await open(page, 'lines')
  await expect(page.getByTestId('rule-blocks')).toContainText('4 blocks')
  await expect(page.getByTestId('code-block').locator('.tp-block-n')).toHaveText(['1', '2', '3', '4'])
  await page.getByTestId('level-blank').click()
  await expect(page.getByTestId('project-plan')).toHaveText(/4 blocks/)
  await expect(page.getByTestId('block-check').getByRole('button')).toHaveText(['1', '2', '3', '4'])
})

test('a bracket left open is named by its line, before anything runs', async ({ page }) => {
  await open(page, 'blank')
  await editor(page).fill(SAMPLE.replace(/\)(\s*\n\s*AND)/, '$1'))
  await check(page)
  const problem = page.getByTestId('project-problem')
  await expect(problem).toContainText('The code cannot run yet')
  await expect(problem).toContainText(/The bracket opened on line \d+ is not closed\./)
  await expect(page.locator('.tp-editor .tp-spot')).toHaveCount(1)
  // a double press is one answer
  await page.getByTestId('project-check').dblclick()
  await expect(page.getByTestId('project-problem')).toHaveCount(1)
})

test('one main mistake in plain words, with the words of the database', async ({ page }) => {
  await open(page, 'blank')
  await editor(page).fill(SAMPLE.replace(/status = 'Out'\s*\n/, "status = 'Out' name = 'x'\n"))
  await check(page)
  await expect(page.getByTestId('plain-error')).toContainText('A comma is missing before name')
  await expect(page.getByTestId('project-problem')).toContainText('The database says:')
})

test('one block is checked alone, and code of another form is not called wrong', async ({ page }) => {
  await open(page, 'blank')
  const said = page.getByTestId('block-said')
  await page.getByTestId('check-block-2').click()
  await expect(said).toContainText('Not written yet.')
  await editor(page).fill(SAMPLE)
  await expect(said).toContainText('The code has changed since.')
  for (const n of [1, 2, 3, 4]) {
    await page.getByTestId(`check-block-${n}`).click()
    await expect(said).toHaveAttribute('data-state', 'ready')
  }
  await editor(page).fill(SAMPLE.slice(0, SAMPLE.indexOf('(') + 1))
  await page.getByTestId('check-block-1').click()
  await expect(said).toContainText('First close what is open')
})

test('a hint folds away, comes back, and folds itself once the blank is right', async ({ page }) => {
  await open(page, 'type')
  const button = page.getByTestId('hints-2').getByRole('button').first()
  await button.click()
  const text = page.getByTestId('hint-text-2')
  await expect(text).toBeVisible()
  await text.getByRole('button', { name: /Hide the hint/ }).click()
  await expect(text).toHaveCount(0)
  await button.click()
  await expect(text).toBeVisible()
  await page.locator('[data-blank="2"]').fill("'Out'")
  await page.locator('[data-blank="3"]').focus()
  await expect(text).toHaveCount(0)
})

test('the allowed values of a text, and capitals that are stored as written', async ({ page }) => {
  await open(page, 'type')
  const values = page.getByTestId('allowed-values').first()
  await values.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('allowed-values-list')).toContainText("kayaks.status'In' in the shop'Out' on the river'Repair' being repaired")
  await page.locator('[data-blank="2"]').fill("'out'")
  await page.locator('[data-blank="3"]').focus()
  await expect(page.getByTestId('typo-2')).toContainText("Right, but write 'Out': this text is stored.")
})

test('a Check that fails only by capitals says so', async ({ page }) => {
  await open(page, 'blank')
  // the rules before this one, so that only the capitals are wrong
  await page.getByTestId('start-from-here').getByRole('button').click()
  await page.locator('.tp-editor').scrollIntoViewIfNeeded()
  await editor(page).fill(SAMPLE.replace("SET status = 'Out'", "SET status = 'out'"))
  await check(page)
  // every case of the six rules runs before the note: a minute and more in WebKit, as a Check that passes does
  await expect(page.getByTestId('only-capitals')).toContainText("'out' should be 'Out'", { timeout: 150_000 })
})

test('375 px: nothing is wider than the screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await open(page, 'type')
  await page.getByTestId('allowed-values').first().click()
  expect(await page.locator('.tp-root').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})
