// Three small fixes before the Data Mining exam: the class page's "End-of-class test" button and its short address class/dm/test,
// pictures on the one-click mock papers, and the Enlarge chip that stays off the picture. Production build; SHOTS=<folder> keeps
// screenshots. Fails on any console error.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { mergeBanks, type ExamBank } from '../src/core/examBank'

const bank = mergeBanks(readdirSync('src/data/examBanks').filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`src/data/examBanks/${f}`, 'utf8')) as ExamBank)).bank
const FIGURE_STEMS = bank.questions.filter((q) => q.figure).length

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
  await page.screenshot({ path: `${dir}/${test.info().project.name}-p1-${name}.png` })
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

for (const [w, h] of [[1440, 900], [1366, 768], [375, 812]] as const)
  test(`the class page at ${w}: an accent "End-of-class test" button that opens the test`, async ({ page }) => {
    const done = watchErrors(page)
    await page.setViewportSize({ width: w, height: h })
    await page.goto('/#course=dm&class=1')
    const button = page.getByTestId('dm-class-to-test')
    await expect(button).toHaveText('End-of-class test')
    await expect(button).toHaveClass(/primary/)
    await expect(button).toBeInViewport()
    expect(await sideways(page)).toBeLessThanOrEqual(1)
    await shot(page, `class-${w}`)
    await page.emulateMedia({ colorScheme: 'dark' })
    await shot(page, `class-${w}-dark`)
    await button.click()
    await expect(page).toHaveURL(/#course=dm&class=1&quiz=1(&seed=1)?$/)
    await expect(button).toHaveCount(0)
    done()
  })

test('class/dm/test opens the test, class/dm the class, class the DBMS practice', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/class/dm/test/')
  await expect(page).toHaveURL(/\/#course=dm&class=1&quiz=1$/)
  await expect(page.getByTestId('dm-class-page')).toBeVisible()
  await expect(page.getByTestId('dm-class-phones-card')).toBeVisible()
  // the app is still loading its files: leaving at once makes WebKit report the dropped fetch as an error
  await page.waitForLoadState('networkidle')
  await page.goto('/class/dm/')
  await expect(page).toHaveURL(/#course=dm&class=1$/)
  // the app is still loading its files: leaving at once makes WebKit report the dropped fetch as an error
  await page.waitForLoadState('networkidle')
  await page.goto('/class/')
  await expect(page).toHaveURL(/#practice=exam/)
  done()
})

test.describe('with the service worker', () => {
  test.use({ serviceWorkers: 'allow' })
  test('class/dm/test is not swallowed by it, online or offline', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'offline navigation through a service worker is only dependable in Chromium')
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
    await page.goto('/class/dm/test/')
    await expect(page).toHaveURL(/\/#course=dm&class=1&quiz=1$/)
    await expect(page.getByTestId('dm-class-page')).toBeVisible()
    // the redirect page was fetched once while online, so it is in the cache
    await context.setOffline(true)
    await page.goto('/class/dm/test/')
    await expect(page).toHaveURL(/\/#course=dm&class=1&quiz=1$/)
    await context.setOffline(false)
  })
})

for (const [preset, n, min] of [['quick', 10, 1], ['standard', 20, 2]] as const)
  test(`mock ${preset}: at least ${min} picture question(s), the same paper after a reload`, async ({ page }) => {
    expect(FIGURE_STEMS).toBeGreaterThan(5)
    const done = watchErrors(page)
    await page.setViewportSize({ width: 1366, height: 768 })
    for (const seed of [1, 2, 3]) {
      await page.goto(`/#mock=dm&preset=${preset}&seed=${seed}`)
      const chips = page.getByTestId('mock-chips').getByRole('button')
      await expect(chips).toHaveCount(n)
      const walk = async () => {
        let pictures = 0
        const stems: string[] = []
        for (let i = 0; i < n; i++) {
          await chips.nth(i).click()
          stems.push((await page.locator('.mk-stem').first().innerText()).trim())
          pictures += await page.getByTestId('question-figure').count()
        }
        return { pictures, stems }
      }
      const first = await walk()
      expect(first.pictures, `seed ${seed}`).toBeGreaterThanOrEqual(min)
      await page.reload()
      await expect(chips).toHaveCount(n)
      expect((await walk()).stems).toEqual(first.stems)
    }
    done()
  })

for (const [w, h] of [[1440, 900], [375, 812]] as const)
  test(`the Enlarge chip is under the picture, not on it, at ${w}`, async ({ page }) => {
    const done = watchErrors(page)
    await page.setViewportSize({ width: w, height: h })
    await page.goto('/#course=dm&topic=kmeans-01')
    if (w < 768) await page.getByRole('button', { name: /theory card/i }).click()
    const figure = page.getByTestId('card-figure')
    await figure.scrollIntoViewIfNeeded()
    await expect.poll(() => figure.locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
    const img = (await figure.locator('img').boundingBox())!
    const chip = (await figure.locator('.mk-figure-zoom').boundingBox())!
    expect(chip.y).toBeGreaterThanOrEqual(img.y + img.height - 0.5)
    const box = (await figure.getByTestId('card-figure-open').boundingBox())!
    expect(chip.y + chip.height).toBeLessThanOrEqual(box.y + box.height)
    await shot(page, `enlarge-${w}`)
    done()
  })
