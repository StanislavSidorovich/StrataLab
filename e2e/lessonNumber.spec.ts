// Student numbers in lesson voting (supabase/0007) on the production build, with the Supabase calls answered here (context.route, a
// small stand-in with 0007's rules): the teacher's "Ask for student number" box at 1366x768, the phone's number screen at 375 wide
// (spaces, the hint, reload, Change until the first vote, a locked number), the scores CSV on the results slide, a project without
// 0007 (anonymous, and the teacher is told), and the box left off (today's flow, no question asked).
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const SECRET = '11111111-2222-4333-8444-555555555555'
const CODE = 'K7M2P'

interface Fake {
  no0007: boolean
  ask: boolean
  q: { key: string | null; label: string | null; open: boolean }
  closed: Record<string, string>
  numbers: Map<string, { number: string; joined: string }>
  votes: Map<string, { q: string; a: string; at: string }[]>
  calls: { fn: string; body: Record<string, unknown> }[]
}

async function fakeServer(ctx: BrowserContext, opts: Partial<Pick<Fake, 'no0007' | 'ask'>> = {}, shared?: Fake): Promise<Fake> {
  const f: Fake = shared ?? { no0007: false, ask: false, q: { key: null, label: null, open: false }, closed: {}, numbers: new Map(), votes: new Map(), calls: [], ...opts }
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
        return route.fulfill({ json: { q_key: f.q.key, q_label: f.q.label, open: f.q.open, counts: { A: 0, B: 0, C: 0, D: 0 }, total: 0, ...(f.no0007 ? {} : { ask_number: f.ask }) } })
      case 'lesson_room_summary':
        return route.fulfill({ json: [] })
      case 'lesson_cast_vote': {
        if (!f.q.open || f.q.key !== body.p_q_key) return route.fulfill({ json: 'closed' })
        const list = (f.votes.get(body.p_token) ?? []).filter((v) => v.q !== body.p_q_key)
        f.votes.set(body.p_token, [...list, { q: body.p_q_key, a: body.p_letter, at: now }])
        return route.fulfill({ json: 'ok' })
      }
      case 'lesson_set_ask_number':
        if (f.no0007) return route.fulfill(missing)
        f.ask = body.p_ask
        return route.fulfill({ json: 'ok' })
      case 'lesson_set_number': {
        if (f.no0007) return route.fulfill(missing)
        const n = String(body.p_number).replace(/\s/g, '')
        if (!/^20\d{6}$/.test(n)) return route.fulfill({ json: 'invalid' })
        if (!f.ask) return route.fulfill({ json: 'not_asked' })
        const old = f.numbers.get(body.p_token)
        if (old && old.number !== n && (f.votes.get(body.p_token) ?? []).length > 0) return route.fulfill({ json: 'locked' })
        f.numbers.set(body.p_token, { number: n, joined: old?.joined ?? now })
        return route.fulfill({ json: 'ok' })
      }
      case 'lesson_scores': {
        if (f.no0007) return route.fulfill(missing)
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

test.describe('student numbers', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('teacher asks, phones give numbers, the results slide downloads the scores', async ({ browser, context, page }, info) => {
    const f = await fakeServer(context)
    await page.goto('/#lesson=sql&plan=d7,d8,r&i=1')
    const box = page.getByTestId('room-ask-number')
    await expect(box).not.toBeChecked() // off by default
    await box.check()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await expect(page.getByTestId('room-numbers')).toBeVisible()
    expect(f.ask).toBe(true)
    // the ask goes out before the room is shown, so no phone joins it anonymous
    const order = f.calls.map((c) => c.fn)
    expect(order.indexOf('lesson_set_ask_number')).toBeLessThan(order.indexOf('lesson_room_state'))
    await page.screenshot({ path: info.outputPath('teacher-1366.png') })

    // phone 1: the number screen comes first
    const p1 = await phone(context)
    await p1.goto(`/#vote=${CODE}`)
    await expect(p1.getByTestId('vote-number-form')).toBeVisible()
    await expect(p1.getByText('Your number goes to your lecturer only, for extra credit.')).toBeVisible()
    await expect(p1.getByTestId('vote-number-input')).toHaveAttribute('inputmode', 'numeric')
    await p1.getByTestId('vote-number-input').fill('2026')
    await expect(p1.getByTestId('vote-number-hint')).toHaveText('8 digits, you have 4.')
    await expect(p1.getByTestId('vote-number-send')).toBeDisabled()
    await p1.getByTestId('vote-number-input').fill('2026 0259')
    await expect(p1.getByTestId('vote-number-hint')).toHaveCount(0)
    await p1.screenshot({ path: info.outputPath('phone-number-375.png') })
    await p1.getByTestId('vote-number-send').click()
    await expect(p1.getByTestId('vote-number')).toContainText('20260259')
    expect(f.calls.find((c) => c.fn === 'lesson_set_number')?.body.p_number).toBe('20260259')
    expect(await p1.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    // reload mid-quiz: no second ask, the number stays
    await p1.reload()
    await expect(p1.getByTestId('vote-B')).toBeVisible()
    await expect(p1.getByTestId('vote-number-form')).toHaveCount(0)
    // Change until the first vote, then gone
    await p1.getByTestId('vote-number-change').click()
    await expect(p1.getByTestId('vote-number-input')).toHaveValue('20260259')
    await p1.getByTestId('vote-number-cancel').click()
    await p1.getByTestId('vote-B').click()
    await expect(p1.getByTestId('vote-received')).toBeVisible()
    await expect(p1.getByTestId('vote-number-change')).toHaveCount(0)
    await p1.screenshot({ path: info.outputPath('phone-voted-375.png') })

    // phone 2 (another device: its own storage) votes wrong
    const ctx2 = await browser.newContext({ serviceWorkers: 'block' })
    await fakeServer(ctx2, {}, f)
    const p2 = await phone(ctx2)
    await p2.goto(`/#vote=${CODE}`)
    await p2.getByTestId('vote-number-input').fill('20260300')
    await p2.getByTestId('vote-number-send').click()
    await p2.getByTestId('vote-A').click()
    await expect(p2.getByTestId('vote-received')).toBeVisible()

    // Reveal step 1, go to the results slide, download
    await page.getByRole('button', { name: 'Reveal', exact: true }).click()
    await expect.poll(() => Object.keys(f.closed)).toContain('d7')
    await page.goto('/#lesson=sql&plan=d7,d8,r&i=3')
    await expect(page.getByTestId('results-slide')).toBeVisible()
    await expect(page.getByTestId('scores-count')).toHaveText('2 student numbers')
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('scores-download').click()])
    expect(dl.suggestedFilename()).toMatch(/^lesson-K7M2P-scores-\d{4}-\d\d-\d\d\.csv$/)
    const csv = await (await dl.createReadStream()).toArray().then((b) => Buffer.concat(b).toString('utf8'))
    const lines = csv.replace(/^﻿/, '').trim().split('\r\n')
    expect(lines[0]).toBe('"Student number";"Correct";"Answered";"Seen";"Percent";"Step 1 (d7)";"Step 2 (d8)";"Same number on 2+ phones"')
    // d7's right answer is A: phone 2 is right, phone 1 (B) is wrong
    expect(lines.slice(1).sort()).toEqual(['"20260259";"0";"1";"1";"0";"0";"";""', '"20260300";"1";"1";"1";"100";"1";"";""'])
    await page.screenshot({ path: info.outputPath('results-1366.png') })
  })

  test('a number cannot change after the first vote (the server says locked)', async ({ context }) => {
    const f = await fakeServer(context, { ask: true })
    f.q = { key: 'd7', label: 'Step 1 of 3', open: true }
    const p = await phone(context)
    await p.goto(`/#vote=${CODE}`)
    await p.getByTestId('vote-number-input').fill('20260259')
    await p.getByTestId('vote-number-send').click()
    await p.getByTestId('vote-C').click()
    await expect(p.getByTestId('vote-received')).toBeVisible()
    // a second number from the same phone: the page offers no Change, and the server refuses it anyway
    const token = [...f.numbers.keys()][0]
    const r = await p.evaluate(async ([t]) => {
      const res = await fetch('https://lueignziprnjnjiixdsh.supabase.co/rest/v1/rpc/lesson_set_number', { method: 'POST', body: JSON.stringify({ p_code: 'K7M2P', p_token: t, p_number: '20269999' }) })
      return res.json()
    }, [token])
    expect(r).toBe('locked')
    expect(f.numbers.get(token)?.number).toBe('20260259')
  })

  test('without 0007: the room is anonymous, the teacher is told, the phone never asks', async ({ context, page }) => {
    await fakeServer(context, { no0007: true })
    await page.goto('/#lesson=sql&plan=d7,r&i=1')
    await page.getByTestId('room-ask-number').check()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await expect(page.getByTestId('room-numbers-note')).toHaveText('Student numbers need supabase/0007 in Supabase. This room is anonymous.')
    const p = await phone(context)
    await p.goto(`/#vote=${CODE}`)
    await expect(p.getByTestId('vote-A')).toBeVisible()
    await expect(p.getByTestId('vote-number-form')).toHaveCount(0)
    await page.goto('/#lesson=sql&plan=d7,r&i=2')
    await expect(page.getByTestId('scores-none')).toContainText('run supabase/0007')
  })

  test('box off: today’s flow, no number asked, no scores block', async ({ context, page }) => {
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
