// A question about a query in its own text, with number options (v0.103.0), on the production build at 1366x768 with Windows scaling
// 125% and 150%, a phone room answered here: before Reveal only "Voted: N of M" (no split) and the query's tables on one screen; after
// Reveal the split and what the query gives; a DELETE leaves the rows. Pack: tests/fixtures/lesson-pack-stem.json (our own library).
import { readFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const FILE = 'tests/fixtures/lesson-pack-stem.json'
const K = (n: number) => `p:library-stem:${n}`
const PLAN = [1, 2, 3, 4, 5, 6, 7, 8].map(K).join(',')

interface Fake {
  q: { key: string | null; label: string | null }
  closed: Set<string>
  counts: Record<string, number>
  joined: number
}

async function fakeServer(ctx: BrowserContext): Promise<Fake> {
  const f: Fake = { q: { key: null, label: null }, closed: new Set(), counts: { A: 0, B: 0, C: 0, D: 0 }, joined: 0 }
  await ctx.route('**/rest/v1/rpc/**', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop()!
    const body = JSON.parse(route.request().postData() ?? '{}')
    switch (fn) {
      case 'lesson_create_room':
        return route.fulfill({ json: { code: 'K7M2P', secret: '11111111-2222-4333-8444-555555555555' } })
      case 'lesson_set_question':
        if (f.q.key !== body.p_q_key) f.counts = { A: 0, B: 0, C: 0, D: 0 }
        f.q = { key: body.p_q_key, label: body.p_q_label }
        return route.fulfill({ json: 'ok' })
      case 'lesson_reveal':
        f.closed.add(body.p_q_key)
        return route.fulfill({ json: 'ok' })
      case 'lesson_room_state':
        return route.fulfill({ json: { q_key: f.q.key, q_label: f.q.label, open: !!f.q.key && !f.closed.has(f.q.key), counts: f.counts, total: Object.values(f.counts).reduce((a, b) => a + b, 0), ask_number: true } })
      case 'lesson_scores':
        return route.fulfill({ json: { ask_number: true, closed: [], students: Array.from({ length: f.joined }, (_, i) => ({ device: i + 1, number: `Reader ${i + 1}`, joined: new Date().toISOString(), votes: [], fills: [] })) } })
    }
    return route.fulfill({ json: 'ok' })
  })
  return f
}

/** The page does not scroll, and the options and the tables are on the screen. */
async function oneScreen(page: Page) {
  const m = await page.evaluate(() => {
    const root = document.querySelector('.lesson-root')!
    const parts = [...document.querySelectorAll('.lesson-opt, .pack-sample')].map((e) => e.getBoundingClientRect())
    return { down: root.scrollHeight - root.clientHeight, sideways: root.scrollWidth > root.clientWidth + 1, below: parts.filter((r) => r.bottom > innerHeight + 0.5).length }
  })
  expect(m).toEqual({ down: 0, sideways: false, below: 0 })
}

