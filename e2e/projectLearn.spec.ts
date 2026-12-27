// The learning helps of the trigger project (#project=kayaks): build the condition, run one case alone, copy it for SQL Server,
// the rounds of a loop, the progress as a file and two tabs on one project.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../src/data/triggerProject/lessons'

const OUT = process.env.PROJECT_OUT ?? 'test-results'
const KEY = 'stratalab.project-kayaks.v1'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
const open = async (page: Page, step: string) => {
  await page.goto(`/#project=kayaks&step=${step}`)
  await expect(page.getByTestId('project-page')).toHaveAttribute('data-step', step)
}
const pick = async (page: Page, at: number, line: number, left: string, op: string, right?: string) => {
  await page.getByTestId(`cond-${at}-${line}-left`).selectOption(left)
  await page.getByTestId(`cond-${at}-${line}-op`).selectOption(op)
  if (right) await page.getByTestId(`cond-${at}-${line}-right`).selectOption(right)
}
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.querySelector('.tp-root')!.scrollWidth - document.querySelector('.tp-root')!.clientWidth)).toBeLessThanOrEqual(1)

test('build the condition, run one case, copy it', async ({ page, context, browserName }) => {
  const done = watchErrors(page)
  // only Chromium lets a test read the clipboard
  const reads = browserName === 'chromium'
  if (reads) await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, 'closed')
  await expect(page.getByTestId('condition-builder')).toHaveCount(0) // not on See
  await page.getByTestId('level-lines').click()
  const box = page.getByTestId('condition-builder')
  await expect(box).toBeVisible()
  await expect(page.getByTestId('cond-check-0')).toHaveCount(0) // closed until asked for
  await page.getByTestId('cond-toggle').click()
  await page.getByTestId('cond-check-0').click()
  await expect(box).toContainText('on every line first')
  await pick(page, 0, 0, 'd.rental_id', '<>', 'r.rental_id')
  await pick(page, 0, 1, 'd.returned_at', 'IS NOT NULL')
  await page.getByTestId('cond-check-0').click()
  await expect(box).toContainText('looks for other rentals')
  await expect(page.getByTestId('cond-code-0')).toHaveCount(0)
  await page.getByTestId('cond-0-0-op').selectOption('=')
  await page.getByTestId('cond-check-0').click()
  await expect(page.getByTestId('cond-code-0')).toContainText('WHERE d.rental_id = r.rental_id')
  await box.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/learn-condition-1440-light.png` })
  await page.reload()
  await expect(page.getByTestId('cond-code-0')).toContainText('NOT EXISTS') // the picks stay
  await page.getByTestId('cond-toggle').click()
  await expect(page.getByTestId('cond-check-0')).toHaveCount(0)

  // ---- one case alone, on the finished code ----
  await page.getByTestId('level-see').click()
  await page.getByTestId('run-row-5c').dblclick()
  const run = page.getByTestId('run-5c')
  await expect(run).toContainText('gives the expected rows', { timeout: 120_000 })
  await expect(run).toContainText('1. Before')
  await expect(run).toContainText('3. After')
  await expect(run).toContainText('SELECT rental_id, hours FROM rentals')

  if (reads) {
    await page.getByTestId('copy-case-5c').click()
    const one = await page.evaluate(() => navigator.clipboard.readText())
    expect(one.replace(/\r/g, '')).toContain('BEGIN TRAN;\nGO\nUPDATE rentals SET hours = hours + 1;')
    await page.getByTestId('copy-all-cases').click()
    const all = await page.evaluate(() => navigator.clipboard.readText())
    expect(all.match(/BEGIN TRAN;/g)).toHaveLength(6)
  }

  // a browser that refuses the clipboard: the text is there to copy by hand
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')) })
  await page.getByTestId('copy-all-cases').click()
  await expect(page.getByTestId('copy-all-cases-manual').getByRole('textbox')).toHaveValue(/Case 5f/)
  done()
})

test('save and load the progress, and two tabs', async ({ page, context }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, 'closed')
  await page.getByTestId('level-blank').click()
  const editor = page.locator('.tp-editor .cm-content')
  await page.locator('.tp-editor').scrollIntoViewIfNeeded()
  await editor.click()
  await page.keyboard.type('-- first tab')

  const second = await context.newPage()
  await open(second, 'status')
  await second.getByTestId('level-blank').click()
  await second.locator('.tp-editor').scrollIntoViewIfNeeded()
  await second.locator('.tp-editor .cm-content').click()
  await second.keyboard.type('-- second tab')
  // the first tab writes after the second: it changes its own step only
  await editor.click()
  await page.keyboard.type(' again')
  const kept = async () => JSON.parse(await page.evaluate((k) => localStorage.getItem(k)!, KEY))
  expect((await kept()).status.draft).toContain('second tab')
  expect((await kept()).closed.draft).toContain('again')
  await second.close()

  // ---- save ----
  await page.getByTestId('export-more').locator('> summary').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('progress-save').click()])
  const file = readFileSync(await download.path(), 'utf8')
  expect(JSON.parse(file).progress.status.draft).toContain('second tab')

  // ---- load: a broken file and another project change nothing ----
  const load = (name: string, body: string) => page.getByTestId('progress-input').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) })
  await load('broken.json', '{')
  await expect(page.getByTestId('progress-error')).toContainText('not JSON')
  await load('other.json', file.replace('"project": "kayaks"', '"project": "other"'))
  await expect(page.getByTestId('progress-error')).toContainText('another project')
  expect((await kept()).closed.draft).toContain('again')

  await page.getByTestId('level-blank').click()
  await editor.click()
  await page.keyboard.press('Control+a')
  await page.keyboard.type('-- thrown away')
  for (let i = 0; i < 2; i++) { // the same file twice gives the same
    await load('mine.json', file)
    await expect(page.getByTestId('progress-confirm')).toContainText('Now here:')
    await page.getByTestId('progress-replace').click()
    await expect(page.getByTestId('progress-loaded')).toContainText('rules passed')
    await page.locator('.tp-editor').scrollIntoViewIfNeeded()
    await expect(editor).toContainText('first tab')
    await expect(editor).not.toContainText('thrown away')
  }
  done()
})

/** River Kayaks' tables with one made-up rule that loops: a short rental is made longer, one hour a round. */
function loopProject() {
  const trigger = `CREATE OR ALTER TRIGGER trg_rentals_longer ON rentals AFTER INSERT AS
BEGIN
  WHILE EXISTS (SELECT 1 FROM rentals WHERE rental_id > 2 AND hours < 3)
    UPDATE rentals SET hours = hours + 1 WHERE rental_id > 2 AND hours < 3;
END`
  const { example, guess, hints, why } = KAYAK_LESSONS.closed!
  return JSON.stringify({
    format: 'quaera-trigger-project', version: 1,
    project: {
      ...KAYAKS, id: 'loop-demo', title: 'Loop demo',
      steps: [{
        id: 'longer', title: 'Three hours at least', rule: 'A rental lasts three hours or more.', tables: ['rentals'], trigger: 'trg_rentals_longer', solution: [trigger],
        cases: [{ id: 'L1', what: 'one hour is asked for', do: "INSERT INTO rentals (kayak_id, customer_id, start_at, hours) VALUES (1, 1, '2026-07-10T10:00:00', 1);", look: 'SELECT rental_id, hours FROM rentals WHERE rental_id > 2', columns: ['rental_id', 'hours'], expect: '3|3' }],
        wrong: [{ id: 'none', why: 'nothing', sql: [trigger] }],
      }],
    },
    lessons: { longer: { example, guess, hints, why, start: trigger, mistake: { wrong: 'none', text: 'No loop.' }, solutionNotes: ['The trigger.', null, null, 'As long as one is short.', 'Add an hour.', null] } },
  })
}

test('the rounds of a loop, in the dark and on a phone', async ({ page }) => {
  const done = watchErrors(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'loop.project.json', mimeType: 'application/json', buffer: Buffer.from(loopProject()) })
  await expect(page.getByTestId('project-page')).toContainText('Loop demo')
  await page.getByTestId('run-case-L1').click()
  await expect(page.getByTestId('loop-round')).toHaveCount(2, { timeout: 120_000 })
  await expect(page.getByTestId('loop-end')).toContainText('after round 2 the condition was false')
  await page.getByTestId('case-loop').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/learn-loop-1440-dark.png` })
  await page.setViewportSize({ width: 375, height: 800 })
  await noSideScroll(page)

  // ---- a phone: the condition and the progress ----
  await page.emulateMedia({ colorScheme: 'light' })
  await open(page, 'twice')
  await page.reload()
  await page.getByTestId('level-blank').click()
  await page.getByTestId('cond-toggle').click()
  await pick(page, 0, 2, 'o.start_hour', '<=', 'i.end_hour')
  await pick(page, 0, 0, 'o.kayak_id', '=', 'i.kayak_id')
  await pick(page, 0, 1, 'o.booking_id', '<>', 'i.booking_id')
  await pick(page, 0, 3, 'o.end_hour', '>', 'i.start_hour')
  await page.getByTestId('cond-check-0').click()
  await expect(page.getByTestId('condition-0')).toContainText('12 <= 12')
  await noSideScroll(page)
  await page.getByTestId('condition-0').evaluate((el) => el.querySelector('ol')!.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: `${OUT}/learn-condition-375-light.png` })

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.getByTestId('progress-input').setInputFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'quaera-trigger-progress', version: 1, project: 'kayaks', savedAt: '2026-12-26T10:00:00Z', progress: {} })) })
  await page.getByTestId('progress-confirm').scrollIntoViewIfNeeded()
  await noSideScroll(page)
  await page.screenshot({ path: `${OUT}/learn-progress-375-dark.png` })
  done()
})

test('the tabs of the steps stay low on a laptop', async ({ page }) => {
  for (const width of [1200, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await open(page, 'closed')
    const tallest = await page.getByTestId('project-steps').locator('a').evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().height)))
    await page.screenshot({ path: `${OUT}/learn-tabs-${width}.png` })
    expect(tallest, `tallest tab at ${width}`).toBeLessThanOrEqual(90)
    await page.getByTestId('level-blank').click()
    await expect(page.getByRole('button', { name: 'Tables', exact: true })).toBeVisible()
  }
})
