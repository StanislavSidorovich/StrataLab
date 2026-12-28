// The data of a step as tables (the default) or time lines, and the cases in words as one table (src/ui/project/Timeline.tsx), on
// the invented bike stand with a table of visits added.
import { expect, test, type Page } from '@playwright/test'
import { TINY_TRIGGER, tinyProject } from '../tests/helpers/tinyProject'

/** 21 visits: 1 is open, 2 has no start, 3 ran over midnight of nothing and has a status too long for its column, the rest are over. */
const VISITS = Array.from({ length: 21 }, (_, i) => {
  const n = i + 1
  const at = (m: number) => `'2026-01-05 ${String(9 + (i % 10)).padStart(2, '0')}:${String(m).padStart(2, '0')}'`
  if (n === 1) return `(1, 'Open', ${at(0)}, ${at(5)}, NULL)`
  if (n === 2) return `(2, 'Planned', ${at(0)}, NULL, NULL)`
  if (n === 3) return `(3, 'Waiting_for_somebody_to_come_back_with_the_key', NULL, ${at(5)}, ${at(40)})`
  return `(${n}, 'Done', ${at(0)}, ${at(5)}, ${at(40)})`
}).join(', ')

function project(title?: string) {
  const file = tinyProject() as unknown as { project: { setup: string; steps: Record<string, unknown>[] }; lessons: Record<string, { guess: { rows: Record<string, unknown>[] } }> }
  file.project.setup += `\nCREATE TABLE visits (visit_id INT PRIMARY KEY, status VARCHAR(60), plan_at DATETIME, started DATETIME, ended DATETIME);\nINSERT INTO visits VALUES ${VISITS};`
  const step = file.project.steps[0] as { title: string; timeline: object; cases: Record<string, unknown>[] }
  if (title) step.title = title
  step.timeline = { table: 'visits', id: 'visit_id', name: 'Visit', start: 'started', end: 'ended', status: 'status', plan: 'plan_at', open: 'Open' }
  const row = (ref: string, ok: boolean) => ({ ref, time: '2026-01-05 09:01', have: `Visit ${ref}: [[open]]`, tries: 'A loan', rule: 'the bike works', ok })
  step.cases[0].situation = [row('1', true), row('2', false)]
  step.cases.push({ ...step.cases[0], id: '1b', what: 'a case with no words', situation: undefined })
  const rows = file.lessons['loan-1'].guess.rows
  rows[0].ref = '1'
  rows[1].ref = '2'
  return file
}

async function open(page: Page, file: object) {
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'tables.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await page.getByTestId('project-steps').getByRole('link').first().click()
}

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, scheme] of [[1920, 950, 'light'], [375, 800, 'dark']] as const)
  test(`tables by default, time lines by the switch, one choice for the page and kept: ${width} px`, async ({ page }) => {
    const done = watchErrors(page)
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width, height })
    await open(page, project())
    const place = page.locator('.tp-place')
    const guess = page.getByTestId('project-guess')
    await guess.locator('.tp-quizfold > summary').click()
    // a phone reads the rows at the first press
    if (width < 768) await page.getByTestId('timeline-show').first().click()
    await expect(place.getByTestId('day-table').locator('tbody tr')).toHaveCount(21)
    await expect(place.locator('tr[data-ref="1"]')).toContainText('still going on')
    await expect(place.locator('tr[data-ref="2"] .tp-null')).toHaveCount(2)
    await expect(place.locator('tr[data-ref="3"] .tp-null')).toHaveCount(1)
    await expect(guess.getByTestId('day-table').locator('tbody tr')).toHaveCount(2)
    await expect(page.getByTestId('timeline')).toHaveCount(0)
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    await guess.getByTestId('view-timeline').click()
    await expect(place.getByTestId('timeline')).toBeVisible()
    await expect(guess.getByTestId('timeline-strip')).toHaveCount(2)
    // a case draws its moments only while it is open
    await expect(page.getByTestId('case-1a').getByTestId('timeline-strip')).toHaveCount(0)
    await page.getByTestId('case-open-1a').click()
    await expect(page.getByTestId('case-1a').getByTestId('timeline-strip')).toHaveCount(2)
    await expect(page.getByTestId('day-table')).toHaveCount(0)
    await page.reload()
    await page.getByTestId('project-steps').getByRole('link').first().click()
    await expect(guess.getByTestId('view-timeline')).toHaveAttribute('aria-pressed', 'true')
    await guess.locator('.tp-quizfold > summary').click() // not answered, so folded again after the reload
    await guess.getByTestId('view-table').click()

    await page.locator('[data-testid^="data-"]:visible').first().click()
    if (width < 768) await page.getByTestId('data-panel').getByTestId('timeline-show').or(page.getByTestId('data-panel').getByTestId('day-table')).first().click()
    await expect(page.getByTestId('data-panel').getByTestId('day-table')).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    done()
  })

