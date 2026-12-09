// Nicknames in lesson voting (supabase/0007 + 0008; ASK_MODE 'nickname') on the production build, with the Supabase calls answered
// here (context.route, a small stand-in with their rules): the teacher's "Ask for nickname" box at 1366x768, the phone's nickname
// screen at 375 wide (empty, blank, too long, reload, Change until the first vote, a locked name), the same name on two phones, the
// scores CSV and "Show top 3" on the results slide, a project without 0008 (anonymous, and the teacher is told), the box left off.
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const SECRET = '11111111-2222-4333-8444-555555555555'
const CODE = 'K7M2P'

interface Fake {
  no0008: boolean
  ask: boolean
  q: { key: string | null; label: string | null; open: boolean }
  closed: Record<string, string>
  numbers: Map<string, { number: string; joined: string }>
  votes: Map<string, { q: string; a: string; at: string }[]>
  calls: { fn: string; body: Record<string, unknown> }[]
}

async function fakeServer(ctx: BrowserContext, opts: Partial<Pick<Fake, 'no0008' | 'ask'>> = {}, shared?: Fake): Promise<Fake> {
  const f: Fake = shared ?? { no0008: false, ask: false, q: { key: null, label: null, open: false }, closed: {}, numbers: new Map(), votes: new Map(), calls: [], ...opts }
  const missing = { status: 404, body: '{"code":"PGRST202","message":"Could not find the function"}' }
  await ctx.route('**/rest/v1/rpc/**', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop()!
    const body = JSON.parse(route.request().postData() ?? '{}')
    f.calls.push({ fn, body })
    const now = new Date().toISOString()
    switch (fn) {
      case 'lesson_create_room':
        return route.fulfill({ json: { code: CODE, secret: SECRET } })
      case 'lesson_set_question':
        f.q = { key: body.p_q_key, label: body.p_q_label, open: !(body.p_q_key in f.closed) }
        return route.fulfill({ json: 'ok' })
      case 'lesson_reveal':
        f.closed[body.p_q_key] = now
        if (f.q.key === body.p_q_key) f.q.open = false
        return route.fulfill({ json: 'ok' })
      case 'lesson_room_state':
        return route.fulfill({ json: { q_key: f.q.key, q_label: f.q.label, open: f.q.open, counts: { A: 0, B: 0, C: 0, D: 0 }, total: 0, ask_number: f.ask } })
      case 'lesson_room_summary':
        return route.fulfill({ json: [] })
      case 'lesson_cast_vote': {
        if (!f.q.open || f.q.key !== body.p_q_key) return route.fulfill({ json: 'closed' })
        const list = (f.votes.get(body.p_token) ?? []).filter((v) => v.q !== body.p_q_key)
        f.votes.set(body.p_token, [...list, { q: body.p_q_key, a: body.p_letter, at: now }])
        return route.fulfill({ json: 'ok' })
      }
      case 'lesson_set_ask_number':
        f.ask = body.p_ask
        return route.fulfill({ json: 'ok' })
      case 'lesson_set_nickname': {
        if (f.no0008) return route.fulfill(missing)
        const n = String(body.p_nickname ?? '').replace(/\s+/g, ' ').trim()
        if (!body.p_code || !n || [...n].length > 20) return route.fulfill({ json: 'invalid' })
        if (!f.ask) return route.fulfill({ json: 'not_asked' })
        const old = f.numbers.get(body.p_token)
        if (old && old.number !== n && (f.votes.get(body.p_token) ?? []).length > 0) return route.fulfill({ json: 'locked' })
        f.numbers.set(body.p_token, { number: n, joined: old?.joined ?? now })
        return route.fulfill({ json: 'ok' })
      }
      case 'lesson_scores': {
        if (body.p_secret !== SECRET) return route.fulfill({ json: null })
        let device = 0
        return route.fulfill({
          json: {
            ask_number: f.ask,
            closed: Object.entries(f.closed).map(([q, at]) => ({ q, at })),
            students: [...f.numbers].map(([token, s]) => ({ device: ++device, number: s.number, joined: s.joined, votes: f.votes.get(token) ?? [], fills: [] })),
          },
        })
      }
    }
    return route.fulfill({ json: null })
  })
  return f
}

const phone = async (ctx: BrowserContext): Promise<Page> => {
  const p = await ctx.newPage()
  await p.setViewportSize({ width: 375, height: 812 })
  return p
}

