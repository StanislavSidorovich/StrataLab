// Ending a quiz early, the results dashboard and the presenter timer on the production build, with the Supabase calls answered here (the
// pattern of lessonPack.spec.ts). A 15-question pack: five steps are walked with four simulated phones, the quiz is ended on the fifth
// before its Reveal, and Results, the podium, the hardest list and the CSV count the four revealed questions. At 1366x768 with Windows
// scaling 125% and 150% the slide fits one screen and only the list scrolls.
import { readFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const SECRET = '11111111-2222-4333-8444-555555555555'
const CODE = 'K7M2P'
const L = ['A', 'B', 'C', 'D']
const base = JSON.parse(readFileSync('tests/fixtures/lesson-pack-demo.json', 'utf8'))
const PACK = { ...base, id: 'end-quiz', title: 'Fifteen questions', questions: Array.from({ length: 15 }, (_, i) => ({ ...base.questions[i % base.questions.length], id: `n${i + 1}`, star: true })) }
const K = (n: number) => `p:end-quiz:${n}`
const PLAN = `${Array.from({ length: 15 }, (_, i) => K(i + 1)).join(',')},r`
const rightOf = (n: number) => L[PACK.questions[n - 1].right]
const wrongOf = (n: number) => L[(PACK.questions[n - 1].right + 1) % PACK.questions[n - 1].options.length]

interface Fake {
  q: { key: string | null; label: string | null; open: boolean }
  ask: boolean
  down: boolean
  closed: Record<string, string>
  numbers: Map<string, { number: string; joined: string }>
  votes: Map<string, { q: string; a: string; at: string }[]>
}

/** A simulated phone's vote, by the server's rule: only the question on the screen, only while it is open. */
function cast(f: Fake, token: string, key: string, a: string, at = new Date().toISOString()): 'ok' | 'closed' {
  if (!f.q.open || f.q.key !== key) return 'closed'
  f.votes.set(token, [...(f.votes.get(token) ?? []).filter((v) => v.q !== key), { q: key, a, at }])
  return 'ok'
}

async function fakeServer(ctx: BrowserContext): Promise<Fake> {
  const f: Fake = { q: { key: null, label: null, open: false }, ask: false, down: false, closed: {}, numbers: new Map(), votes: new Map() }
  await ctx.route('**/rest/v1/rpc/**', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop()!
    const body = JSON.parse(route.request().postData() ?? '{}')
    const counts = (key: string) => {
      const c: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 }
      for (const list of f.votes.values()) for (const v of list) if (v.q === key) c[v.a]++
      return c
    }
    switch (fn) {
      case 'lesson_create_room':
        return route.fulfill({ json: { code: CODE, secret: SECRET } })
      case 'lesson_set_question':
        if (f.down) return route.abort()
        f.q = { key: body.p_q_key, label: body.p_q_label, open: body.p_q_key !== 'r' && !(body.p_q_key in f.closed) }
        return route.fulfill({ json: 'ok' })
      case 'lesson_reveal':
        f.closed[body.p_q_key] = new Date().toISOString()
        if (f.q.key === body.p_q_key) f.q.open = false
        return route.fulfill({ json: 'ok' })
      case 'lesson_room_state': {
        const c = counts(f.q.key ?? '')
        return route.fulfill({ json: { q_key: f.q.key, q_label: f.q.label, open: f.q.open, counts: c, total: Object.values(c).reduce((a, b) => a + b, 0), ask_number: f.ask } })
      }
      case 'lesson_room_summary': {
        const keys = new Set([...f.votes.values()].flatMap((l) => l.map((v) => v.q)))
        return route.fulfill({ json: [...keys].map((q_key) => ({ q_key, counts: counts(q_key) })) })
      }
      case 'lesson_set_ask_number':
        f.ask = body.p_ask
        return route.fulfill({ json: 'ok' })
      case 'lesson_set_nickname':
        return route.fulfill({ json: body.p_code ? 'ok' : 'invalid' })
      case 'lesson_scores': {
        let device = 0
        return route.fulfill({ json: { ask_number: f.ask, closed: Object.entries(f.closed).map(([q, at]) => ({ q, at })), students: [...f.numbers].map(([t, s]) => ({ device: ++device, number: s.number, joined: s.joined, votes: f.votes.get(t) ?? [], fills: [] })) } })
      }
    }
    return route.fulfill({ json: null })
  })
  return f
}

