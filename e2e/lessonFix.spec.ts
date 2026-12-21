// "Fix the query" in a live lesson on the production build, with the Supabase calls answered here (the pattern of lessonPack.spec.ts).
// The teacher opens the step, two simulated phones (375 px) join with nicknames, one repairs the query: the board counts 1 of 2. The
// other tries wrong, empty and destructive texts (nothing is sent), then solves with the network down and the vote arrives on retry.
// At 1366x768 with Windows scaling 125% and 150% the slide fits one screen, before and after Reveal.
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const SECRET = '11111111-2222-4333-8444-555555555555'
const CODE = 'K7M2P'
const SHOTS = process.env.FIX_SHOTS

interface Fake {
  q: { key: string | null; label: string | null; open: boolean }
  ask: boolean
  /** phones whose votes do not get through */
  down: Set<string>
  casts: { token: string; key: string; letter: string }[]
  students: Map<string, { number: string; joined: string }>
  votes: Map<string, { q: string; a: string; at: string }[]>
}

const newFake = (): Fake => ({ q: { key: null, label: null, open: false }, ask: false, down: new Set(), casts: [], students: new Map(), votes: new Map() })

async function serve(ctx: BrowserContext, f: Fake, who = 'teacher') {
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
        f.q = { key: body.p_q_key, label: body.p_q_label, open: !!body.p_q_key && body.p_q_key !== 'r' }
        return route.fulfill({ json: 'ok' })
      case 'lesson_reveal':
        if (f.q.key === body.p_q_key) f.q.open = false
        return route.fulfill({ json: 'ok' })
      case 'lesson_room_state': {
        const c = counts(f.q.key ?? '')
        return route.fulfill({ json: { q_key: f.q.key, q_label: f.q.label, open: f.q.open, counts: c, total: Object.values(c).reduce((a, b) => a + b, 0), ask_number: f.ask } })
      }
      case 'lesson_set_ask_number':
        f.ask = body.p_ask
        return route.fulfill({ json: 'ok' })
      case 'lesson_set_nickname':
        if (!body.p_code) return route.fulfill({ json: 'invalid' })
        f.students.set(body.p_token, { number: body.p_nickname, joined: new Date().toISOString() })
        return route.fulfill({ json: 'ok' })
      case 'lesson_cast_vote': {
        if (f.down.has(who)) return route.abort()
        f.casts.push({ token: body.p_token, key: body.p_q_key, letter: body.p_letter })
        if (!f.q.open || f.q.key !== body.p_q_key) return route.fulfill({ json: 'closed' })
        const mine = f.votes.get(body.p_token) ?? []
        if (!mine.some((v) => v.q === body.p_q_key)) f.votes.set(body.p_token, [...mine, { q: body.p_q_key, a: body.p_letter, at: new Date().toISOString() }])
        return route.fulfill({ json: 'ok' })
      }
      case 'lesson_scores': {
        let device = 0
        return route.fulfill({ json: { ask_number: f.ask, closed: [], students: [...f.students].map(([t, s]) => ({ device: ++device, number: s.number, joined: s.joined, votes: f.votes.get(t) ?? [], fills: [] })) } })
      }
    }
    return route.fulfill({ json: null })
  })
}

const errorsOf = (page: Page, out: string[]) => {
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_FAILED|CORS request did not succeed/.test(m.text()) && out.push(`console: ${m.text()}`))
}

/** Nothing of the slide runs past the screen. */
async function fits(page: Page) {
  const over = await page.evaluate(() => {
    const root = document.querySelector('.lesson-root')!
    return { down: root.scrollHeight - root.clientHeight, sideways: root.scrollWidth - root.clientWidth }
  })
  expect(over.down, 'the slide fits the screen').toBeLessThanOrEqual(1)
  expect(over.sideways, 'nothing sideways').toBeLessThanOrEqual(1)
}

