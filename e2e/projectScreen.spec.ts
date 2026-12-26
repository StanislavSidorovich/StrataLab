// Writing in one screen (project.css): with a trigger of 18 lines, the levels, the code, the tiles and Check stand in a window of
// 1920×950 without scrolling; on a laptop only the code scrolls. Nothing sticky lies over another sticky row.
import { expect, test, type Page } from '@playwright/test'
import { longLevels } from '../tests/helpers/longLevels'

const open = async (page: Page) => {
  // measured right after a press on the map: no glide on the way there
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'long.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(longLevels())) })
  await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
}
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
const box = (page: Page, selector: string) => page.locator(selector).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom } })
const code = (page: Page) => page.locator('.tp-codecard .tp-desk-main').evaluate((e) => ({ more: e.scrollHeight - e.clientHeight }))

test('1920×950: levels, the whole code, the tiles and Check in one screen on every level', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 950 })
  await open(page)
  for (const level of ['tiles', 'type', 'lines', 'blank']) {
    await page.getByTestId('project-levels').getByTestId(`level-${level}`).click()
    await page.getByTestId('stage-5').click()
    // under Lab's own bar (58px; with its notice about storage more): the map and the row of levels, then the code
    await expect.poll(async () => (await box(page, '.tp-codecard .tp-desk-main')).top - (await box(page, '.tp-root')).top, { message: `${level}: the code starts high`, timeout: 5000 }).toBeLessThanOrEqual(102)
    expect((await box(page, '[data-testid=project-check]')).bottom, `${level}: Check`).toBeLessThanOrEqual(950)
    expect((await code(page)).more, `${level}: all of the code`).toBeLessThanOrEqual(1)
    const [map, head] = [await box(page, '.tp-map'), await box(page, '.tp-code-head')]
    expect(head.top, `${level}: the levels under the map`).toBeGreaterThanOrEqual(map.bottom - 1)
    await page.screenshot({ path: `${process.env.PROJECT_OUT ?? 'test-results'}/screen-${level}-1920.png` })
  }
  await page.getByTestId('level-tiles').click()
  await expect(page.getByTestId('level-tiles').last()).toBeInViewport()
  const rows = await page.locator('.tp-code-line').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().height))
  expect(Math.max(...rows), 'a blank does not push a line apart').toBeLessThanOrEqual(25)
  done()
})

test('a laptop, 1366×650: only the code scrolls, Check says what failed, the levels and the tiles stay', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 650 })
  await open(page)
  await page.getByTestId('level-tiles').click()
  await page.getByTestId('stage-5').click()
  expect((await code(page)).more, 'the code is longer than its box').toBeGreaterThan(0)
  const check = page.getByTestId('project-check')
  await expect(check).toBeInViewport()
  const was = await box(page, '.tp-code-head')
  await page.locator('.tp-codecard .tp-desk-main').evaluate((e) => e.scrollTo(0, e.scrollHeight))
  expect(await box(page, '.tp-code-head')).toEqual(was)
  await check.click()
  await expect(page.getByTestId('check-short')).toContainText('are still empty')
  await expect(check).toBeInViewport()
  await page.getByTestId('check-short').getByRole('button', { name: 'Stage 6' }).click()
  await expect(page.getByTestId('project-problem')).toBeInViewport()
  done()
})

