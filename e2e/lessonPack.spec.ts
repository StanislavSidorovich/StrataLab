// A lesson question pack (docs/lesson-pack-spec.md) on the production build, with the Supabase calls answered here (a small stand-in, as
// in lessonNumber.spec.ts): the teacher opens the example pack file (our own demo shop questions), the check on open, ★ questions
// ticked, two unticked, Start; a phone gives a nickname and votes and sees only its letter (it never loads the pack); the results slide's
// scores CSV counts the pack steps; a reload keeps the pack; a plan link without the pack asks for it; a pack link opens it; a damaged
// link and a broken file say what is wrong.
import { readFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { encodePack } from '../src/core/lessonPack'

const SECRET = '11111111-2222-4333-8444-555555555555'
const CODE = 'K7M2P'
const FIXTURE = 'tests/fixtures/lesson-pack-demo.json'
const K = (n: number) => `p:demo-shop-quiz:${n}`

interface Fake {
  q: { key: string | null; label: string | null; open: boolean }
  ask: boolean
  closed: Record<string, string>
  numbers: Map<string, { number: string; joined: string }>
  votes: Map<string, { q: string; a: string; at: string }[]>
  keys: string[]
}

async function fakeServer(ctx: BrowserContext): Promise<Fake> {
  const f: Fake = { q: { key: null, label: null, open: false }, ask: false, closed: {}, numbers: new Map(), votes: new Map(), keys: [] }
  await ctx.route('**/rest/v1/rpc/**', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop()!
    const body = JSON.parse(route.request().postData() ?? '{}')
    const now = new Date().toISOString()
    switch (fn) {
      case 'lesson_create_room':
        return route.fulfill({ json: { code: CODE, secret: SECRET } })
      case 'lesson_set_question':
        // supabase/0001's rule for a key: 1 to 40 characters of [A-Za-z0-9:_-]
        if (body.p_q_key !== null && !/^[A-Za-z0-9:_-]{1,40}$/.test(body.p_q_key)) return route.fulfill({ json: 'invalid' })
        f.keys.push(body.p_q_key)
        f.q = { key: body.p_q_key, label: body.p_q_label, open: !(body.p_q_key in f.closed) }
        return route.fulfill({ json: 'ok' })
      case 'lesson_reveal':
        f.closed[body.p_q_key] = now
        if (f.q.key === body.p_q_key) f.q.open = false
        return route.fulfill({ json: 'ok' })
      case 'lesson_room_state':
        return route.fulfill({ json: { q_key: f.q.key, q_label: f.q.label, open: f.q.open, counts: { A: 0, B: 0, C: 0, D: 0 }, total: 0, ask_number: f.ask } })
      case 'lesson_room_summary': {
        // per question, the letters as the server keeps them (it accepts A to D for any question)
        const by = new Map<string, Record<string, number>>()
        for (const list of f.votes.values()) for (const v of list) by.set(v.q, { ...(by.get(v.q) ?? { A: 0, B: 0, C: 0, D: 0 }), [v.a]: (by.get(v.q)?.[v.a] ?? 0) + 1 })
        return route.fulfill({ json: [...by].map(([q_key, counts]) => ({ q_key, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) })) })
      }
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
        if (!body.p_code) return route.fulfill({ json: 'invalid' })
        const n = String(body.p_nickname).trim()
        f.numbers.set(body.p_token, { number: n, joined: f.numbers.get(body.p_token)?.joined ?? now })
        return route.fulfill({ json: 'ok' })
      }
      case 'lesson_scores': {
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

/** Page errors and console errors of a page, to fail on any. */
function errorsOf(page: Page): string[] {
  const out: string[] = []
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && out.push(`console: ${m.text()}`))
  return out
}

test.describe('lesson question pack', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('open the file, untick two, start, a phone votes, results and scores CSV, reload keeps the pack', async ({ context, page }, info) => {
    const errors = errorsOf(page)
    const f = await fakeServer(context)
    await page.goto('/#lesson=sql')
    await expect(page.getByTestId('plan-builder')).toBeVisible()
    await page.getByTestId('pack-file').setInputFiles(FIXTURE)
    await expect(page.getByTestId('pack-title')).toHaveText('Demo shop quiz (example pack)')
    await expect(page.getByTestId('pack-ticked')).toHaveText('4 of 6 ticked') // the ★ ones
    // the check on open runs every option on the demo shop (q2's D runs here and only SQL Server refuses it: no false alarm)
    await expect(page.getByTestId('pack-check')).toHaveText('Checked: every option with a query runs as the pack says.', { timeout: 120_000 })
    await page.getByTestId(`plan-pick-${K(2)}`).uncheck()
    await page.getByTestId(`plan-pick-${K(3)}`).uncheck()
    await expect(page.getByTestId('pack-ticked')).toHaveText('2 of 6 ticked')
    // a pack opens with the model slide first and Results last ticked (v0.95.0); this walk starts on the question
    await expect(page.getByTestId('plan-pick-s')).toBeChecked()
    await expect(page.getByTestId('plan-pick-r')).toBeChecked()
    await page.getByTestId('plan-pick-s').uncheck()
    await expect(page.getByTestId('plan-link')).toHaveValue(new RegExp(`#lesson=sql&plan=${K(1)},${K(4)},r$`))
    await page.screenshot({ path: info.outputPath('builder-1366.png') })
    await page.getByTestId('plan-open').click()
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 1 of 3')
    await expect(page.getByText('How many customers does the shop have?')).toBeVisible()

    // phone voting with nicknames
    await page.getByTestId('room-ask-number').check()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await expect.poll(() => f.q.key).toBe(K(1))
    const phone = await context.newPage()
    const phoneErrors = errorsOf(phone)
    await phone.setViewportSize({ width: 375, height: 812 })
    await phone.goto(`/#vote=${CODE}`)
    await phone.getByTestId('vote-number-input').fill('Ana')
    await phone.getByTestId('vote-number-send').click()
    await phone.getByTestId('vote-A').click() // right (q1: A)
    await expect(phone.getByTestId('vote-received')).toBeVisible()
    await expect(phone.getByText('How many customers')).toHaveCount(0) // the phone has the step, never the question
    await expect(phone.getByTestId('vote-tables')).toHaveCount(0)
    await page.getByRole('button', { name: 'Reveal', exact: true }).click()
    await expect(page.getByTestId('lesson-answer-page')).toContainText('A is right.')
    // the phone has no answer key for a pack step: its own letter and "look at the screen", never a wrong verdict
    await expect(phone.getByTestId('vote-state')).toHaveAttribute('data-state', 'closed')
    await expect(phone.getByTestId('vote-state')).toContainText('Closed, look at the screen.')
    await expect(phone.getByTestId('vote-state')).toContainText('Your vote: A')
    await expect(phone.getByTestId('phone-verdict')).toHaveCount(0)
    await phone.screenshot({ path: info.outputPath('phone-closed-375.png') })

    // step 2: the UPDATE question; the phone votes wrong; the right UPDATE runs on Reveal inside a rolled-back transaction
    await page.getByRole('button', { name: 'Next' }).first().click()
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 2 of 3')
    await expect.poll(() => f.q.key).toBe(K(4))
    await phone.getByTestId('vote-B').click()
    await expect(phone.getByTestId('vote-received')).toBeVisible()
    await page.getByRole('button', { name: 'Reveal', exact: true }).click()
    await expect(page.getByTestId('lesson-answer-page')).toContainText('D is right.')
    await expect(page.getByTestId('lesson-answer-page')).not.toContainText('Error', { timeout: 30_000 })

    // results and the scores CSV
    await page.getByRole('button', { name: 'Next' }).first().click()
    await expect(page.getByTestId('results-slide')).toBeVisible()
    await expect(page.getByTestId(`result-${K(1)}`)).toBeVisible()
    await expect(page.getByTestId('scores-count')).toHaveText('1 nickname')
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('scores-download').click()])
    const csv = await (await dl.createReadStream()).toArray().then((b) => Buffer.concat(b).toString('utf8'))
    const lines = csv.replace(/^﻿/, '').trim().split('\r\n')
    expect(lines[0].replace(/;"\d+ questions? in [^"]*"$/, '')).toBe(`"Nickname";"Correct";"Answered";"Seen";"Percent";"Step 1 (${K(1)})";"Step 2 (${K(4)})"`)
    // then the time rows ("Median s" only when a poll saw a vote arrive): both questions were revealed
    expect(lines.slice(1).filter((l) => !l.startsWith('"Median s"'))).toEqual([
      '"Ana";"1";"2";"2";"50";"1";"0"',
      expect.stringMatching(/^"Question s";"";"";"";"";"\d+";"\d+"$/),
      expect.stringMatching(/^"Average question s";"\d+";"";"";"";"";""$/),
    ])
    expect(f.keys.every((k) => k === null || k.length <= 40)).toBe(true)
    await page.screenshot({ path: info.outputPath('results-1366.png') })

    // a reload in the middle of the lesson keeps the pack (kept on this device)
    await page.reload()
    await expect(page.getByTestId('results-slide')).toBeVisible()
    await expect(page.getByTestId(`result-${K(4)}`)).toBeVisible()
    await expect(page.getByTestId('plan-note')).toHaveCount(0)
    expect(errors).toEqual([])
    expect(phoneErrors).toEqual([])
  })

  test('a phone shows as many buttons as the step has options: 4, then 3, then 2; a letter past them is ignored', async ({ context, page }, info) => {
    const errors = errorsOf(page)
    const f = await fakeServer(context)
    await page.goto('/#lesson=sql')
    await page.getByTestId('pack-file').setInputFiles(FIXTURE)
    await expect(page.getByTestId('pack-check')).toHaveText('Checked: every option with a query runs as the pack says.', { timeout: 120_000 })
    // q1 (4 options), q3 (3 options), q6 (2 options), Results
    await page.getByTestId(`plan-pick-${K(2)}`).uncheck()
    await page.getByTestId(`plan-pick-${K(4)}`).uncheck()
    await page.getByTestId(`plan-pick-${K(6)}`).check()
    await page.getByTestId('plan-pick-s').uncheck()
    await expect(page.getByTestId('plan-link')).toHaveValue(new RegExp(`#lesson=sql&plan=${K(1)},${K(3)},${K(6)},r$`))
    await page.getByTestId('plan-open').click()
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 1 of 4')
    await page.getByTestId('room-ask-number').check()
    await page.getByTestId('room-start').click()
    await expect.poll(() => f.q.key).toBe(K(1))
    expect(f.q.label).toBe('Step 1 of 4') // four options: the label as before
    // what the stand-in server last took for a step (the phone itself no longer shows its letter)
    const sent = (key: string) => [...f.votes.values()].flat().filter((v) => v.q === key).at(-1)?.a

    const phone = await context.newPage()
    const phoneErrors = errorsOf(phone)
    await phone.setViewportSize({ width: 375, height: 812 })
    await phone.goto(`/#vote=${CODE}`)
    await phone.getByTestId('vote-number-input').fill('Ana')
    await phone.getByTestId('vote-number-send').click()
    const letters = phone.locator('.vote-letters button')
    await expect(letters).toHaveText(['A', 'B', 'C', 'D'])
    await phone.getByTestId('vote-D').click() // wrong (q1: A)
    await expect(phone.getByTestId('vote-received')).toContainText('Vote received ✓')
    await expect(phone.getByTestId('vote-received')).not.toContainText('D') // no peeking: the phone never shows its letter before Reveal
    await expect(letters).toHaveCount(0) // the letters are gone once the vote is received
    await expect(phone.locator('.vote-letter.on, .vote-letter[aria-pressed="true"]')).toHaveCount(0)
    await expect.poll(() => sent(K(1))).toBe('D')

    // a 4-option step to a 3-option one while the phone is open: no D left, nothing chosen yet, the label without the count
    await page.getByRole('button', { name: 'Next' }).first().click()
    await expect.poll(() => f.q.key).toBe(K(3))
    expect(f.q.label).toBe('Step 2 of 4 · A–C')
    await expect(letters).toHaveText(['A', 'B', 'C'])
    await expect(phone.getByTestId('vote-D')).toHaveCount(0)
    await expect(phone.getByTestId('vote-received')).toHaveCount(0)
    await expect(phone.locator('.vote-letter.on')).toHaveCount(0)
    await expect(phone.locator('.vote-q')).toHaveText('Step 2 of 4')
    await expect(phone.getByTestId('vote-state')).toContainText('Tap A, B or C.')
    await phone.getByTestId('vote-B').click() // right (q3: B)
    await expect(phone.getByTestId('vote-received')).toContainText('Vote received ✓')
    await expect.poll(() => sent(K(3))).toBe('B')
    // another phone sends D to this 3-option step by hand (a crafted request; the stand-in server takes it, as the real one does)
    f.numbers.set('crafted', { number: 'Ben', joined: new Date().toISOString() })
    f.votes.set('crafted', [{ q: K(3), a: 'D', at: new Date().toISOString() }])
    await page.getByRole('button', { name: 'Reveal', exact: true }).click()
    await expect(page.getByTestId('lesson-answer-page')).toContainText('B is right.')

    // the 2-option step: A and B only; a double tap is one vote and the last tap wins; a reload keeps the buttons and the vote
    await page.getByRole('button', { name: 'Next' }).first().click()
    await expect.poll(() => f.q.key).toBe(K(6))
    expect(f.q.label).toBe('Step 3 of 4 · A–B')
    await expect(letters).toHaveText(['A', 'B'])
    await expect(phone.getByTestId('vote-state')).toContainText('Tap A or B.')
    await phone.getByTestId('vote-A').dblclick()
    await expect.poll(() => sent(K(6))).toBe('A')
    await expect(phone.getByTestId('vote-received')).toContainText('Vote received ✓')
    await expect(letters).toHaveCount(0)
    await phone.getByTestId('vote-change').click() // the letters come back, none marked
    await expect(letters).toHaveText(['A', 'B'])
    await expect(phone.locator('.vote-letter.on')).toHaveCount(0)
    await phone.getByTestId('vote-B').click() // right (q6: B)
    await expect.poll(() => sent(K(6))).toBe('B')
    await expect(phone.getByTestId('vote-received')).toContainText('Vote received ✓')
    await phone.screenshot({ path: info.outputPath('phone-2-options-375.png') })
    await phone.reload()
    await expect(phone.getByTestId('vote-received')).toContainText('Vote received ✓')
    await expect(letters).toHaveCount(0)
    await expect(phone.locator('.vote-letter.on')).toHaveCount(0)
    expect([...f.votes.values()].flat().filter((v) => v.q === K(6))).toHaveLength(1)
    await page.getByRole('button', { name: 'Reveal', exact: true }).click()
    await expect(page.getByTestId('lesson-answer-page')).toContainText('B is right.')

    // results: the crafted D is not a vote on step 2; the scores CSV keeps its shape and leaves the D out
    await page.getByRole('button', { name: 'Next' }).first().click()
    await expect(page.getByTestId('results-slide')).toBeVisible()
    await expect(page.getByTestId(`result-votes-${K(1)}`)).toContainText('1 phone')
    await expect(page.getByTestId(`result-votes-${K(3)}`)).toContainText('1 phone')
    await expect(page.getByTestId(`result-votes-${K(6)}`)).toContainText('1 phone')
    await expect(page.getByTestId(`result-${K(3)}`)).toContainText('100%')
    await expect(page.getByTestId(`result-${K(1)}`)).toContainText('0%')
    await expect(page.getByTestId('scores-count')).toHaveText('2 nicknames')
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('scores-download').click()])
    const csv = await (await dl.createReadStream()).toArray().then((b) => Buffer.concat(b).toString('utf8'))
    const lines = csv.replace(/^﻿/, '').trim().split('\r\n')
    expect(lines[0].replace(/;"\d+ questions? in [^"]*"$/, '')).toBe(`"Nickname";"Correct";"Answered";"Seen";"Percent";"Step 1 (${K(1)})";"Step 2 (${K(3)})";"Step 3 (${K(6)})"`)
    // then the time rows: step 1 was left without Reveal, so it has no time on screen
    expect(lines.slice(1).filter((l) => !l.startsWith('"Median s"'))).toEqual([
      '"Ana";"2";"3";"3";"67";"0";"1";"1"',
      '"Ben";"0";"0";"2";"0";"";"0";"0"',
      expect.stringMatching(/^"Question s";"";"";"";"";"";"\d+";"\d+"$/),
      expect.stringMatching(/^"Average question s";"\d+";"";"";"";"";"";""$/),
    ])
    await page.screenshot({ path: info.outputPath('results-options-1366.png') })
    expect(errors).toEqual([])
    expect(phoneErrors).toEqual([])
  })

  test('a plan link without its pack asks for the file; opening it starts the plan', async ({ page }) => {
    await page.goto(`/#lesson=sql&plan=${K(1)},${K(5)}`)
    await expect(page.getByTestId('plan-builder-note')).toContainText('come from the question pack "demo-shop-quiz": open the pack file first')
    await page.getByTestId('pack-file').setInputFiles(FIXTURE)
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 1 of 2')
    await expect(page.getByText('How many customers does the shop have?')).toBeVisible()
  })

  test('a pack link opens the pack and runs its plan; the link loses its pack= part', async ({ page }) => {
    const data = await encodePack(readFileSync(FIXTURE, 'utf8'))
    await page.goto(`/#lesson=sql&plan=${K(5)}&pack=${data}`)
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 1 of 1')
    await expect(page.getByText('Each order with the name of the customer who placed it.')).toBeVisible()
    expect(new URL(page.url()).hash).toBe(`#lesson=sql&plan=${K(5)}`)
  })

  test('a damaged pack link says so and the plan builder still opens', async ({ page }) => {
    const data = await encodePack(readFileSync(FIXTURE, 'utf8'))
    await page.goto(`/#lesson=sql&pack=${data.slice(0, 60)}`)
    await expect(page.getByTestId('pack-note')).toHaveText('This pack link is damaged (it may have been cut when it was copied).')
    await expect(page.getByTestId('plan-builder')).toBeVisible()
    await expect(page.getByTestId('pack-open-now')).toHaveCount(0)
  })

  test('a broken file opens nothing and lists what is wrong', async ({ page }) => {
    await page.goto('/#lesson=sql')
    const bad = { format: 'quaera-lesson-pack', version: 1, id: 'x', title: 'Broken', questions: [{ id: 'a', question: 'Q', right: 3, options: [{ text: 'A' }, { text: 'B' }] }, { id: 'a', question: '', right: 0, options: [{ text: 'A' }] }] }
    await page.getByTestId('pack-file').setInputFiles({ name: 'broken.lesson-pack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) })
    const list = page.getByTestId('pack-errors')
    await expect(list).toContainText('Question 1 (a): "right" is 3, but the options are 0 to 1.')
    await expect(list).toContainText('Question 2 (a): the id "a" is used twice.')
    await expect(list).toContainText('Question 2 (a): the question text is missing.')
    await expect(page.getByTestId('pack-open-now')).toHaveCount(0)
    await page.getByTestId('pack-file').setInputFiles({ name: 'empty.json', mimeType: 'application/json', buffer: Buffer.from('') })
    await expect(list).toHaveText(/This file is empty\./)
  })
})
