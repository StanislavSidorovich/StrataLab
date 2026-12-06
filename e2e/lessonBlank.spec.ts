// A pack question with a blank (`____`) and a question with line breaks (docs/lesson-pack-spec.md, "Fill the blank and line breaks"), on
// the production build with our own demo shop fixture: before Reveal an option shows only its words (HAVING), not its query; after Reveal
// the right option shows its query and its rows, and a click runs a wrong one; the question's line breaks are kept and its SQL lines are one
// code block. The question slide fits one screen on a 1366x768 projector at Windows scaling 100 / 125 / 150 %. No console errors.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { encodePack } from '../src/core/lessonPack'

const FIXTURE = 'tests/fixtures/lesson-pack-blank.json'
const K = (n: number) => `p:demo-shop-blank:${n}`
const PLAN = [K(1), K(2), K(3)].join(',')
const PROJECTOR = { width: 1366, height: 768 }

function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  return errors
}

/** The question slide against the window: the last option's bottom, the page's scroll, sideways scroll. */
const fits = (page: Page) =>
  page.evaluate(() => {
    const opts = [...document.querySelectorAll('[data-testid^="opt-"]')].filter((e) => /^opt-[A-D]$/.test(e.getAttribute('data-testid') ?? ''))
    const last = opts[opts.length - 1]?.getBoundingClientRect()
    return { bottom: Math.round(last?.bottom ?? 0), vh: window.innerHeight, sideways: document.documentElement.scrollWidth > window.innerWidth }
  })

async function open(page: Page, i = 1) {
  const data = await encodePack(readFileSync(FIXTURE, 'utf8'))
  await page.goto(`/#lesson=sql&plan=${PLAN}&i=${i}&pack=${data}`)
  await expect(page.getByTestId('lesson-position')).toHaveText(`Step ${i} of 3`)
}

test('a blank shows the words before Reveal and the query after it; a click runs a wrong option', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page)
  // the stem: text line, then the query as one code block with the blank, line breaks kept
  const code = page.getByTestId('stem-code')
  await expect(code).toHaveCount(1)
  expect(await code.innerText()).toBe('SELECT customer_id, COUNT(*) AS orders\nFROM orders\nGROUP BY customer_id\n____ COUNT(*) > 3;')
  await expect(page.getByText('Customers with more than three orders. Which word fills the blank?')).toBeVisible()
  // options: the words alone
  await expect(page.getByTestId('opt-A')).toHaveText('AWHERE')
  await expect(page.getByTestId('opt-B')).toHaveText('BHAVING')
  await expect(page.getByTestId('opt-C')).toHaveText('CORDER BY')
  await expect(page.getByTestId('opt-whole')).toHaveCount(0)
  await expect(page.locator('.lesson-opt-sql')).toHaveCount(0)

  await page.getByRole('button', { name: 'Reveal' }).click()
  const answer = page.getByTestId('lesson-answer-page')
  await expect(answer.getByText('B is right.')).toBeVisible()
  // the right option: its words marked inside its query, and its rows without a click
  const right = answer.getByTestId('opt-B')
  await expect(right.getByTestId('opt-whole')).toContainText('HAVING COUNT(*) > 3;')
  await expect(right.locator('mark')).toHaveText('HAVING')
  await expect(answer.getByTestId('lesson-pick').locator('table')).toBeVisible()
  // the question on the answer page keeps its code block too
  await expect(answer.getByTestId('stem-code')).toContainText('GROUP BY customer_id\n____')
  // a wrong option is a line with its words; a click runs its query and shows it with SQL Server's error
  await expect(answer.getByTestId('opt-A').locator('.lesson-line-label')).toHaveText('WHERE')
  await answer.getByTestId('opt-A').click()
  const pick = answer.getByTestId('lesson-pick')
  await expect(pick).toContainText('GROUP BY customer_id WHERE COUNT(*) > 3;')
  await expect(pick).toContainText(/error/i)
  expect(errors).toEqual([])
})

test('line breaks in a question are kept (CRLF, a long query); no blank and no query keep the old shape', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, 2)
  const code = page.getByTestId('stem-code')
  const text = await code.innerText()
  expect(text.split('\n')).toHaveLength(11)
  expect(text).toContain('\n       COUNT(DISTINCT c.customer_id) AS customers,')
  expect(await code.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('pre-wrap')
  await expect(page.getByText('The LEFT JOIN keeps customers with no delivered order.')).toBeVisible()
  // options without a query: their words
  await expect(page.getByTestId('opt-A')).toHaveText('AOne row per city')
  // step 3: no blank, every option keeps its query under its words
  await page.evaluate((p) => (location.hash = `#lesson=sql&plan=${p}&i=3`), PLAN)
  await expect(page.getByTestId('lesson-position')).toHaveText('Step 3 of 3')
  await expect(page.locator('.lesson-opt-sql')).toHaveCount(2)
  await expect(page.getByTestId('stem-code')).toHaveCount(0)
  expect(errors).toEqual([])
})

for (const z of [1, 1.25, 1.5]) {
  const pct = Math.round(z * 100)
  test(`projector 1366x768 at ${pct}%: the blank and the 11-line question fit one screen`, async ({ browser, baseURL, browserName }) => {
    test.skip(browserName !== 'chromium', 'layout check, one engine is enough (as lessonZoom.spec.ts)')
    const ctx = await browser.newContext({ baseURL, viewport: { width: Math.round(PROJECTOR.width / z), height: Math.round(PROJECTOR.height / z) }, deviceScaleFactor: z, serviceWorkers: 'block' })
    const page = await ctx.newPage()
    const errors = watchErrors(page)
    await open(page)
    for (const i of [1, 2]) {
      if (i > 1) await page.evaluate(([p, at]) => (location.hash = `#lesson=sql&plan=${p}&i=${at}`), [PLAN, i] as const)
      await expect(page.getByTestId('lesson-position')).toHaveText(`Step ${i} of 3`)
      await page.waitForTimeout(400) // the fit steps down
      await page.screenshot({ path: `test-results/lesson-blank/zoom${pct}-step${i}.png` })
      const m = await fits(page)
      expect(m.sideways, `step ${i}: sideways scroll`).toBe(false)
      expect(m.bottom, `step ${i}: the last option is in the window (${m.vh}px)`).toBeLessThanOrEqual(m.vh)
    }
    await page.getByRole('button', { name: 'Reveal' }).click()
    await expect(page.getByTestId('lesson-answer-page')).toBeVisible()
    await page.waitForTimeout(600)
    await page.screenshot({ path: `test-results/lesson-blank/zoom${pct}-step2-answer.png` })
    expect(errors).toEqual([])
    await ctx.close()
  })
}