test('under Check comes the result; a hint stands in the row of its blank; the tables of Tiles are under the tiles', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1920, height: 950 })
  await open(page)
  await page.getByTestId('level-tiles').click()
  await page.getByTestId('stage-5').click()
  await expect(page.getByTestId('project-side')).toContainText('Tables of this rule')
  const [bank, tables] = [await box(page, '.tp-bank'), await box(page, '.tp-desk-side .tp-side-tables')]
  expect(tables.top, 'under the tiles').toBeGreaterThanOrEqual(bank.bottom - 1)
  expect(await page.locator('.tp-desk-side .tp-side-tables').evaluate((e) => e.scrollHeight - e.clientHeight), 'whole, while there is room').toBeLessThanOrEqual(1)
  const inRow = () => page.locator('.tp-code-line').filter({ has: page.locator('[data-blank="1"]') }).evaluate((row) => {
    const [blank, button] = [row.querySelector('[data-blank="1"]')!.getBoundingClientRect(), row.querySelector('.tp-hint-btn')!.getBoundingClientRect()]
    const apart = (button.top + button.bottom - blank.top - blank.bottom) / 2
    return { right: button.left >= blank.right - 1, level: Math.abs(apart) <= 8, near: apart >= -8 && apart <= 40 }
  })
  const overBlanks = () => page.locator('.tp-code').evaluate((code) => {
    const rects = (s: string) => [...code.querySelectorAll(s)].map((e) => e.getBoundingClientRect())
    return rects('.tp-blank-hint, .tp-hint-btn').filter((h) => rects('[data-blank]').some((b) => h.left < b.right - 1 && h.right > b.left + 1 && h.top < b.bottom - 1 && h.bottom > b.top + 1)).length
  })
  expect(await inRow()).toMatchObject({ right: true, level: true })
  // the keyboard: the button of a blank is the next stop after it
  await page.locator('[data-blank="1"]').focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Blank 1: hint' })).toBeFocused()
  await page.getByTestId('hints-1').getByRole('button').click()
  const opened = page.getByTestId('hint-text-1').locator('.tp-blank-hint')
  await expect(opened).toContainText('When the trigger runs.')
  const row = await box(page, '.tp-code-line:has([data-blank="1"]) .tp-code-t')
  expect((await opened.boundingBox())!.y, 'beside its row while there is room').toBeLessThan(row.bottom)
  expect(await inRow()).toMatchObject({ right: true, level: true })
  expect(await overBlanks()).toBe(0)
  await expect(page.getByRole('list', { name: 'Hints for the blanks' })).toHaveCount(0)
  await page.setViewportSize({ width: 1366, height: 800 })
  expect(await inRow()).toMatchObject({ right: true, level: true })
  expect(await overBlanks()).toBe(0)
  await page.setViewportSize({ width: 1920, height: 950 })
  // Check and the start of its result in the window together, on every level
  for (const level of ['tiles', 'type', 'lines', 'blank']) {
    await page.getByTestId('project-levels').getByTestId(`level-${level}`).click()
    await page.getByTestId('stage-5').click()
    const check = await box(page, '[data-testid=project-check]')
    expect((await box(page, '[data-testid=project-stage6]')).top - check.bottom, `${level}: the result right under Check`).toBeLessThanOrEqual(24)
    await page.getByTestId('project-check').click()
    await expect(page.getByTestId('project-verdict').locator('b').first(), level).toBeInViewport()
    await expect(page.getByTestId('project-check'), level).toBeInViewport()
  }
  await page.getByTestId('level-tiles').click()
  expect((await box(page, '.tp-desk-side .tp-side-tables')).top).toBeGreaterThan(0)
  expect((await page.locator('.tp-desk-side .tp-side-tables').boundingBox())!.x, 'the tables right of the code').toBeGreaterThanOrEqual((await page.locator('.tp-codecard .tp-desk-main').boundingBox())!.width)
  // where the code fills the window, it gives up some height once there is a result
  await page.setViewportSize({ width: 1920, height: 720 })
  await page.getByTestId('stage-5').click()
  await page.getByTestId('project-check').click()
  await expect(page.getByTestId('project-check')).toBeInViewport()
  await expect(page.getByTestId('project-problem').locator('b')).toBeInViewport()
  // on a phone: the button stays in its row, the text goes under it, nothing is wider than the screen
  await page.setViewportSize({ width: 375, height: 800 })
  // a field that fills its row sends the button to the next one
  expect(await inRow()).toMatchObject({ near: true })
  const [line, text] = [await box(page, '.tp-code-line:has([data-blank="1"]) .tp-code-t'), await box(page, '[data-testid=hint-text-1] .tp-blank-hint')]
  expect(text.top).toBeGreaterThanOrEqual(line.bottom - 1)
  expect(await overBlanks()).toBe(0)
  for (const level of ['tiles', 'lines']) {
    await page.getByTestId('project-levels').getByTestId(`level-${level}`).click()
    await page.getByTestId('project-check').click()
    const check = await box(page, '[data-testid=project-check]')
    const between = await box(page, '[data-testid=project-stage6]')
    expect(between.top - check.bottom, `${level}: nothing between on a phone`).toBeLessThanOrEqual(90)
  }
  expect(await page.getByTestId('project-page').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  // Blank: the hints and the solution come after the result
  await page.setViewportSize({ width: 1920, height: 950 })
  await page.getByTestId('level-blank').click()
  await page.getByTestId('project-hint').click()
  expect((await box(page, '[data-testid=project-hints]')).top).toBeGreaterThanOrEqual((await box(page, '[data-testid=project-stage6]')).bottom - 1)
  done()
})

