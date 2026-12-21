// The lesson start page (`#lesson=sql`, v0.97.2): two paths. Ready lessons on Lab's own data are cards that open a plan with one click;
// a pack file offers "Build a quiz" right after it loads, and says phones answer A-D only. Edge cases: an empty or invalid pack file
// gives a message, the same pack twice replaces (no duplicate questions), localStorage unavailable still opens the page.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const FIXTURE = 'tests/fixtures/lesson-pack-demo.json'

function errorsOf(page: Page): string[] {
  const out: string[] = []
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && out.push(`console: ${m.text()}`))
  return out
}

test.use({ viewport: { width: 1366, height: 768 } })

test('two paths: four ready-lesson cards, one click opens the plan', async ({ page }) => {
  const errors = errorsOf(page)
  await page.goto('/#lesson=sql')
  await expect(page.getByTestId('path-ready')).toBeVisible()
  for (const id of ['shop', 'basics', 'basics-join', 'intro']) await expect(page.getByTestId(`ready-${id}`)).toContainText(/\d+ steps · about \d+ min/)
  await expect(page.getByTestId('ready-shop')).toContainText('fill in the gaps and drag')
  await expect(page.getByTestId('path-pack')).toContainText('phones answer A–D only')
  // the quiz box waits for a pack: before one is open it is under "Pick questions yourself", not in the pack path
  await expect(page.getByTestId('path-pack').getByTestId('quiz-box')).toHaveCount(0)
  await page.getByTestId('ready-shop').click()
  await expect(page).toHaveURL(/plan=shop/)
  await expect(page.getByTestId('lesson-position')).toHaveText('Step 1 of 10')
  expect(errors).toEqual([])
})

test('a pack: Build a quiz appears in the pack path right after the load; the same pack twice replaces', async ({ page }) => {
  const errors = errorsOf(page)
  await page.goto('/#lesson=sql')
  await page.getByTestId('pack-file').setInputFiles(FIXTURE)
  await expect(page.getByTestId('path-pack').getByTestId('quiz-box')).toBeVisible()
  await expect(page.getByTestId('quiz-source')).toContainText('from the pack')
  const n = await page.locator('[data-testid^="plan-pick-p:"]').count()
  // the same file again: asks nothing about a different pack, replaces, no duplicates
  page.on('dialog', (d) => void d.accept())
  await page.getByTestId('pack-file').setInputFiles(FIXTURE)
  await expect(page.getByTestId('pack-title')).toBeVisible()
  expect(await page.locator('[data-testid^="plan-pick-p:"]').count()).toBe(n)
  expect(await page.getByTestId('path-pack').getByTestId('quiz-box').count()).toBe(1)
  expect(errors).toEqual([])
})

test('an empty or invalid pack file shows its message, never a blank page', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-'))
  const empty = join(dir, 'empty.lesson-pack.json')
  const bad = join(dir, 'bad.lesson-pack.json')
  writeFileSync(empty, '')
  writeFileSync(bad, 'not json')
  await page.goto('/#lesson=sql')
  await page.getByTestId('pack-file').setInputFiles(empty)
  await expect(page.getByTestId('pack-errors')).toBeVisible()
  await page.getByTestId('pack-file').setInputFiles(bad)
  await expect(page.getByTestId('pack-errors')).toBeVisible()
  await expect(page.getByTestId('ready-shop')).toBeVisible()
})

test('localStorage unavailable: the start page still opens', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError') } })
  })
  await page.goto('/#lesson=sql')
  await expect(page.getByTestId('ready-shop')).toBeVisible()
  await page.getByTestId('ready-intro').click()
  await expect(page.getByTestId('lesson-position')).toBeVisible()
  expect(errors).toEqual([])
})

// v0.98.1: Build a quiz makes the whole plan; a pack opened over another lesson's plan does not mix into it.
function coursePack(): string {
  const pack = JSON.parse(readFileSync('tests/fixtures/lesson-pack-blank.json', 'utf8'))
  pack.id = 'course-quiz'
  pack.title = 'Course quiz (test)'
  pack.schema = 'main' // a course schema: its slide is the pack's, not the demo shop's
  const file = join(mkdtempSync(join(tmpdir(), 'pack-')), 'course.lesson-pack.json')
  writeFileSync(file, JSON.stringify(pack))
  return file
}

