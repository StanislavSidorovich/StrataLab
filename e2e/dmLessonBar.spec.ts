// v0.170.0: the lesson room's top bar on the DM class test (shared with DBMS lessons): the title takes one or two lines, the position
// group ("Step n of N") and Reveal keep their place and width from step to step, at 1280, 1440 and 1920 px, also with a very long title;
// the header says "Data Mining" (not "SQL") and an old `#lesson=sql` address still opens. SHOTS=<folder> keeps screenshots, BEFORE=1
// puts the old bar rules back (flex-wrap, no clamp) for the "before" pictures. Chromium; own E2E_PORT.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { PHONE_TEST_SIZE, buildClassTest, dmPhonePack } from '../src/core/dmClass'
import { mergeBanks, type ExamBank } from '../src/core/examBank'
import { DM_CLASS_GROUPS, DM_GROUPS } from '../src/data/dmClass'

const bank = mergeBanks(readdirSync('src/data/examBanks').filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`src/data/examBanks/${f}`, 'utf8')) as ExamBank)).bank
const PACK = dmPhonePack(bank, buildClassTest(bank, DM_CLASS_GROUPS, DM_GROUPS, PHONE_TEST_SIZE, 1, true)!, 1)
const SECRET = '11111111-2222-4333-8444-555555555555'
const CODE = 'D4M7K'
const QUIZ = '/#course=dm&class=1&quiz=1&seed=1'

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


async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${name}.png` })
}
const OLD_BAR = '.lesson-bar{flex-wrap:wrap !important}.lesson-crumb{flex:none !important;display:block !important;overflow:visible !important;-webkit-line-clamp:unset !important;overflow-wrap:normal !important}.lesson-bar .lesson-nav b,.lesson-bar .lesson-act,.lesson-bar .lesson-act .btn{min-width:0 !important}'
async function openRoom(page: Page, context: BrowserContext) {
  await fakeServer(context)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto(QUIZ)
  await page.getByTestId('dm-class-phones-run').click()
  await expect(page.getByTestId('lesson-position')).toBeVisible()
  if (process.env.BEFORE) await page.addStyleTag({ content: OLD_BAR })
}
const box = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!

for (const width of [1280, 1440, 1920]) {
  test(`the bar keeps Reveal and the position group in place from step to step at ${width} px`, async ({ context, page }) => {
    await page.setViewportSize({ width, height: 800 })
    await openRoom(page, context)
    const reveal = page.getByRole('button', { name: 'Reveal', exact: true })
    await expect(reveal).toBeVisible()
    const r0 = (await reveal.boundingBox())!
    const p0 = await box(page, '[data-testid="lesson-position"]')
    await shot(page, `lesson-bar-${process.env.BEFORE ? 'before' : 'after'}-${width}`)
    for (let i = 1; i < PACK.count; i++) {
      await page.getByRole('button', { name: 'Next' }).first().click()
      await expect(page.getByTestId('lesson-position')).toContainText(`Step ${i + 1} of`)
      if (!(await reveal.count())) continue // an already revealed step shows Run all
      const r = (await reveal.boundingBox())!
      const p = await box(page, '[data-testid="lesson-position"]')
      expect(Math.abs(r.x - r0.x), `Reveal x at step ${i + 1}`).toBeLessThanOrEqual(1)
      expect(Math.abs(r.y - r0.y), `Reveal y at step ${i + 1}`).toBeLessThanOrEqual(1)
      expect(Math.abs(r.width - r0.width), `Reveal width at step ${i + 1}`).toBeLessThanOrEqual(1)
      expect(Math.abs(p.x - p0.x), `position x at step ${i + 1}`).toBeLessThanOrEqual(1)
      expect(Math.abs(p.y - p0.y), `position y at step ${i + 1}`).toBeLessThanOrEqual(1)
    }
  })
}

test('a very long title with no spaces takes at most two lines and pushes nothing', async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openRoom(page, context)
  const before = { r: (await page.getByRole('button', { name: 'Reveal', exact: true }).boundingBox())!, p: await box(page, '[data-testid="lesson-position"]') }
  await page.locator('.lesson-crumb').first().evaluate((e) => (e.textContent = 'Data Mining · ' + 'Supercalifragilistic'.repeat(12) + ' and then a long question title that goes on and on '.repeat(6)))
  await shot(page, `lesson-bar-long-${process.env.BEFORE ? 'before' : 'after'}-1280`)
  const crumb = await box(page, '.lesson-crumb')
  const line = await page.locator('.lesson-crumb').first().evaluate((e) => {
    const h = e.textContent
    e.textContent = 'x'
    const one = e.getBoundingClientRect().height
    e.textContent = h
    return one
  })
  if (!process.env.BEFORE) {
    expect(crumb.height).toBeLessThanOrEqual(line * 2 + 2)
    const r = (await page.getByRole('button', { name: 'Reveal', exact: true }).boundingBox())!
    const p = await box(page, '[data-testid="lesson-position"]')
    expect(Math.abs(r.x - before.r.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(p.x - before.p.x)).toBeLessThanOrEqual(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  }
})

test('the header names Data Mining; the address stays #lesson=sql and an old link of it still opens', async ({ context, page }) => {
  await page.setViewportSize({ width: 1440, height: 800 })
  await openRoom(page, context)
  await expect(page.locator('.lesson-crumb').first()).toContainText(/^Data Mining · Class test on phones/)
  await expect(page.locator('.lesson-crumb').first()).not.toContainText('SQL ·')
  expect(await page.locator('.lesson-crumb').first().getAttribute('title')).toMatch(/^Data Mining · Class test on phones/)
  const url = page.url()
  expect(url).toContain('#lesson=sql&plan=p:')
  await page.goto('about:blank')
  await page.goto(url)
  await expect(page.getByTestId('lesson-position')).toContainText('Step 1 of')
  await expect(page.locator('.lesson-crumb').first()).toContainText(/^Data Mining ·/)
})

test('a DBMS lesson keeps its SQL wording', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 })
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/#lesson=sql&set=warmup&q=1')
  await expect(page.locator('.lesson-crumb').first()).toContainText(/^SQL · Warm-up/)
})

test('Phone + Theory only: the topic title shows once', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/#course=dm&topic=kmeans-01')
  await page.getByTestId('theory-only').click()
  const title = await page.getByTestId('step-title').innerText()
  await expect(page.getByTestId('topic-card')).toBeVisible()
  const shown = await page.locator('[data-theory-only] :is(h2,h3)').evaluateAll((els, t) => els.filter((e) => (e as HTMLElement).offsetParent !== null && e.textContent?.trim() === t).length, title.trim())
  expect(shown).toBe(1)
  // wide screens too
  await page.setViewportSize({ width: 1366, height: 800 })
  const wide = await page.locator('[data-theory-only] :is(h2,h3)').evaluateAll((els, t) => els.filter((e) => (e as HTMLElement).offsetParent !== null && e.textContent?.trim() === t).length, title.trim())
  expect(wide).toBe(1)
})
