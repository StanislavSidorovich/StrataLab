// The lesson start page (`#lesson=sql`, v0.97.2): two paths. Ready lessons on Lab's own data are cards that open a plan with one click;
// a pack file offers "Build a quiz" right after it loads, and says phones answer A-D only. Edge cases: an empty or invalid pack file
// gives a message, the same pack twice replaces (no duplicate questions), localStorage unavailable still opens the page.
import { writeFileSync, mkdtempSync } from 'node:fs'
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
