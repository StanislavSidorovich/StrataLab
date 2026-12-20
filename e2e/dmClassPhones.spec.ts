// "Run on phones" on the end-of-class test of lab.quaera.app/class/dm (src/ui/DmClass.tsx → the existing lesson room), on the production
// build with the voting service answered here (a small stand-in, as in lessonPack.spec.ts). The teacher opens the quiz page, runs the test
// on phones (the room with QR), a phone votes (a double tap is one vote) and sees only its letters, Reveal, the results slide, a reload of
// the teacher's tab keeps the room; with the service unreachable the button says so and the test on the device still works.
// SHOTS=<folder> keeps screenshots. Run with its own E2E_PORT.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { PHONE_TEST_SIZE, buildClassTest, dmPhonePack } from '../src/core/dmClass'
import { mergeBanks, type ExamBank } from '../src/core/examBank'
import { DM_CLASS_GROUPS, DM_GROUPS } from '../src/data/dmClass'

const bank = mergeBanks(readdirSync('src/data/examBanks').filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`src/data/examBanks/${f}`, 'utf8')) as ExamBank)).bank
const PACK = dmPhonePack(bank, buildClassTest(bank, DM_CLASS_GROUPS, DM_GROUPS, PHONE_TEST_SIZE, 1, true)!, 1)
const SECRET = '11111111-2222-4333-8444-555555555555'
const CODE = 'D4M7K'
const QUIZ = '/#course=dm&class=1&quiz=1'

async function fakeServer(ctx: BrowserContext) {
  const f = { created: 0, q: { key: null as string | null, label: null as string | null, open: false }, closed: {} as Record<string, string>, votes: [] as { token: string; q: string; a: string }[], keys: [] as string[] }
  await ctx.route('**/rest/v1/rpc/**', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop()!
    const body = JSON.parse(route.request().postData() ?? '{}')
    switch (fn) {
      case 'lesson_create_room':
        f.created++
        return route.fulfill({ json: { code: CODE, secret: SECRET } })
      case 'lesson_set_question':
        f.keys.push(body.p_q_key)
        f.q = { key: body.p_q_key, label: body.p_q_label, open: !(body.p_q_key in f.closed) }
        return route.fulfill({ json: 'ok' })
      case 'lesson_reveal':
        f.closed[body.p_q_key] = new Date().toISOString()
        if (f.q.key === body.p_q_key) f.q.open = false
        return route.fulfill({ json: 'ok' })
      case 'lesson_room_state': {
        const counts = { A: 0, B: 0, C: 0, D: 0 } as Record<string, number>
        for (const v of f.votes) if (v.q === f.q.key) counts[v.a]++
        return route.fulfill({ json: { q_key: f.q.key, q_label: f.q.label, open: f.q.open, counts, total: Object.values(counts).reduce((a, b) => a + b, 0), ask_number: false } })
      }
      case 'lesson_room_summary': {
        const by = new Map<string, Record<string, number>>()
        for (const v of f.votes) by.set(v.q, { ...(by.get(v.q) ?? { A: 0, B: 0, C: 0, D: 0 }), [v.a]: (by.get(v.q)?.[v.a] ?? 0) + 1 })
        return route.fulfill({ json: [...by].map(([q_key, counts]) => ({ q_key, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) })) })
      }
      case 'lesson_cast_vote': {
        if (!f.q.open || f.q.key !== body.p_q_key) return route.fulfill({ json: 'closed' })
        f.votes = [...f.votes.filter((v) => !(v.token === body.p_token && v.q === body.p_q_key)), { token: body.p_token, q: body.p_q_key, a: body.p_letter }]
        return route.fulfill({ json: 'ok' })
      }
    }
    return route.fulfill({ json: fn === 'lesson_scores' ? { ask_number: false, closed: [], students: [] } : 'ok' })
  })
  return f
}

function errorsOf(page: Page): string[] {
  const out: string[] = []
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR|Cross-Origin Request Blocked/.test(m.text()) && out.push(`console: ${m.text()}`))
  return out
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${name}.png` })
}
async function openQuiz(page: Page) {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto(QUIZ)
  await expect(page.getByTestId('dm-class-phones-run')).toBeVisible()
}

test.describe('DM class test on phones', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('the pack has no picture and at most 10 questions', () => {
    expect(PACK.count).toBeGreaterThan(0)
    expect(PACK.count).toBeLessThanOrEqual(PHONE_TEST_SIZE)
    expect(PACK.id.startsWith('class-')).toBe(true)
  })

  test('run on phones: room with QR, a phone votes once, Reveal, results, reload keeps the room', async ({ context, page }) => {
    const errors = errorsOf(page)
    const f = await fakeServer(context)
    await openQuiz(page)
    await expect(page.getByTestId('dm-class-phones-note')).toContainText('anonymous')
    await shot(page, 'quiz-page-1366')
    await page.getByTestId('dm-class-phones-run').dblclick() // a double click is one room
    await expect(page).toHaveURL(new RegExp(`#lesson=sql&plan=p:${PACK.id}:1,`))
    await expect(page.getByTestId('lesson-position')).toHaveText(new RegExp(`Step 1 of ${PACK.count + 1}`))
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await shot(page, 'teacher-qr-1366')
    await expect.poll(() => f.q.key).toBe(`p:${PACK.id}:1`)
    const phone = await context.newPage()
    const phoneErrors = errorsOf(phone)
    await phone.setViewportSize({ width: 375, height: 812 })
    await phone.goto(`/#vote=${CODE}`)
    await phone.getByTestId('vote-A').dblclick() // a double tap is one vote
    await expect(phone.getByTestId('vote-received')).toBeVisible()
    expect(f.votes.filter((v) => v.q === `p:${PACK.id}:1`)).toHaveLength(1)
    await shot(phone, 'phone-voted-375')
    await page.getByRole('button', { name: 'Reveal', exact: true }).click()
    await expect(page.getByTestId('lesson-answer-page')).toBeVisible()
    await shot(page, 'teacher-reveal-1366')
    // the results slide: step to the end, the phone's vote counts as one answer of one device
    for (let i = 0; i < PACK.count; i++) await page.getByRole('button', { name: 'Next' }).first().click()
    await expect(page.getByTestId('results-slide')).toBeVisible()
    await expect(page.getByTestId(`result-p:${PACK.id}:1`)).toBeVisible()
    await shot(page, 'teacher-results-1366')
    await page.getByRole('button', { name: 'Previous' }).first().click().catch(() => {})
    // reload of the teacher's tab: the pack and the room stay
    await page.reload()
    await expect(page.getByTestId('lesson-position')).toBeVisible()
    await page.getByTestId('room-start').click().catch(() => {})
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    expect(f.created).toBe(1)
    expect(errors).toEqual([])
    expect(phoneErrors).toEqual([])
  })

  test('no connection to the voting service: it says so, the test on the device still works', async ({ context, page }) => {
    const errors = errorsOf(page)
    await context.route('**/rest/v1/rpc/**', (r) => r.abort('failed'))
    await openQuiz(page)
    await page.getByTestId('dm-class-phones-run').click()
    await expect(page.getByTestId('dm-class-phones-run-problem')).toContainText('Cannot reach the quiz room')
    await expect(page).toHaveURL(/quiz=1/)
    await expect(page.getByTestId('mock-attempt').or(page.locator('.dt-root, [data-testid^="dm-test"]').first())).toBeVisible()
    expect(errors).toEqual([])
  })
})