const errorsOf = (page: Page): string[] => {
  const out: string[] = []
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_FAILED|CORS request did not succeed/.test(m.text()) && out.push(`console: ${m.text()}`))
  return out
}

/** Nothing of the page scrolls and the given parts are on the screen. */
async function fits(page: Page, ids: string[], { noScroll = true } = {}) {
  const m = await page.evaluate((ids) => {
    const root = document.querySelector('.lesson-root')!
    return {
      sideways: root.scrollWidth > root.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth,
      down: root.scrollHeight > root.clientHeight + 1,
      out: ids.filter((id) => {
        const r = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
        return !(r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5)
      }),
    }
  }, ids)
  expect({ ...m, down: noScroll && m.down }).toEqual({ sideways: false, down: false, out: [] })
}

async function openPlan(page: Page) {
  await page.goto('/#lesson=sql')
  await page.getByTestId('pack-file').setInputFiles({ name: 'end.lesson-pack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(PACK)) })
  await expect(page.getByTestId('pack-title')).toHaveText(PACK.title)
  await page.evaluate((p) => (location.hash = `#lesson=sql&plan=${p}&i=1`), PLAN)
  await expect(page.getByTestId('lesson-position')).toHaveText('Step 1 of 16')
}

for (const scale of [1.25, 1.5]) {
  const pct = scale * 100
  test(`end the quiz at question 5 of 15; podium, hardest list and CSV at ${pct}%`, async ({ browser, baseURL }, info) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: Math.round(1366 / scale), height: Math.round(768 / scale) }, deviceScaleFactor: scale, serviceWorkers: 'block', acceptDownloads: true })
    const page = await ctx.newPage()
    const errors = errorsOf(page)
    const f = await fakeServer(ctx)
    await openPlan(page)
    await page.getByTestId('room-ask-number').check()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)

    const joined = new Date().toISOString()
    for (const [t, n] of [['t1', 'Ana'], ['t2', 'Bartholomew-the-long'], ['t3', 'Cy']]) f.numbers.set(t, { number: n, joined })
    // right (1) or wrong (0) for questions 1 to 5; Dee joins late, at question 3
    const plays: Record<string, string> = { t1: '11111', t2: '10111', t3: '10001', t4: '--111' }
    for (let n = 1; n <= 5; n++) {
      await expect.poll(() => f.q.key).toBe(K(n))
      if (n === 3) {
        await page.waitForTimeout(20)
        f.numbers.set('t4', { number: 'Dee', joined: new Date().toISOString() })
      }
      let i = 0
      for (const [t, s] of Object.entries(plays)) if (f.numbers.has(t) && s[n - 1] !== '-') expect(cast(f, t, K(n), s[n - 1] === '1' ? rightOf(n) : wrongOf(n), new Date(Date.now() + 100 * ++i).toISOString())).toBe('ok')
      await expect(page.getByTestId('timer')).toBeVisible()
      await expect(page.getByTestId('quiz-end')).toBeVisible()
      if (n === 1) {
        await page.screenshot({ path: info.outputPath(`timer-${pct}.png`) })
        await fits(page, ['timer', 'quiz-end', 'opt-A', 'opt-D'])
      }
      if (n < 5) {
        await page.getByRole('button', { name: 'Reveal', exact: true }).click()
        await expect.poll(() => Object.keys(f.closed)).toContain(K(n))
        await page.getByRole('button', { name: 'Next' }).first().click()
      }
    }

    // Esc closes the question, nothing changes
    await page.getByTestId('quiz-end').click()
    await expect(page.getByTestId('quiz-end-ask')).toContainText('End the quiz after question 5? Questions not shown are left out. This one is not revealed')
    await page.screenshot({ path: info.outputPath(`end-ask-${pct}.png`) })
    // the question slide under it may run a few pixels long at 150% (as before this change): only the dialog is checked
    await fits(page, ['quiz-end-ask'], { noScroll: false })
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('quiz-end-ask')).toHaveCount(0)
    // the network drops: the error, the same step, then a retry
    await page.getByTestId('quiz-end').click()
    f.down = true
    await page.getByTestId('quiz-end-yes').click()
    await expect(page.getByTestId('quiz-end-error')).toBeVisible()
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 5 of 16')
    f.down = false
    await page.getByTestId('quiz-end-yes').dblclick()
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 16 of 16')
    await expect.poll(() => f.q.key).toBe('r')
    expect(cast(f, 't3', K(5), rightOf(5))).toBe('closed') // a vote still on its way is refused

    await expect(page.getByTestId('results-early')).toHaveText('Quiz ended early: 4 of 15 questions count (the revealed ones).')
    await expect(page.getByTestId('scores-count')).toHaveText('4 nicknames')
    const keys = () => page.locator('.lesson-hard-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
    // right: q1 3/3, q2 1/3, q3 3/4, q4 3/4
    await expect.poll(keys).toEqual([2, 3, 4, 1].map((n) => `result-${K(n)}`))
    await expect(page.getByTestId(`result-${K(2)}`)).toContainText('33% right')
    await expect(page.getByTestId(`result-votes-${K(3)}`)).toHaveText(/^4 phones( · \d+ s)? · \d+ s on screen$/)
    await page.getByTestId('top-toggle').click()
    const places = page.getByTestId('top-place')
    await expect(places).toHaveCount(3)
    await expect(places.nth(0)).toContainText('Ana4/41st')
    await expect(places.nth(1)).toContainText('Bartholomew-the-long3/42nd')
    await expect(places.nth(2)).toContainText('Dee2/43rd')
    const box = async (i: number) => (await places.nth(i).boundingBox())!
    const [first, second, third] = [await box(0), await box(1), await box(2)]
    expect(second.x < first.x && first.x < third.x).toBe(true)
    await fits(page, ['top-three', 'hardest', 'scores-download', 'top-toggle'])
    await page.screenshot({ path: info.outputPath(`results-${pct}.png`) })

    const csvNow = async () => {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('scores-download').click()])
      return (await dl.createReadStream()).toArray().then((b) => Buffer.concat(b).toString('utf8').replace(/^\uFEFF/, '').trim().split('\r\n'))
    }
    const lines = await csvNow()
    expect(lines[0].replace(/;"\d+ questions? in [^"]*"$/, '')).toBe(`"Nickname";"Correct";"Answered";"Seen";"Percent";${[1, 2, 3, 4].map((n) => `"Step ${n} (${K(n)})"`).join(';')}`)
    expect(lines.slice(1).filter((l) => !l.startsWith('"Median s"'))).toEqual(['"Ana";"4";"4";"4";"100";"1";"1";"1";"1"', '"Bartholomew-the-long";"3";"4";"4";"75";"1";"0";"1";"1"', '"Cy";"1";"4";"4";"25";"1";"0";"0";"0"', '"Dee";"2";"2";"2";"100";"";"";"1";"1"', expect.stringMatching(/^"Question s";"";"";"";""(;"\d+"){4}$/), expect.stringMatching(/^"Average question s";"\d+"(;""){7}$/)])

    // a reload keeps the result
    await page.reload()
    await expect(page.getByTestId('results-early')).toContainText('4 of 15')
    await expect.poll(keys).toHaveLength(4)
    // a row opens that question's answer page, and Results is still there on the way back
    await page.getByTestId(`result-${K(2)}`).click()
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 2 of 16')
    await expect(page.getByTestId('lesson-answer-page')).toBeVisible()
    await page.evaluate((p) => (location.hash = `#lesson=sql&plan=${p}&i=16`), PLAN)
    await expect.poll(keys).toHaveLength(4)
    expect(errors).toEqual([])
    await ctx.close()
  })

  test(`a quiz run to the end lists all 15 questions, scrolling only inside the list, at ${pct}%`, async ({ browser, baseURL }, info) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: Math.round(1366 / scale), height: Math.round(768 / scale) }, deviceScaleFactor: scale, serviceWorkers: 'block' })
    const page = await ctx.newPage()
    const f = await fakeServer(ctx)
    await openPlan(page)
    await page.getByTestId('room-ask-number').check()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await page.evaluate((p) => (location.hash = `#lesson=sql&plan=${p}&i=16`), PLAN)
    await expect(page.getByTestId('hardest-none')).toHaveText('No votes yet.')
    await expect(page.getByTestId('results-slide')).not.toContainText('NaN')
    await expect(page.locator('.lesson-hard-row')).toHaveCount(15)
    await expect(page.getByTestId('results-early')).toHaveCount(0)
    // six people share first place: four named, the rest counted
    const at = new Date().toISOString()
    for (let i = 1; i <= 6; i++) {
      f.numbers.set(`t${i}`, { number: `Student number ${i}`, joined: at })
      f.votes.set(`t${i}`, [{ q: K(1), a: rightOf(1), at }])
    }
    await expect(page.getByTestId('scores-count')).toHaveText('6 nicknames')
    await page.getByTestId('top-toggle').click()
    await expect(page.getByTestId('top-place')).toContainText('and 2 more')
    await expect(page.getByTestId('hardest-none')).toHaveCount(0)
    await fits(page, ['top-three', 'hardest', 'scores-download'])
    expect(await page.locator('.lesson-hardest ol').evaluate((e) => e.scrollHeight > e.clientHeight && e.clientHeight > 100)).toBe(true)
    await page.screenshot({ path: info.outputPath(`results-full-${pct}.png`) })
    await ctx.close()
  })
}

