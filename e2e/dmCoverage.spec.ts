// "Course coverage" on the All topics page of the Data Mining course: a row per chapter counted from the data, topics without
// practice named as links, open and closed by the button, Escape and a click outside; phone and dark theme. Production build;
// SHOTS=<folder> keeps screenshots. Fails on any console error.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { mergeBanks, type ExamBank } from '../src/core/examBank'

const bank = mergeBanks(readdirSync('src/data/examBanks').filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`src/data/examBanks/${f}`, 'utf8')) as ExamBank)).bank
const PARTS = [...new Set(bank.topics.map((t) => t.part!))]

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR|Cross-Origin Request Blocked/.test(m.text()) && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${test.info().project.name}-p3-${name}.png` })
}
/**
 * The course page, once the engine is up. A browser that cannot keep the database (WebKit here) then shows its "in memory" line
 * above every page: a button pressed just before it arrives moves away before the release, and the click is lost.
 */
async function openCourse(page: Page) {
  await page.goto('/#course=dm')
  await page.getByText(/^DuckDB \d/).waitFor({ state: 'attached' })
}
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

for (const [w, h] of [[1440, 900], [1366, 768], [375, 812]] as const)
  for (const scheme of ['light', 'dark'] as const)
    test(`coverage at ${w}, ${scheme}: a row per chapter, the gaps named, inside the window`, async ({ page }) => {
      const done = watchErrors(page)
      await page.setViewportSize({ width: w, height: h })
      await page.emulateMedia({ colorScheme: scheme })
      await openCourse(page)
      await page.getByTestId('dm-coverage-button').click()
      const panel = page.getByTestId('dm-coverage')
      await expect(panel.locator('tbody tr[data-chapter]')).toHaveCount(PARTS.length)
      await expect(page.getByTestId('dm-coverage-total')).toContainText(`${bank.topics.length}`)
      await expect(page.getByTestId('dm-coverage-gaps')).toContainText('No practice task yet')
      const box = (await panel.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(w + 1)
      expect(box.y + box.height).toBeLessThanOrEqual(h + 1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
      await shot(page, `coverage-${w}-${scheme}`)
      await page.keyboard.press('Escape')
      await expect(panel).toHaveCount(0)
      done()
    })

test('a gap opens its topic; the button is only on All topics; a click outside closes', async ({ page }) => {
  const done = watchErrors(page)
  await openCourse(page)
  await page.getByTestId('dm-coverage-button').click()
  await page.mouse.click(20, 600)
  await expect(page.getByTestId('dm-coverage')).toHaveCount(0)
  await page.getByTestId('dm-coverage-button').click()
  const gap = page.getByTestId('dm-coverage-gaps').locator('a[data-gap]').first()
  const id = (await gap.getAttribute('data-gap'))!
  await gap.click()
  await expect(page).toHaveURL(new RegExp(`#course=dm&topic=${id}$`))
  await expect(page.getByTestId('dm-coverage-button')).toHaveCount(0)
  await page.goBack()
  await expect(page.getByTestId('dm-coverage-button')).toBeVisible()
  done()
})