test('fix the query: one phone solves, the board counts 1 of 2; a lost network retries', async ({ browser, baseURL }) => {
  const f = newFake()
  const errors: string[] = []
  const teacher = await browser.newContext({ viewport: { width: 1093, height: 614 }, serviceWorkers: 'block', baseURL })
  await serve(teacher, f)
  const board = await teacher.newPage()
  errorsOf(board, errors)
  await board.goto('/#lesson=sql&plan=x1,x2')
  await expect(board.getByTestId('fix-broken')).toContainText('INNER JOIN')
  await expect(board.getByTestId('fix-want').locator('tbody tr')).toHaveCount(6)
  await expect(board.getByTestId('fix-need-phones')).toBeVisible()
  await expect(board.getByTestId('room-start')).toHaveText('Open on phones')
  await expect(board.getByTestId('fix-need-phones')).toContainText('then Open on phones:')
  await board.getByTestId('room-ask-number').check()
  await board.getByTestId('room-start').click()
  await expect(board.getByTestId('room-code')).toHaveText(CODE)
  await expect(board.getByTestId('fix-count')).toContainText('Solved: 0')

  const phones: Page[] = []
  for (const name of ['Ana', 'Ben']) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', baseURL })
    await serve(ctx, f, name)
    const page = await ctx.newPage()
    errorsOf(page, errors)
    await page.goto(`/#vote=${CODE}`)
    await page.getByTestId('vote-number-input').fill(name)
    await page.getByTestId('vote-number-send').click()
    await expect(page.getByTestId('fix-editor')).toHaveValue(/INNER JOIN/)
    await expect(page.getByTestId('vote-A')).toHaveCount(0)
    phones.push(page)
  }
  const [ana, ben] = phones
  await expect(board.getByTestId('fix-count')).toHaveText('Solved: 0 of 2')
  for (const p of [board, ana]) expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  // Ben: the starting query, then nothing, then a statement that is refused: nothing is sent
  await expect(ben.getByTestId('fix-check')).toBeEnabled({ timeout: 120_000 })
  await ben.getByTestId('fix-check').click()
  await expect(ben.getByTestId('fix-message')).toContainText('still the starting query')
  await ben.getByTestId('fix-editor').fill('   ')
  await ben.getByTestId('fix-check').click()
  await expect(ben.getByTestId('fix-message')).toContainText('Type a query first.')
  await ben.getByTestId('fix-editor').fill('DROP TABLE demo.orders')
  await ben.getByTestId('fix-check').click()
  await expect(ben.getByTestId('fix-message')).toContainText('Only a SELECT')
  expect(f.casts).toEqual([])

  // Ana repairs it and presses Check twice: one vote
  await expect(ana.getByTestId('fix-check')).toBeEnabled({ timeout: 120_000 })
  const start = await ana.getByTestId('fix-editor').inputValue()
  const fixed = start.replace('INNER', 'left')
  await ana.getByTestId('fix-editor').fill(fixed)
  await ana.getByTestId('fix-check').click()
  await expect(ana.getByTestId('fix-solved')).toContainText('Your teacher has it.')
  await ana.getByTestId('fix-check').click()
  await expect(ana.getByTestId('fix-result').locator('tbody tr')).toHaveCount(6)
  expect(f.casts.map((c) => `${c.key} ${c.letter}`)).toEqual(['x1 A'])
  await expect(board.getByTestId('fix-count')).toHaveText('Solved: 1 of 2')
  await expect(board.getByTestId('fix-first')).toHaveText('First: Ana')
  if (SHOTS) await board.screenshot({ path: `${SHOTS}/fix-room-board-125.png` })
  if (SHOTS) await ana.screenshot({ path: `${SHOTS}/fix-room-phone-375.png`, fullPage: true })

  // a reload keeps the edited query and the solved state, and sends nothing again
  await ana.reload()
  await expect(ana.getByTestId('fix-editor')).toHaveValue(fixed)
  await expect(ana.getByTestId('fix-solved')).toContainText('Your teacher has it.')

  // the slide fits at 125% and 150%
  await fits(board)
  await board.setViewportSize({ width: 911, height: 512 })
  await fits(board)
  if (SHOTS) await board.screenshot({ path: `${SHOTS}/fix-room-board-150.png` })
  await board.setViewportSize({ width: 1093, height: 614 })

  // Ben solves it while his vote cannot get through, then the network is back
  f.down.add('Ben')
  await ben.getByTestId('fix-editor').fill(start.replace('INNER', 'LEFT OUTER'))
  await ben.getByTestId('fix-check').click()
  await expect(ben.getByTestId('fix-solved')).toContainText('Not sent yet')
  await expect(board.getByTestId('fix-count')).toHaveText('Solved: 1 of 2')
  f.down.delete('Ben')
  await expect(ben.getByTestId('fix-solved')).toContainText('Your teacher has it.')
  await expect(board.getByTestId('fix-count')).toHaveText('Solved: 2 of 2')
  await expect(board.getByTestId('fix-first')).toHaveText('First: Ana, Ben')

  // Reveal: the repaired query and why; the phones see the closed screen
  await board.getByTestId('fix-reveal').click()
  await expect(board.getByTestId('fix-answer')).toContainText('LEFT JOIN')
  await expect(board.getByTestId('fix-why')).toBeVisible()
  await expect(ben.getByTestId('vote-state')).toHaveAttribute('data-state', 'closed')
  await expect(ben.getByTestId('vote-state')).toContainText('You solved it')
  await fits(board)
  if (SHOTS) await board.screenshot({ path: `${SHOTS}/fix-room-board-revealed-125.png` })
  await board.setViewportSize({ width: 911, height: 512 })
  await fits(board)
  await board.setViewportSize({ width: 1093, height: 614 })

  // the second step: a late phone state starts from its own broken query; its error is said as SQL Server says it
  await board.getByRole('button', { name: 'Next' }).first().click()
  await expect(ben.getByTestId('fix-editor')).toHaveValue(/WHERE COUNT/)
  await expect(ben.getByTestId('fix-check')).toBeEnabled({ timeout: 120_000 })
  await ben.getByTestId('fix-run').click()
  await expect(ben.getByTestId('fix-message')).toBeVisible()
  await ben.getByTestId('fix-editor').fill((await ben.getByTestId('fix-editor').inputValue()).replace('WHERE', 'HAVING'))
  await ben.getByTestId('fix-check').click()
  await expect(ben.getByTestId('fix-solved')).toContainText('Your teacher has it.')
  await expect(board.getByTestId('fix-count')).toHaveText('Solved: 1 of 2')
  await fits(board)

  expect(errors).toEqual([])
  for (const p of phones) await p.context().close()
  await teacher.close()
})