test.describe('nicknames', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('teacher asks, phones pick nicknames, the results slide shows the top 3 and downloads the scores', async ({ browser, context, page }, info) => {
    const f = await fakeServer(context)
    await page.goto('/#lesson=sql&plan=d7,d8,r&i=1')
    const box = page.getByTestId('room-ask-number')
    await expect(box).not.toBeChecked() // off by default
    await expect(page.getByText('Ask for nickname')).toBeVisible()
    await box.check()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await expect(page.getByTestId('room-numbers')).toHaveText('Phones pick a nickname first.')
    expect(f.ask).toBe(true)
    // the ask goes out before the room is shown, so no phone joins it anonymous
    const order = f.calls.map((c) => c.fn)
    expect(order.indexOf('lesson_set_ask_number')).toBeLessThan(order.indexOf('lesson_room_state'))

    // phone 1: the nickname screen comes first; empty and blank are not accepted, Enter sends nothing
    const p1 = await phone(context)
    await p1.goto(`/#vote=${CODE}`)
    await expect(p1.getByText('Pick a nickname for the leaderboard')).toBeVisible()
    const input = p1.getByTestId('vote-number-input')
    const sent = () => f.calls.filter((c) => c.fn === 'lesson_set_nickname' && c.body.p_code).length
    await input.press('Enter')
    await expect(p1.getByTestId('vote-number-hint')).toHaveText('Type a nickname.')
    await input.fill('   ')
    await input.press('Enter')
    await expect(p1.getByTestId('vote-number-hint')).toHaveText('Type a nickname.')
    await expect(p1.getByTestId('vote-number-send')).toBeDisabled()
    await input.fill('x'.repeat(23))
    await expect(p1.getByTestId('vote-number-hint')).toHaveText('20 characters at most, you have 23.')
    await expect(p1.getByTestId('vote-number-send')).toBeDisabled()
    expect(sent()).toBe(0)
    await input.fill('  Ana  ')
    await expect(p1.getByTestId('vote-number-hint')).toHaveCount(0)
    await p1.screenshot({ path: info.outputPath('phone-nickname-375.png') })
    await input.press('Enter')
    await expect(p1.getByTestId('vote-number')).toContainText('Playing as Ana')
    expect(f.calls.find((c) => c.fn === 'lesson_set_nickname' && c.body.p_code)?.body.p_nickname).toBe('Ana')
    expect(await p1.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    // reload mid-quiz: no second ask; Change until the first vote, then gone
    await p1.reload()
    await expect(p1.getByTestId('vote-B')).toBeVisible()
    await expect(p1.getByTestId('vote-number-form')).toHaveCount(0)
    await p1.getByTestId('vote-number-change').click()
    await expect(input).toHaveValue('Ana')
    await p1.getByTestId('vote-number-cancel').click()
    await p1.getByTestId('vote-B').click() // wrong: d7's right answer is A
    await expect(p1.getByTestId('vote-received')).toBeVisible()
    await expect(p1.getByTestId('vote-number-change')).toHaveCount(0)

    // phone 2, the same nickname on another device, votes right
    const ctx2 = await browser.newContext({ serviceWorkers: 'block' })
    await fakeServer(ctx2, {}, f)
    const p2 = await phone(ctx2)
    await p2.goto(`/#vote=${CODE}`)
    await p2.getByTestId('vote-number-input').fill('Ana')
    await p2.getByTestId('vote-number-send').click()
    await p2.getByTestId('vote-A').click()
    await expect(p2.getByTestId('vote-received')).toBeVisible()

    await page.getByRole('button', { name: 'Reveal', exact: true }).click()
    await expect.poll(() => Object.keys(f.closed)).toContain('d7')
    await page.goto('/#lesson=sql&plan=d7,d8,r&i=3')
    await expect(page.getByTestId('scores-count')).toHaveText('2 nicknames')
    // no name on the projector until the teacher asks for it
    await expect(page.getByTestId('results-slide')).not.toContainText('Ana')
    await page.getByTestId('top-toggle').click()
    await expect(page.getByTestId('top-place')).toHaveCount(1)
    await expect(page.getByTestId('top-place')).toContainText('1st')
    await expect(page.getByTestId('top-place')).toContainText('Ana (2)')
    await expect(page.getByTestId('top-place')).toContainText('1/1')
    await page.screenshot({ path: info.outputPath('top3-1366.png') })
    await page.getByTestId('top-toggle').click()
    await expect(page.getByTestId('top-three')).toHaveCount(0)

    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('scores-download').click()])
    expect(dl.suggestedFilename()).toMatch(/^lesson-K7M2P-scores-\d{4}-\d\d-\d\d\.csv$/)
    const csv = await (await dl.createReadStream()).toArray().then((b) => Buffer.concat(b).toString('utf8'))
    const lines = csv.replace(/^\uFEFF/, '').trim().split('\r\n')
    expect(lines[0].replace(/;"\d+ questions? in [^"]*"$/, '')).toBe('"Nickname";"Correct";"Answered";"Seen";"Percent";"Step 1 (d7)";"Step 2 (d8)"')
    // then the time rows: "Median s" only when a poll saw a vote arrive; time on screen for the revealed step, blank for the other
    expect(lines.slice(1).filter((l) => !l.startsWith('"Median s"'))).toEqual([
      '"Ana";"0";"1";"1";"0";"0";""',
      '"Ana (2)";"1";"1";"1";"100";"1";""',
      expect.stringMatching(/^"Question s";"";"";"";"";"\d+";""$/),
      expect.stringMatching(/^"Average question s";"\d+";"";"";"";"";""$/),
    ])
  })

  test('top 3 with nobody, then with nobody right: a calm line, no podium', async ({ context, page }) => {
    const f = await fakeServer(context)
    await page.goto('/#lesson=sql&plan=d7,r&i=1')
    await page.getByTestId('room-ask-number').check()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await page.goto('/#lesson=sql&plan=d7,r&i=2')
    await page.getByTestId('top-toggle').click()
    await expect(page.getByTestId('top-none')).toHaveText('Nobody has picked a nickname yet.')
    f.numbers.set('t1', { number: 'Ben', joined: new Date().toISOString() })
    f.votes.set('t1', [{ q: 'd7', a: 'C', at: new Date().toISOString() }])
    await expect(page.getByTestId('top-none')).toHaveText('No correct answers yet, so no top 3.')
    await expect(page.getByTestId('top-three')).toHaveCount(0)
  })

  test('a nickname cannot change after the first vote (the server says locked)', async ({ context }) => {
    const f = await fakeServer(context, { ask: true })
    f.q = { key: 'd7', label: 'Step 1 of 3', open: true }
    const p = await phone(context)
    await p.goto(`/#vote=${CODE}`)
    await p.getByTestId('vote-number-input').fill('Ana')
    await p.getByTestId('vote-number-send').click()
    await p.getByTestId('vote-C').click()
    await expect(p.getByTestId('vote-received')).toBeVisible()
    await expect(p.getByTestId('vote-number-change')).toHaveCount(0)
    expect([...f.numbers.values()].map((n) => n.number)).toEqual(['Ana'])
  })

  test('a phone with storage refused still picks a nickname and votes', async ({ context }) => {
    const f = await fakeServer(context, { ask: true })
    f.q = { key: 'd7', label: 'Step 1 of 3', open: true }
    const p = await phone(context)
    await p.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('storage disabled') } })
    })
    await p.goto(`/#vote=${CODE}`)
    await p.getByTestId('vote-number-input').fill('Ana')
    await p.getByTestId('vote-number-send').click()
    await p.getByTestId('vote-C').click()
    await expect(p.getByTestId('vote-received')).toBeVisible()
    await expect(p.getByTestId('vote-number')).toContainText('Ana')
  })

  test('without 0008: the room is anonymous, the teacher is told, the phone never asks', async ({ context, page }) => {
    const f = await fakeServer(context, { no0008: true })
    await page.goto('/#lesson=sql&plan=d7,r&i=1')
    await page.getByTestId('room-ask-number').check()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await expect(page.getByTestId('room-numbers-note')).toHaveText('Nicknames need supabase/0008 in Supabase. This room is anonymous.')
    await expect(page.getByTestId('room-no-numbers')).toContainText('Ask for nicknames now')
    expect(f.ask).toBe(false)
    const p = await phone(context)
    await p.goto(`/#vote=${CODE}`)
    await expect(p.getByTestId('vote-A')).toBeVisible()
    await expect(p.getByTestId('vote-number-form')).toHaveCount(0)
    await page.goto('/#lesson=sql&plan=d7,r&i=2')
    await expect(page.getByTestId('scores-none')).toContainText('run supabase/0008')
  })

  test('box off: today’s flow, no nickname asked, no scores block', async ({ context, page }) => {
    const f = await fakeServer(context)
    await page.goto('/#lesson=sql&plan=basics-join&i=2')
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await expect(page.getByTestId('room-numbers')).toHaveCount(0)
    expect(f.calls.some((c) => c.fn === 'lesson_set_ask_number')).toBe(false)
    const p = await phone(context)
    await p.goto(`/#vote=${CODE}`)
    await expect(p.getByTestId('vote-A')).toBeVisible()
    await expect(p.getByTestId('vote-number')).toHaveCount(0)
    await page.goto('/#lesson=sql&plan=basics-join&i=12')
    await expect(page.getByTestId('results-slide')).toBeVisible()
    await expect(page.getByTestId('scores-block')).toHaveCount(0)
    await expect(page.getByTestId('scores-none')).toHaveCount(0)
  })

  test('no connection with the box on: hands, and the results slide says there are no scores', async ({ context, page }) => {
    await context.route('**/rest/v1/rpc/**', (r) => r.abort())
    await page.goto('/#lesson=sql&plan=d7,r&i=1')
    await page.getByTestId('room-ask-number').check()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-notice')).toContainText('Could not start phone voting')
    await page.goto('/#lesson=sql&plan=d7,r&i=2')
    await expect(page.getByTestId('scores-none')).toContainText('No scores: phone voting is not running')
  })
})
