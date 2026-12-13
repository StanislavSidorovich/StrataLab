// The header on a phone while DuckDB is still starting: the label "DuckDB…" made it wider than a 375 px screen and the whole page
// scrolled sideways (found by the WebKit phone pass, 2026-12-13). The page must stay inside the screen from the first frame to the
// moment the engine is ready, on the home page and on the exam practice page.
import { expect, test, type Page } from '@playwright/test'

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true })

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const hash of ['', '#practice=exam', '#practice=exam&section=joins&t=1']) {
  test(`phone 375 px, engine starting: the page never scrolls sideways (${hash || 'home'})`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
    await page.goto(`/${hash}`)
    const worst: number[] = []
    // sample until the engine is ready (the spinner in the header is gone), at least ten times
    for (let i = 0; i < 400; i++) {
      worst.push(await sideways(page))
      const starting = await page.evaluate(() => !!document.querySelector('header .animate-spin'))
      if (!starting && i >= 10) break
      await page.waitForTimeout(100)
    }
    expect(Math.max(...worst), 'pixels the page is wider than the screen').toBeLessThanOrEqual(0)
  })
}