test('Lines: a command over several lines is one field; what was typed line by line is in it', async ({ page }) => {
  const done = watchErrors(page)
  const project = longLevels()
  const lesson = project.lessons['loan-1']
  // the file as it was before: every line a field of its own
  const old = structuredClone(project) as unknown as { lessons: Record<string, { continues?: number[]; solutionNotes: (string | null)[] }> }
  delete old.lessons['loan-1'].continues
  for (const n of lesson.continues) old.lessons['loan-1'].solutionNotes[n - 1] = 'Goes on.'
  const load = (bundle: object) => page.getByTestId('project-file-input').setInputFiles({ name: 'long.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bundle)) })
  await page.setViewportSize({ width: 1920, height: 950 })
  await page.goto('/#project=file')
  await load(old)
  await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
  await page.getByTestId('level-lines').click()
  const field = (n: number) => page.getByTestId('level-board').locator(`[data-blank="${n}"]`)
  await field(4).fill('INSERT INTO loans')
  await field(5).fill('(bike_id,')
  await field(6).fill('rider)')
  const before = await page.locator('.tp-lines textarea').count()
  await load(project)
  await expect(page.locator('.tp-lines textarea')).toHaveCount(before - 4)
  await page.getByTestId('level-lines').click()
  await expect(field(4)).toHaveValue('INSERT INTO loans\n(bike_id,\nrider)')
  // a given line keeps its own text below a field of several lines
  await expect(page.locator('.tp-line-given').last()).toHaveText('END')
  await field(4).press('End')
  await page.keyboard.press('Enter')
  await expect(field(4)).toBeFocused()
  await page.reload()
  await page.getByTestId('level-lines').click()
  await expect(field(4)).toHaveValue(/rider\)/)
  done()
})

for (const width of [1920, 1366, 375])
  test(`scrolled through the card, the row of levels lies over neither the header nor the map: ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1920 ? 950 : 650 })
    await open(page)
    await page.getByTestId('level-blank').click()
    const root = page.getByTestId('project-page')
    const row = width > 1000 ? '.tp-code-head' : '.tp-levels-row'
    const card = await page.locator('.tp-codecard').evaluate((e) => { const r = e.closest('.tp-root')!; return r.scrollTop + e.getBoundingClientRect().top - r.getBoundingClientRect().top })
    for (const by of [-200, -40, 0, 60, 200]) {
      await root.evaluate((e, y) => e.scrollTo(0, y), card + by)
      const at = await box(page, row)
      for (const above of width > 1000 ? ['.tp-map'] : ['.mk-top']) {
        const a = await box(page, `[data-testid=project-page] ${above}`)
        if (at.top < a.bottom - 1 && at.bottom > a.top + 1) throw new Error(`${width}: at ${by} the row lies over ${above} (${at.top} < ${a.bottom})`)
      }
    }
    expect(await root.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  })