test('the time line of stage 2 opens in the place of its table: same box, the descriptions and the page stay', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 950 })
  await open(page, project())
  const place = page.locator('.tp-place')
  await expect(place.getByTestId('day-table').locator('tbody tr')).toHaveCount(21)
  const look = () => page.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
    const [cards, fill, rows] = [box('.tp-place .tp-tables-box'), box('.tp-place-fill'), box('.tp-place-rows')]
    return { cardsX: cards.x, cardsY: cards.y, cardsW: cards.width, beside: rows.x >= cards.right, fillW: fill.width, fillH: fill.height, stage2: box('.tp-place').height, top: document.querySelector('.tp-root')!.scrollTop }
  })
  const before = await look()
  expect(before.beside).toBe(true)
  await place.getByTestId('view-timeline').click()
  const timeline = place.getByTestId('timeline')
  await expect(timeline).toBeVisible()
  const after = await look()
  expect(after.beside).toBe(true)
  expect([after.cardsX, after.cardsY, after.cardsW, after.fillW]).toEqual([before.cardsX, before.cardsY, before.cardsW, before.fillW])
  expect(Math.abs(after.fillH - before.fillH)).toBeLessThan(2)
  // the card of stage 2 keeps its height and the page its place; below, the cases draw their rows as time lines too
  expect([after.stage2, after.top]).toEqual([before.stage2, before.top])
  // what does not fit scrolls inside the box
  expect(await place.locator('.tp-over').evaluate((e) => getComputedStyle(e).overflowY)).toBe('auto')
  done()
})

for (const [width, height] of [[1366, 768], [375, 800]] as const)
  test(`the time line takes the table's box with low rows: ${width} px`, async ({ page }) => {
    const done = watchErrors(page)
    await page.setViewportSize({ width, height })
    await open(page, project())
    const place = page.locator('.tp-place')
    if (width < 768) await page.getByTestId('timeline-show').first().click()
    await expect(place.getByTestId('day-table').locator('tbody tr')).toHaveCount(21)
    const fill = () => place.locator('.tp-place-fill').evaluate((e) => [(e as HTMLElement).offsetWidth, (e as HTMLElement).offsetHeight, (e as HTMLElement).offsetTop])
    const before = await fill()
    await place.getByTestId('view-timeline').click()
    await expect(place.getByTestId('timeline')).toBeVisible()
    expect(await fill()).toEqual(before)
    // a row: its bar and one line of words, the name beside them
    const rows = await place.locator('.tp-tl-row[data-ref]').evaluateAll((all) => all.map((e) => (e as HTMLElement).offsetHeight))
    expect(rows).toHaveLength(21)
    expect(Math.max(...rows)).toBeLessThanOrEqual(44)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    done()
  })

test('the cases are one table: a press opens a case, a failed one opens by itself', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 950 })
  await open(page, project())
  const table = page.getByTestId('case-table')
  await expect(table.getByTestId('situation')).toHaveCount(2)
  await expect(page.getByTestId('case-1b')).toContainText('a case with no words')
  await expect(page.getByTestId('case-detail-1a')).toHaveCount(0)
  await page.getByTestId('case-open-1a').press('Enter')
  await expect(page.getByTestId('case-detail-1a')).toContainText('INSERT INTO loans')
  await expect(page.getByTestId('case-detail-1a')).toContainText('Expected')
  await page.getByTestId('case-open-1a').click()
  await expect(page.getByTestId('case-detail-1a')).toHaveCount(0)

  await page.getByTestId('level-blank').click()
  await page.locator('[data-stage="5"] .cm-content').fill(TINY_TRIGGER.replace(' WHERE b.broken = 0', ''))
  await page.getByTestId('project-check').click()
  await expect(page.getByTestId('case-1a')).toHaveAttribute('data-result', 'fail')
  await expect(page.getByTestId('case-detail-1a')).toContainText('Got')
  await expect(page.getByTestId('case-1a')).toContainText('FAIL')
  done()
})

test('the words of the tables follow the language of the step', async ({ page }) => {
  await open(page, project('Сломанный велосипед остаётся'))
  await expect(page.locator('.tp-place thead')).toContainText('Закончен')
  await expect(page.locator('.tp-place tr[data-ref="2"]')).toContainText('не записано')
  await expect(page.getByTestId('case-table').locator('thead')).toContainText('Уже в базе')
})

test('with no storage the switch still works', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.startsWith('stratalab.project-panel')) throw new Error('blocked')
      set.call(this, key, value)
    }
  })
  await open(page, project())
  await page.locator('.tp-place').getByTestId('view-timeline').click()
  await expect(page.locator('.tp-place').getByTestId('timeline')).toBeVisible()
})

test('a file without these fields keeps its cards', async ({ page }) => {
  await open(page, tinyProject())
  await expect(page.locator('.tp-cases .tp-case')).toHaveCount(1)
  await expect(page.getByTestId('case-table')).toHaveCount(0)
  await expect(page.getByTestId('view-switch')).toHaveCount(0)
})
