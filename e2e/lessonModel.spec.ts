// Built-in plans show the data model and each question's own tables, as a pack does (v0.97.3): the shop's schema slide is the model with
// its link lines, a question slide lists only the tables its queries name with 2 rows each, and every slide of every ready lesson fits one
// screen on a 1366x768 projector at Windows scaling 100 / 125 / 150 %, before and after Reveal.
import { expect, test, type Page } from '@playwright/test'

const PLANS: Record<string, number> = { shop: 10, basics: 10, 'basics-join': 12, intro: 9 }
const errorsOf = (page: Page): string[] => {
  const out: string[] = []
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && out.push(`console: ${m.text()}`))
  return out
}

/** The window against the lesson: the last option (or what the step ends with) against the bottom, and sideways scroll. */
const fits = (page: Page) =>
  page.evaluate(() => {
    const ends = [...document.querySelectorAll('[data-testid^="opt-"], [data-testid="lesson-answer-page"] > *, [data-testid="pack-schema"], [data-testid="fill-code"], [data-testid="lesson-fit"] .pack-samples')]
      .filter((e) => !e.getAttribute('data-testid')?.startsWith('opt-') || /^opt-[A-D]$/.test(e.getAttribute('data-testid')!))
      .map((e) => e.getBoundingClientRect().bottom)
    return { bottom: Math.round(Math.max(0, ...ends)), vh: window.innerHeight, sideways: document.documentElement.scrollWidth > window.innerWidth }
  })

test.describe('the shop on the projector', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('the schema slide is the data model with link lines; a question shows only its tables with 2 rows', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto('/#lesson=sql&plan=shop&i=1')
    await expect(page.getByTestId('pack-schema')).toBeVisible()
    for (const t of ['customers', 'orders', 'order_items', 'products']) await expect(page.getByTestId(`schema-${t}`)).toBeVisible()
    await expect(page.getByTestId('schema-orders')).toContainText('customer_id')
    await expect(page.getByTestId('schema-order_items').locator('li.pk, li.fk').first()).toBeVisible()
    expect(await page.locator('[data-testid="pack-schema"] svg [data-testid="schema-link"]').count()).toBeGreaterThanOrEqual(3)
    await page.screenshot({ path: 'test-results/lesson-model/shop-model.png' })

    await page.goto('/#lesson=sql&plan=shop&i=2')
    await page.reload()
    const strip = page.getByTestId('tables-used')
    await expect(strip.locator('.pack-sample tbody tr').first()).toBeVisible()
    for (const t of await strip.locator('.pack-sample').all()) expect(await t.locator('tbody tr').count()).toBeLessThanOrEqual(2)
    await page.screenshot({ path: 'test-results/lesson-model/shop-question.png' })
    expect(errors).toEqual([])
  })
})

for (const z of [1, 1.25, 1.5]) {
  const pct = Math.round(z * 100)
  test(`every step of the ready lessons fits 1366x768 at ${pct}%`, async ({ browser, baseURL, browserName }) => {
    test.skip(browserName !== 'chromium', 'layout check, one engine is enough (as lessonZoom.spec.ts)')
    const ctx = await browser.newContext({ baseURL, viewport: { width: Math.round(1366 / z), height: Math.round(768 / z) }, deviceScaleFactor: z, serviceWorkers: 'block' })
    const page = await ctx.newPage()
    const errors = errorsOf(page)
    for (const [plan, n] of Object.entries(PLANS)) {
      // as a teacher goes: from step 1 with Next
      await page.goto(`/#lesson=sql&plan=${plan}&i=1`)
      await page.reload()
      for (let i = 1; i <= n; i++) {
        await expect(page.getByTestId('lesson-position')).toHaveText(`Step ${i} of ${n}`)
        await page.waitForTimeout(2500)
        let m = await fits(page)
        expect(m.sideways, `${plan} step ${i}: sideways scroll`).toBe(false)
        expect(m.bottom, `${plan} step ${i} at ${pct}%: content ends at ${m.bottom}, window ${m.vh}`).toBeLessThanOrEqual(m.vh)
        const reveal = page.getByRole('button', { name: 'Reveal' })
        if (await reveal.isVisible().catch(() => false)) {
          await reveal.click()
          await page.waitForTimeout(1500)
          m = await fits(page)
          expect(m.bottom, `${plan} step ${i} after Reveal at ${pct}%: content ends at ${m.bottom}, window ${m.vh}`).toBeLessThanOrEqual(m.vh)
        }
        if (i < n) await page.locator('button[aria-label="Next"]').click()
      }
    }
    expect(errors).toEqual([])
    await ctx.close()
  })
}