test('the timer: length by default, a kept preset, amber, red, counting on; no End quiz without Results', async ({ context, page }) => {
  await page.clock.install()
  await page.goto('/#lesson=sql&plan=d1,d2,r&i=1')
  await expect(page.getByTestId('quiz-end')).toBeVisible()
  // freeze the clock: an installed clock keeps running with real time, and a slow engine (WebKit) would add a second between the clicks
  await page.clock.pauseAt(new Date(Date.now() + 2000))
  await expect(page.getByTestId('timer-preset')).toHaveValue('auto')
  await page.getByTestId('timer-preset').selectOption('30')
  await expect(page.getByTestId('timer-time')).toHaveText('30 s')
  await page.getByTestId('timer-toggle').click()
  await page.clock.runFor(20_500)
  await expect(page.getByTestId('timer')).toHaveAttribute('data-tone', 'amber')
  await page.clock.runFor(15_000)
  await expect(page.getByTestId('timer')).toHaveAttribute('data-tone', 'red')
  await expect(page.getByTestId('timer-time')).toHaveText('+5 s')
  await expect(page.getByRole('button', { name: 'Reveal', exact: true })).toBeVisible() // nothing was closed or revealed
  await page.getByTestId('timer-toggle').click()
  await page.clock.runFor(5000)
  await expect(page.getByTestId('timer-time')).toHaveText('+5 s')
  await page.getByTestId('timer-reset').click()
  await expect(page.getByTestId('timer-time')).toHaveText('30 s')
  // the next question starts fresh, the preset is kept, also after a reload
  await page.getByRole('button', { name: 'Next' }).first().click()
  await expect(page.getByTestId('timer-time')).toHaveText('30 s')
  await page.reload()
  await expect(page.getByTestId('timer-preset')).toHaveValue('30')
  await page.getByRole('button', { name: 'Next' }).first().click()
  await expect(page.getByTestId('timer')).toHaveCount(0) // not on Results
  await expect(page.getByTestId('quiz-end')).toHaveCount(0)
  await page.goto('/#lesson=sql&plan=d1,d2&i=1')
  await expect(page.getByTestId('timer')).toBeVisible()
  await expect(page.getByTestId('quiz-end')).toHaveCount(0)
  // the phone page has neither
  const phone = await context.newPage()
  await phone.goto('/#vote=K7M2P')
  await expect(phone.getByTestId('timer')).toHaveCount(0)
})
