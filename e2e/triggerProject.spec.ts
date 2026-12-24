// The trigger project "River Kayaks" (`#project=kayaks`, src/ui/project/ProjectPage.tsx), step 1 from an empty editor to the
// downloaded file and a walk through all six steps, on the production build. Also: the user's own `rentals` table is not touched, the page works without
// localStorage, and the menu opens it. Fails on any console error. PROJECT_OUT=<folder> keeps the file and the pictures.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../src/data/triggerProject/lessons'
import { TINY_SCRIPT, TINY_TRIGGER, tinyProject } from '../tests/helpers/tinyProject'

const OUT = process.env.PROJECT_OUT ?? 'test-results'
const RIGHT = `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals
INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code)
  SELECT i.kayak_id, i.customer_id, i.start_at, i.hours, i.voucher_code
  FROM inserted i
  JOIN kayaks k ON k.kayak_id = i.kayak_id
  WHERE k.status = 'In'; -- my own comment
END`
const ROLLBACK = `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals AFTER INSERT AS
BEGIN
  IF EXISTS (SELECT 1 FROM inserted i JOIN kayaks k ON k.kayak_id = i.kayak_id WHERE k.status <> 'In') ROLLBACK;
END`

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

async function write(page: Page, code: string) {
  // the editor is made when it comes into view
  await page.getByRole('region', { name: 'Your trigger' }).evaluate((e) => e.scrollIntoView())
  const editor = page.getByTestId('project-page').locator('.cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  if (code) await page.keyboard.insertText(code)
  await page.keyboard.press('Escape')
}
const check = (page: Page) => page.getByTestId('project-check').click()
const results = (page: Page) => page.getByTestId('project-cases').locator('li.tp-case').evaluateAll((l) => l.map((e) => e.getAttribute('data-result')))

test('step 1: empty, blanks, a syntax error, ROLLBACK, the right answer, reload, download', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1500, height: 900 })
  await page.goto('/#project=kayaks')
  await expect(page.getByTestId('project-page')).toHaveAttribute('data-step', 'only-in')
  await expect(page).toHaveURL(/#project=kayaks&step=only-in$/)
  await expect(page.getByRole('dialog')).toHaveCount(0) // no welcome over a link to a page
  await expect(page.getByTestId('project-steps').locator('[data-soon]')).toHaveCount(0)

  // the skeleton as it is
  await check(page)
  await expect(page.getByTestId('project-problem')).toHaveAttribute('data-kind', 'blank')
  await write(page, '')
  await check(page)
  await expect(page.getByTestId('project-problem')).toHaveAttribute('data-kind', 'empty')

  // a typo is one message, not a row of FAILs
  await write(page, RIGHT.replace('FROM inserted', 'FORM inserted'))
  await check(page)
  await expect(page.getByTestId('project-problem')).toHaveAttribute('data-kind', 'error')
  await expect(page.getByTestId('project-problem')).toContainText('line 7')
  expect(await results(page)).toEqual([null, null, null, null])

  await write(page, ROLLBACK)
  await check(page)
  await expect(page.getByTestId('project-score')).toContainText('2 of 4 cases pass')
  expect(await results(page)).toEqual(['pass', 'fail', 'fail', 'pass'])
  await expect(page.getByTestId('case-1c')).toContainText('no rows')
  await expect(page.getByTestId('project-why')).toHaveCount(0)
  await page.screenshot({ path: `${OUT}/project-fail.png` })

  // a double click is one Check
  await write(page, RIGHT)
  await expect(page.getByTestId('project-stale')).toBeVisible()
  await page.getByTestId('project-check').dblclick()
  await expect(page.getByTestId('project-passed')).toContainText('4 of 4 cases pass')
  expect(await results(page)).toEqual(['pass', 'pass', 'pass', 'pass'])
  const passedCase = page.getByTestId('case-1c')
  await expect(passedCase.getByRole('table', { name: 'Got in case 1c' })).toHaveCount(0)
  await passedCase.getByText('Got, and triggers that fired').click()
  await expect(passedCase.locator('.tp-got')).toContainText('Got')
  await expect(passedCase.getByTestId('trigger-trace')).toContainText('inserted 4 rows')
  await expect(page.getByTestId('project-why')).toBeVisible()
  await page.screenshot({ path: `${OUT}/project-pass.png` })

  await page.reload()
  await expect(page.getByTestId('project-steps').locator('[data-done="own"]')).toHaveCount(1)
  await page.getByTestId('stage-5').click() // the editor is made when it comes near the screen
  await expect(page.getByTestId('project-page').locator('.cm-content')).toContainText('my own comment')
  await expect(page.getByTestId('project-file')).toContainText('trg_rentals_insert')

  const dl = page.waitForEvent('download')
  await page.getByTestId('project-download').click()
  const file = await dl
  expect(file.suggestedFilename()).toBe('river_kayaks.sql')
  await file.saveAs(`${OUT}/river_kayaks.sql`)
  const text = readFileSync(`${OUT}/river_kayaks.sql`, 'utf8')
  expect(text).toContain('my own comment')
  expect(text).toContain('as of step 1 (my own)')
  done()
})

