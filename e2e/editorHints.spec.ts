// The hints of the trigger editor (src/core/codeHints.ts), "Format" (src/core/formatSql.ts), "Check yourself" and the tip about a
// failed case with numbers, on River Kayaks and the invented bike stand. PROJECT_OUT=<folder> keeps the pictures.
import { expect, test, type Page } from '@playwright/test'
import { ownSolution } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { tinyLevels } from '../tests/helpers/tinyLevels'

const OUT = process.env.PROJECT_OUT ?? 'test-results'
const RIGHT = ownSolution(KAYAKS.steps.find((s) => s.id === 'only-in')!)
/** the first EXISTS is closed at the very end, so the second question stands inside it, and the OR has no brackets */
const INSIDE = `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals
INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code)
  SELECT i.kayak_id, i.customer_id, i.start_at, i.hours, i.voucher_code
  FROM inserted i
  WHERE EXISTS (SELECT 1 FROM kayaks k
                WHERE k.kayak_id = i.kayak_id
    AND EXISTS (SELECT 1 FROM kayaks x
                WHERE x.kayak_id = i.kayak_id AND x.status = 'In' OR x.status = 'Out'));
END`
const MESSY = "create or alter trigger trg_rentals_insert on rentals instead of insert as begin set nocount on; insert into rentals (kayak_id, customer_id, start_at, hours, voucher_code) select i.kayak_id, i.customer_id, i.start_at, i.hours, i.voucher_code from inserted i where exists (select 1 from kayaks k where k.kayak_id = i.kayak_id and k.status = 'In'); -- only kayaks that are in (not out)\nend"

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
const editor = (page: Page) => page.getByTestId('project-page').locator('.tp-editor .cm-content')
const draft = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('stratalab.project-kayaks.v1') ?? '{}')['only-in']?.draft as string)
async function write(page: Page, code: string) {
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  if (code) await page.keyboard.insertText(code)
}
async function openBlank(page: Page) {
  await page.goto('/#project=kayaks&step=only-in')
  await page.getByTestId('level-blank').click()
  await editor(page).waitFor()
}
const slips = (page: Page) => page.getByTestId('slips')
/** the list of completions closed first: it would cover the code */
async function shot(page: Page, name: string) {
  await page.keyboard.press('Escape')
  await page.getByRole('region', { name: 'Your trigger' }).screenshot({ path: `${OUT}/${name}.png` })
}

test('the causes are named after a Check, never while typing', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 950 })
  await openBlank(page)
  await write(page, INSIDE)
  await expect(slips(page)).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(page.getByTestId('project-problem').or(page.getByTestId('project-score'))).toBeVisible()
  await expect(slips(page)).toContainText('EXISTS on line 10 is inside the EXISTS on line 8. Is it a separate question? Then close that bracket before AND.')
  await expect(slips(page)).toContainText('Line 11: AND is applied before OR: which conditions belong together?')
  await shot(page, 'hints-1920-light')
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' ')
  await expect(slips(page)).toHaveCount(0)

  await write(page, 'SELECT 1 FROM inserted i WHERE EXISTS (SELECT kayaks WHERE kayaks.kayak_id = i.kayak_id)')
  await expect(slips(page)).toHaveCount(0)
  await page.getByTestId('stage-now').click()
  await expect(slips(page)).toContainText('FROM is missing before kayaks')

  await write(page, RIGHT)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(page.getByTestId('project-passed')).toBeVisible()
  await expect(slips(page)).toHaveCount(0)
  done()
})

test('Format indents, keeps the words and the cursor, and one undo takes it back', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 950 })
  await openBlank(page)
  await write(page, MESSY)
  await shot(page, 'format-before')
  // the cursor stands after the word status
  await page.keyboard.press('ControlOrMeta+Home')
  for (let i = 0; i < MESSY.indexOf('status') + 6; i++) await page.keyboard.press('ArrowRight')
  await page.getByTestId('project-format').click()
  await expect(editor(page).locator('.cm-line')).not.toHaveCount(2)
  const out = await draft(page)
  expect(out.replace(/\s+/g, '')).toBe(MESSY.replace(/\s+/g, ''))
  await shot(page, 'format-after')
  await page.keyboard.type('X')
  expect(await draft(page)).toContain("k.statusX = 'In'")
  await page.keyboard.press('ControlOrMeta+z')
  await page.keyboard.press('ControlOrMeta+z')
  expect(await draft(page)).toBe(MESSY)
  // a second press changes nothing, and a missing bracket does no harm
  await page.getByTestId('project-format').click()
  await page.getByTestId('project-format').click()
  expect(await draft(page)).toBe(out)
  await write(page, 'SELECT 1 WHERE EXISTS (SELECT 1 FROM kayaks WHERE a = 1 AND b = 2')
  await page.getByTestId('project-format').click()
  await expect.poll(() => draft(page)).toBe('SELECT 1\nWHERE EXISTS (SELECT 1\n  FROM kayaks\n  WHERE a = 1\n    AND b = 2')
  await write(page, '')
  await page.getByTestId('project-format').click()
  await expect(editor(page)).toHaveText('')
  done()
})

for (const [width, height, scheme] of [[1920, 950, 'light'], [1920, 950, 'dark'], [375, 800, 'light'], [375, 800, 'dark']] as const)
  test(`Check yourself beside the outline at ${width} px, ${scheme}`, async ({ page }) => {
    const done = watchErrors(page)
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width, height })
    await openBlank(page)
    const check = page.getByTestId('self-check')
    await expect(check).not.toHaveAttribute('open')
    await check.locator('summary').click()
    await expect(check.locator('li')).toHaveCount(5)
    await write(page, INSIDE)
    await page.keyboard.press('ControlOrMeta+Enter')
    await expect(slips(page)).toBeVisible()
    await shot(page, `selfcheck-${width}-${scheme}`)
    if (width === 375) {
      // what a phone shows: the hints under the code
      await slips(page).evaluate((e) => e.scrollIntoView({ block: 'center' }))
      await page.screenshot({ path: `${OUT}/phone-${scheme}.png` })
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await page.getByTestId('level-lines').click()
    await expect(page.getByTestId('self-check')).toBeVisible()
    done()
  })

test('a failed case with numbers asks to try them in the comparison', async ({ page }) => {
  const done = watchErrors(page)
  const p = tinyLevels()
  const step = p.project.steps.find((s) => s.id === 'loan-1') as unknown as { cases: Record<string, unknown>[] }
  step.cases[0].situation = [{ have: 'bike 2 is broken: `1`', tries: 'a loan of bike 2', rule: 'broken is 0', ok: false }]
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'tip.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) })
  await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
  await page.getByTestId('level-blank').click()
  await write(page, `CREATE OR ALTER TRIGGER trg_loans_insert ON loans
INSTEAD OF INSERT AS
BEGIN
  INSERT INTO loans (bike_id, rider)
  SELECT i.bike_id, i.rider FROM inserted i JOIN bikes b ON b.bike_id = i.bike_id
  WHERE b.broken <= 1;
END`)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(page.getByTestId('border-tip')).toContainText('Put the numbers of case 1a into your own comparison')
  done()
})