for (const scale of [1.25, 1.5]) {
  const pct = scale * 100
  test(`votes stay hidden, the query's tables show, the result after Reveal, at ${pct}%`, async ({ browser, baseURL, browserName }, info) => {
    // Playwright's WebKit cannot open the saved (OPFS) database, so the script's tables are gone after the reload: ROADMAP item 0, check in real Safari
    test.skip(browserName === 'webkit', 'WebKit works in memory only here')
    const ctx = await browser.newContext({ baseURL, viewport: { width: Math.round(1366 / scale), height: Math.round(768 / scale) }, deviceScaleFactor: scale, serviceWorkers: 'block' })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    const f = await fakeServer(ctx)
    await page.goto('/#lesson=sql')
    await page.getByTestId('pack-file').setInputFiles(FILE)
    await expect(page.getByTestId('pack-title')).toContainText('Library')
    await page.evaluate((p) => (location.hash = `#lesson=sql&plan=${p}&i=1`), PLAN)
    await page.getByTestId('pack-setup').click()
    // the script makes four tables, so Lab asks where to keep them: answered in the workbench, where the question stands
    await page.waitForTimeout(3000)
    await page.evaluate(() => (location.hash = ''))
    await page.getByRole('button', { name: 'Keep in My tables' }).click()
    await page.waitForTimeout(4000)
    await page.goto(`/#lesson=sql&plan=${PLAN}&i=1`)
    const step = async (n: number) => {
      await page.evaluate(([p, at]) => (location.hash = `#lesson=sql&plan=${p}&i=${at}`), [PLAN, n] as const)
      await expect(page.getByTestId('lesson-position')).toHaveText(`Step ${n} of 8`)
    }
    const samples = () => page.locator('.pack-sample').evaluateAll((els) => els.map((e) => e.getAttribute('data-table')))
    const reveal = () => page.getByRole('button', { name: 'Reveal', exact: true }).click()
    const result = page.getByTestId('answer-result')
    await page.getByTestId('room-ask-number').check()
    await page.getByTestId('room-start').click()

    // zero votes, then phones join and vote: only the number
    await expect(page.getByTestId('phone-total')).toHaveText('Voted: 0')
    f.joined = 5
    f.counts = { A: 2, B: 1, C: 0, D: 0 }
    await expect(page.getByTestId('phone-total')).toHaveText('Voted: 3 of 5')
    await expect(page.getByTestId('phone-lesson-bars')).toHaveCount(0)
    await expect(page.getByTestId('option-share')).toHaveCount(0)
    await expect(page.locator('.lesson-barrow')).toHaveCount(0)
    await expect(page.locator('.lesson-body')).not.toContainText('%')
    await expect.poll(samples).toEqual(['AUTHORS', 'BOOKS'])
    await expect(page.locator('.pack-sample[data-table="AUTHORS"] tbody tr')).toHaveCount(2)
    await oneScreen(page)
    // a reload in the middle of the question shows no split either; a late joiner only raises the "of"
    await page.reload()
    f.joined = 6
    await expect(page.getByTestId('phone-total')).toHaveText('Voted: 3 of 6')
    await expect(page.locator('.lesson-barrow')).toHaveCount(0)
    await expect.poll(samples).toEqual(['AUTHORS', 'BOOKS'])
    await page.screenshot({ path: info.outputPath(`before-${pct}.png`) })

    await reveal()
    await expect(result).toContainText('The query gives: 0 rows.')
    await expect(page.getByTestId('option-share')).toHaveCount(3)
    await page.screenshot({ path: info.outputPath(`after-${pct}.png`) })
    // away and back: still revealed, the split still there
    await step(2)
    await expect.poll(samples).toEqual(['BOOKS'])
    await oneScreen(page)
    await step(1)
    await expect(page.getByTestId('lesson-answer-page')).toBeVisible()
    await expect(result).toContainText('0 rows')

    await step(2)
    await reveal()
    await expect(result).toContainText('The query gives: 1 row.')
    // a DELETE: what it would change, and the table is as before
    await step(3)
    await reveal()
    await expect(result).toContainText('0 rows changed. Rolled back')
    await step(4)
    await expect.poll(samples).toEqual(['AUTHORS', 'BOOKS', 'LOANS'])
    await expect(page.locator('.pack-sample td', { hasText: 'A very long title' })).toHaveCSS('text-overflow', 'ellipsis')
    await oneScreen(page)
    await page.screenshot({ path: info.outputPath(`three-tables-${pct}.png`) })
    await reveal()
    await expect(result).toContainText('3 rows')
    // a blank in a DELETE is filled with the right word
    await step(5)
    await reveal()
    await expect(result).toContainText('2 rows changed. Rolled back')
    await step(4)
    await expect(result).toContainText('3 rows') // the loans are still there
    // no table named: no strip, no result, no error
    await step(6)
    await expect(page.getByTestId('pack-tables-used')).toHaveCount(0)
    await reveal()
    await expect(page.getByTestId('lesson-answer-page')).toContainText('A is right.')
    await expect(result).toHaveCount(0)
    // the answer is an error: nothing is run
    await step(7)
    await reveal()
    await expect(page.getByTestId('lesson-answer-page')).toContainText('B is right.')
    await page.waitForTimeout(1000)
    await expect(result).toHaveCount(0)
    // the pack's own answerSql wins over the query in the text
    await step(8)
    await reveal()
    await expect(result).toContainText('ada_books')
    // the time the class took, on Results: step 1 had votes while it was open
    await page.evaluate((p) => (location.hash = `#lesson=sql&plan=${p},r&i=9`), PLAN)
    await expect(page.getByTestId(`result-time-${K(1)}`)).toHaveText(/· \d+ s$/)
    await expect(page.getByTestId(`result-time-${K(2)}`)).toHaveCount(0) // nobody voted: no time
    const whole = /^8 questions in (\d+ min )?\d+ s · median \d+ s per answer · average \d+ s per question on screen$/
    await expect(page.getByTestId('results-time')).toHaveText(whole)
    await page.reload()
    await expect(page.getByTestId('results-time')).toHaveText(whole)
    expect(errors).toEqual([])
    await ctx.close()
  })
}