test('example, Guess first, hints and the solution, marked in the file', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/#project=kayaks&step=only-in')
  await page.getByTestId('example-run').click()
  await expect(page.getByTestId('example-result')).toContainText('Mia')
  await expect(page.getByTestId('example-result')).not.toContainText('Leo6')
  const guess = page.getByTestId('project-guess')
  await guess.getByRole('checkbox').first().check()
  await page.getByTestId('guess-answer').click()
  await expect(guess).toContainText('3 of 4 right')
  for (let i = 0; i < 3; i++) await page.getByTestId('project-hint').click()
  await expect(page.getByTestId('project-hints').locator('li')).toHaveCount(3)
  await page.getByTestId('project-solution-show').click()
  await page.getByRole('button', { name: 'Put it in the editor' }).click()
  await check(page)
  await expect(page.getByTestId('project-passed')).toBeVisible()
  await expect(page.getByTestId('project-file')).toContainText('the solution')
  // the next step, and an address that is none
  await page.getByTestId('project-steps').locator('a').nth(1).click()
  await expect(page.getByTestId('project-page')).toHaveAttribute('data-step', 'voucher')
  await page.goto('/#project=kayaks&step=nothing')
  // without a known step the page opens where the student left off: step 1 is passed
  await expect(page.getByTestId('project-page')).toHaveAttribute('data-step', 'voucher')
  done()
})