test('Demo shop plan, then a pack: the page says so; Build replaces the plan whole, Undo brings it back, Start opens the pack', async ({ page }) => {
  const errors = errorsOf(page)
  const file = coursePack()
  await page.goto('/#lesson=sql&plan=shop')
  await expect(page.getByTestId('lesson-position')).toHaveText('Step 1 of 10')
  await page.getByRole('button', { name: 'Exit lesson' }).click() // back to the builder, the shop plan ticked
  await expect(page.getByTestId('plan-source')).toContainText('Demo shop · 10 steps')
  await page.getByTestId('pack-file').setInputFiles(file)
  // not mixed silently: the plan stays the shop's, a line says what to do
  await expect(page.getByTestId('pack-foreign')).toContainText('Your plan still has the Demo shop lesson. Build a quiz from this pack, or')
  await expect(page.getByTestId('plan-source')).toContainText('Demo shop · 10 steps')
  await expect(page.getByTestId('plan-count')).toHaveText('10 of 20 items')
  await page.getByTestId('quiz-build').click()
  await expect(page.getByTestId('quiz-replaced')).toContainText('Replaced the Demo shop plan (10 items).')
  await expect(page.getByTestId('pack-foreign')).toHaveCount(0)
  const keys = await page.locator('.lesson-plankeys').innerText()
  expect(keys).toMatch(/^s, /)
  expect(keys).toMatch(/, r$/)
  expect(keys).not.toMatch(/\b[df]\d/)
  expect(keys).toContain('p:course-quiz:')
  await expect(page.getByTestId('plan-source')).toContainText('Course quiz (test) quiz ·')
  await page.getByTestId('plan-source').screenshot({ path: 'test-results/plan-line-after-build.png' })
  // Undo: the shop plan is back
  await page.getByTestId('quiz-undo').click()
  await expect(page.getByTestId('plan-source')).toContainText('Demo shop · 10 steps')
  await expect(page.getByTestId('quiz-replaced')).toHaveCount(0)
  // build again, Start: the first slide is the pack's, not the shop's
  await page.getByTestId('quiz-build').click()
  await page.getByTestId('plan-open').click()
  await expect(page.getByTestId('schema-slide')).toBeVisible()
  await expect(page.getByTestId('schema-customers')).toHaveCount(0)
  await expect(page.getByTestId('schema-slide')).not.toContainText('customers')
  expect(errors).toEqual([])
})

test('Clear the plan from the pack message; Clear then Build leaves no note', async ({ page }) => {
  const file = coursePack()
  await page.goto('/#lesson=sql&plan=shop')
  await page.getByRole('button', { name: 'Exit lesson' }).click()
  await page.getByTestId('pack-file').setInputFiles(file)
  await page.getByTestId('pack-foreign-clear').click()
  await expect(page.getByTestId('pack-foreign')).toHaveCount(0)
  await expect(page.getByTestId('plan-count')).toHaveText('0 of 20 items')
  await page.getByTestId('quiz-build').click()
  await expect(page.getByTestId('quiz-replaced')).toHaveCount(0)
  await expect(page.getByTestId('plan-source')).toContainText('Course quiz (test) quiz ·')
})

// v0.104.0: two columns on a laptop (the pack path wide and first, ready lessons beside it), one column when narrow.
for (const [width, height] of [[1366, 657], [1093, 526]] as const) {
  test(`laptop ${width}x${height}: the pack path is left of the ready lessons; Build and Start are in view without scrolling`, async ({ page, browserName }) => {
    // Playwright's WebKit cannot open the saved (OPFS) database: Lab shows the 37 px 'works in memory' banner, which pushes Build under the plan box on a 526 px window
    test.skip(browserName === 'webkit' && height < 600, 'in-memory banner of this engine')
    await page.setViewportSize({ width, height })
    await page.goto('/#lesson=sql')
    await expect(page.getByTestId('pack-open')).toBeInViewport({ ratio: 1 })
    const pack = (await page.getByTestId('path-pack').boundingBox())!
    const ready = (await page.getByTestId('path-ready').boundingBox())!
    expect(ready.x).toBeGreaterThanOrEqual(pack.x + pack.width)
    expect(pack.width).toBeGreaterThan(ready.width * 2)
    await page.getByTestId('pack-file').setInputFiles(coursePack())
    await expect(page.getByTestId('quiz-build')).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('plan-open')).toBeInViewport({ ratio: 1 })
    // not under the plan box, which sits at the bottom of a short window
    const build = (await page.getByTestId('quiz-build').boundingBox())!
    const plan = (await page.getByTestId('plan-box').boundingBox())!
    expect(build.y + build.height).toBeLessThanOrEqual(plan.y)
    expect(await page.locator('.lesson-root').evaluate((e) => [e.scrollTop, e.scrollWidth - e.clientWidth])).toEqual([0, 0])
  })
}

test('phone width: one column, pack then ready lessons then pick yourself; the count and Start follow while ticking', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/#lesson=sql')
  const box = async (id: string) => (await page.getByTestId(id).boundingBox())!
  const [pack, ready, pick] = [await box('path-pack'), await box('path-ready'), await box('path-pick')]
  expect(ready.y).toBeGreaterThanOrEqual(pack.y + pack.height)
  expect(pick.y).toBeGreaterThanOrEqual(ready.y + ready.height)
  expect(await page.locator('.lesson-root').evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0)
  await page.locator('[data-testid^="plan-pick-"]').last().check()
  await expect(page.getByTestId('plan-mini')).toContainText('1 of 20 items')
  await expect(page.getByTestId('plan-mini-open')).toBeInViewport({ ratio: 1 })
})
