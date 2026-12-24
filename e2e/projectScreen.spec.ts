// Writing in one screen (project.css): with a trigger of 18 lines, the levels, the code, the tiles and Check stand in a window of
// 1920×950 without scrolling; on a laptop only the code scrolls. Nothing sticky lies over another sticky row.
import { expect, test, type Page } from '@playwright/test'
import { longLevels } from '../tests/helpers/longLevels'

const open = async (page: Page) => {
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
    await page.getByTestId(`level-${level}`).click()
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