test('all six steps: the typical mistake fails, the solution passes, progress survives a reload, 1366 and 390 px', async ({ page }) => {
  test.setTimeout(300_000)
  const done = watchErrors(page)
  const root = page.getByTestId('project-page')
  const fits = async (name: string) => expect(await root.evaluate((e) => Math.max(e.scrollWidth - e.clientWidth, document.documentElement.scrollWidth - window.innerWidth)), `${name}: sideways scroll`).toBeLessThanOrEqual(0)
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/#project=kayaks')
  for (const [i, step] of KAYAKS.steps.entries()) {
    const lesson = KAYAK_LESSONS[step.id]!
    await expect(root).toHaveAttribute('data-step', step.id)
    await page.getByTestId('example-run').click()
    await expect(page.getByTestId('example-result')).toBeVisible({ timeout: 60_000 })
    const boxes = page.getByTestId('project-guess').getByRole('checkbox')
    for (const [j, r] of lesson.guess.rows.entries()) if (r.yes) await boxes.nth(j).check()
    await page.getByTestId('guess-answer').click()
    await expect(page.getByTestId('project-guess')).toContainText(`${lesson.guess.rows.length} of ${lesson.guess.rows.length} right`)

    const wrong = step.wrong.find((w) => w.id === lesson.mistake.wrong)!
    await write(page, wrong.sql[wrong.sql.length - 1])
    await check(page)
    await expect(page.getByTestId('project-score').or(page.getByTestId('project-problem')), `${step.id}: the mistake`).toBeVisible({ timeout: 60_000 })
    await expect(page.getByTestId('project-passed')).toHaveCount(0)
    await expect(page.getByTestId('project-why')).toHaveCount(0)

    await write(page, step.solution[step.solution.length - 1])
    await check(page)
    await expect(page.getByTestId('project-passed'), `${step.id}: the solution`).toBeVisible({ timeout: 60_000 })
    if (i) await expect(page.getByTestId('project-earlier').locator('> summary')).toContainText(/(\d+) of \1 cases still pass/)
    await expect(page.getByTestId('project-why')).toContainText(lesson.mistake.text.replace(/`/g, ''))
    for (let h = 0; h < 3; h++) await page.getByTestId('project-hint').click()

    for (const [width, height] of [[1366, 3200], [390, 6400]]) {
      await page.setViewportSize({ width, height })
      await fits(`${step.id} ${width}`)
      // with every fold open, so that Got of the passed cases is measured too
      await page.getByTestId('project-cases').locator('details').evaluateAll((l) => l.forEach((d) => ((d as HTMLDetailsElement).open = true)))
      const cut = await page.getByTestId('project-cases').locator('.tp-rows').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth).map((e) => [e.scrollWidth, e.clientWidth, e.textContent]))
      expect(cut, `${step.id} ${width}: case tables cut off`).toEqual([])
      await page.getByTestId('project-cases').locator('details').evaluateAll((l) => l.forEach((d) => ((d as HTMLDetailsElement).open = false)))
      await root.evaluate((e) => e.scrollTo(0, 0))
      await page.screenshot({ path: `${OUT}/step${i + 1}-${width}.png` })
    }
    await page.setViewportSize({ width: 1366, height: 900 })
    const next = KAYAKS.steps[i + 1]
    if (next) await page.getByTestId('project-why').getByRole('link', { name: `Next: ${next.title}` }).click()
  }
  await page.reload()
  await expect(page.getByTestId('project-steps').locator('[data-done="own"]')).toHaveCount(6)
  await expect(page.getByTestId('project-file')).toContainText('trg_rentals_status')
  await expect(page.getByTestId('project-guess')).toContainText('right')
  done()
})

test('the user\'s own rentals table stays as it is; the menu opens the page, closing goes back to the workbench', async ({ page }) => {
  const done = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.setViewportSize({ width: 1500, height: 900 })
  await page.goto('/#practice=exam')
  await page.goto('/')
  const run = async (sql: string) => {
    const editor = page.locator('.work-centre .cm-content')
    await editor.click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(sql)
    await page.keyboard.press('Escape')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('ControlOrMeta+Enter')
  }
  await expect(page.locator('[data-menu-button="Projects"]')).toBeEnabled()
  await run("CREATE OR REPLACE TABLE rentals AS SELECT 'my own row' AS mine;")
  await expect(page.locator('body')).toContainText('rentals')
  await page.locator('[data-menu-button="Projects"]').click()
  await page.getByRole('menuitem', { name: /Trigger project: River Kayaks/ }).click()
  await write(page, RIGHT)
  await check(page)
  await expect(page.getByTestId('project-passed')).toBeVisible()
  await page.getByRole('button', { name: 'Close this page' }).click()
  await expect(page.getByTestId('project-page')).toHaveCount(0)
  await run('SELECT mine, count(*) AS n FROM rentals GROUP BY mine;')
  await expect(page.locator('.work-centre')).toContainText('my own row')
  done()
})

test('without localStorage the page works and says that nothing is kept', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('denied', 'SecurityError') } })
  })
  await page.goto('/#project=kayaks')
  await expect(page.getByTestId('project-unsaved')).toBeVisible()
  await write(page, RIGHT)
  await check(page)
  await expect(page.getByTestId('project-passed')).toBeVisible()
})

for (const theme of ['light', 'dark'] as const)
  test(`looks, ${theme}: 1500 px and 375 px, nothing wider than the screen`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('stratalab.theme', t), theme)
    const root = page.getByTestId('project-page')
    const shot = async (name: string) => {
      expect(await root.evaluate((e) => e.scrollWidth - e.clientWidth), `${name}: sideways scroll`).toBeLessThanOrEqual(0)
      await page.screenshot({ path: `${OUT}/project-${name}-${theme}.png` })
    }
    await page.setViewportSize({ width: 1500, height: 900 })
    await page.goto('/#project=kayaks')
    await expect(root).toBeVisible()
    await shot('1500-start')
    await write(page, ROLLBACK)
    await check(page)
    await expect(page.getByTestId('project-score')).toBeVisible()
    await root.evaluate((e) => e.scrollTo(0, 0))
    await shot('1500-checked')
    await page.setViewportSize({ width: 375, height: 812 })
    await shot('375-top')
    await page.getByTestId('project-cases').evaluate((e) => e.scrollIntoView())
    await shot('375-cases')
    await page.getByTestId('project-check').evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await shot('375-editor')
    await page.getByTestId('project-guess').evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await shot('375-guess')
  })

test('a project of the user\'s own: refused file, open, solve, reload, close, open again by drop', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1500, height: 900 })
  await page.goto('/#project=file')
  await expect(page.getByTestId('project-none')).toContainText('Nothing is uploaded')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const pick = (name: string, body: string) => page.getByTestId('project-file-input').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) })
  await pick('bad.project.json', '{"format":"quaera-trigger-project","version":1}')
  await expect(page.getByTestId('project-file-errors')).toContainText('project should be an object')

  const body = JSON.stringify(tinyProject())
  await pick('bikes.project.json', body)
  await expect(page).toHaveURL(/#project=file&step=loan-1$/)
  await expect(page.getByTestId('project-page').getByRole('heading', { level: 1 })).toContainText('Bike Stand')
  await expect(page.getByTestId('project-theory')).toContainText('holds the new rows')
  await page.getByTestId('project-quiz').getByRole('radio').first().check()
  await expect(page.getByTestId('project-quiz')).toContainText('Right.')

  await write(page, TINY_TRIGGER)
  await check(page)
  await expect(page.getByTestId('project-passed')).toContainText('1 of 1 cases pass')
  await expect(page.getByTestId('project-why')).toContainText('Check against a parent row')
  for (let i = 0; i < 3; i++) await page.getByTestId('project-hint').click()
  await page.getByTestId('project-solution-show').click()
  await expect(page.getByTestId('project-solution')).toContainText('Only good bikes.')

  await page.reload()
  await expect(page.getByTestId('project-steps').locator('[data-done="own"]')).toHaveCount(1)
  await expect(page.getByTestId('project-quiz')).toContainText('Right.')
  await expect(page.getByTestId('project-hints').locator('li')).toHaveCount(3)

  // the script step: a refused statement passes its case
  await page.getByRole('link', { name: /One dock per bike/ }).first().click()
  await write(page, TINY_SCRIPT)
  await check(page)
  await expect(page.getByTestId('project-passed')).toContainText('3 of 3 cases pass')

  await page.getByTestId('project-forget').click()
  await expect(page.getByTestId('project-none')).toBeVisible()
  expect(await page.evaluate(() => [localStorage.getItem('stratalab.project-file.v1'), localStorage.getItem('stratalab.project-kayaks.v1')])).toEqual([null, null])

  // the same file again, dropped on the page: the progress is there, and it is not taken for a table
  const data = await page.evaluateHandle((text) => {
    const d = new DataTransfer()
    d.items.add(new File([text], 'bikes.project.json', { type: 'application/json' }))
    return d
  }, body)
  await page.getByTestId('project-page').dispatchEvent('drop', { dataTransfer: data })
  await expect(page.getByTestId('project-steps').locator('[data-done="own"]')).toHaveCount(2)
  done()
})