test('fix the query: the plan builder lists it and puts it in the link', async ({ page }) => {
  await page.goto('/#lesson=sql')
  await page.getByTestId('plan-pick-x1').check()
  await page.getByTestId('plan-pick-x2').check()
  await expect(page.getByTestId('plan-link')).toHaveValue(/#lesson=sql&plan=x1,x2$/)
})

test('fix the query: the button follows the step, one room for the fix and the quiz question', async ({ browser, baseURL }) => {
  const f = newFake()
  const teacher = await browser.newContext({ viewport: { width: 1536, height: 864 }, serviceWorkers: 'block', baseURL })
  await serve(teacher, f)
  const board = await teacher.newPage()
  const errors: string[] = []
  errorsOf(board, errors)
  await board.goto('/#lesson=sql&plan=x1,w1')
  const start = board.getByTestId('room-start')
  await expect(start).toHaveText('Open on phones')
  if (SHOTS) await board.screenshot({ path: `${SHOTS}/fix-button-1536.png` })
  await board.getByRole('button', { name: 'Next' }).first().click()
  await expect(start).toHaveText('Start phone voting')
  await board.getByRole('button', { name: 'Previous' }).first().click()
  await start.click()
  await expect(board.getByTestId('room-code')).toHaveText(CODE)
  await expect.poll(() => f.q.key).toBe('x1')
  await board.getByRole('button', { name: 'Next' }).first().click()
  await expect(board.getByTestId('room-code')).toHaveText(CODE)
  await expect.poll(() => f.q.key).toBe('w1')
  expect(errors).toEqual([])
  await teacher.close()
})

test('fix the query: the two easy steps are solved on a phone', async ({ browser, baseURL }) => {
  const f = newFake()
  const errors: string[] = []
  const teacher = await browser.newContext({ viewport: { width: 1093, height: 614 }, serviceWorkers: 'block', baseURL })
  await serve(teacher, f)
  const board = await teacher.newPage()
  errorsOf(board, errors)
  await board.goto('/#lesson=sql&plan=x3,x4')
  await expect(board.getByTestId('fix-want').locator('tbody tr')).toHaveCount(6)
  await board.getByTestId('room-start').click()
  await expect(board.getByTestId('room-code')).toHaveText(CODE)
  await fits(board)

  const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', baseURL })
  await serve(ctx, f, 'Ana')
  const phone = await ctx.newPage()
  errorsOf(phone, errors)
  await phone.goto(`/#vote=${CODE}`)
  for (const [from, to, rows] of [['AND', 'OR', 6], ['o.order_id =', 'o.customer_id =', 5]] as const) {
    await expect(phone.getByTestId('fix-editor')).toHaveValue(new RegExp(from))
    await expect(phone.getByTestId('fix-check')).toBeEnabled({ timeout: 120_000 })
    await phone.getByTestId('fix-editor').fill((await phone.getByTestId('fix-editor').inputValue()).replace(from, to))
    await phone.getByTestId('fix-check').click()
    await expect(phone.getByTestId('fix-solved')).toContainText('Your teacher has it.')
    await expect(phone.getByTestId('fix-result').locator('tbody tr')).toHaveCount(rows)
    expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await board.getByTestId('fix-reveal').click()
    await expect(board.getByTestId('fix-answer').locator('mark')).toHaveText(to === 'OR' ? 'OR' : 'customer_id')
    await fits(board)
    if (to === 'OR') await board.getByRole('button', { name: 'Next' }).first().click()
  }
  expect(errors).toEqual([])
  await ctx.close()
  await teacher.close()
})

// the lesson's own steps (x3, x4) and x2 fit one screen with the tables open; x1 (the longest query) and x4 after Reveal at 1280x720 scroll
// by a few lines of the tables, which come last
const TABLES: Record<string, string[]> = { x1: ['customers', 'orders'], x2: ['orders'], x3: ['products'], x4: ['orders', 'customers'] }

for (const [width, height] of [[1536, 864], [1280, 720]]) {
  test(`fix the query: the tables stand under the step on one screen, ${width}x${height}`, async ({ browser, baseURL }) => {
    const f = newFake()
    const teacher = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', baseURL })
    await serve(teacher, f)
    const board = await teacher.newPage()
    const errors: string[] = []
    errorsOf(board, errors)
    await board.goto('/#lesson=sql&plan=x1,x2,x3,x4')
    await board.getByTestId('room-ask-number').check()
    await board.getByTestId('room-start').click()
    await expect(board.getByTestId('room-code')).toHaveText(CODE)
    for (const [id, names] of Object.entries(TABLES)) {
      const tables = board.getByTestId('fix-tables')
      await expect(tables.locator('summary')).toHaveText(`Tables used: ${names.join(', ')}`)
      await expect(tables.locator('.pack-sample')).toHaveCount(names.length)
      for (const n of names) await expect(tables.locator(`.pack-sample[data-table="${n}"] tbody tr`)).toHaveCount(3, { timeout: 120_000 })
      if (SHOTS) await board.screenshot({ path: `${SHOTS}/fix-tables-${id}-${width}.png` })
      for (const t of ['fix-broken', 'fix-want', 'fix-counter']) await expect(board.getByTestId(t)).toBeInViewport({ ratio: 0.99 })
      if (id !== 'x1') await fits(board)
      await board.getByTestId('fix-reveal').click()
      await expect(board.getByTestId('fix-why')).toBeVisible()
      for (const t of ['fix-answer', 'fix-want', 'fix-counter', 'fix-why']) await expect(board.getByTestId(t)).toBeInViewport({ ratio: 0.99 })
      if (id === 'x2' || id === 'x3' || (id === 'x4' && width === 1536)) await fits(board)
      if (SHOTS) await board.screenshot({ path: `${SHOTS}/fix-tables-${id}-${width}-revealed.png` })
      if (id !== 'x4') await board.getByRole('button', { name: 'Next' }).first().click()
    }
    expect(errors).toEqual([])
    await teacher.close()
  })
}
