// The projector at 1366x768 with Windows scaling 100 / 125 / 150 % (1366, 1093 and 911 CSS px wide) on the production build, in board
// mode with a phone room whose calls are answered here (page.route), nicknames on. Each slide must fit one screen: the fill code
// wraps instead of scrolling sideways, the four options and the vote count under the QR stay in the window, and Download scores and the
// top 3 on the results slide need no scroll. Light and dark theme, QR shown and hidden. Screenshots and numbers go to test-results/zoom-fix/<ZOOM_SHOTS>
// (default "after"; uncommitted).
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = join('test-results', 'zoom-fix', process.env.ZOOM_SHOTS ?? 'after')
const SECRET = '11111111-2222-4333-8444-555555555555'
const PLAN = 'basics-join' // s,d7,d8,d9,f4,d10,f3,d11,f1,d2,f2,r
const AT = { d7: 2, f4: 5, d10: 6, f3: 7, f1: 9, f2: 11, r: 12 } as const
const PROJECTOR = { width: 1366, height: 768 }

// chromium only: Windows scaling is a device scale factor, which WebKit and Firefox in Playwright handle the same way for layout
test.skip(({ browserName }) => browserName !== 'chromium', 'layout check, one engine is enough')

const at = new Date().toISOString()
const player = (device: number, number: string, keys: string[]) => ({ number, device, joined: at, votes: keys.map((q) => ({ q, a: RIGHT[q], at })), fills: [] })
// the right letters of the first three votes of the plan
const RIGHT: Record<string, string> = { d7: 'A', d8: 'B', d9: 'C' }
const PLAYERS = [player(1, 'W'.repeat(20), ['d7', 'd8', 'd9']), player(2, 'M'.repeat(20), ['d7', 'd8']), ...Array.from({ length: 9 }, (_, i) => player(3 + i, `Wanderer number ${i}`, ['d7']))]

async function mockRoom(page: Page) {
  let q: { key: string | null; label: string | null } = { key: null, label: null }
  await page.route('**/rest/v1/rpc/**', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop()
    const body = JSON.parse(route.request().postData() ?? '{}')
    switch (fn) {
      case 'lesson_create_room':
        return route.fulfill({ json: { code: 'K7M2P', secret: SECRET } })
      case 'lesson_set_nickname':
        return route.fulfill({ json: 'invalid' })
      case 'lesson_set_ask_number':
        return route.fulfill({ json: 'ok' })
      case 'lesson_set_question':
        q = { key: body.p_q_key, label: body.p_q_label }
        return route.fulfill({ json: 'ok' })
      case 'lesson_room_state':
        return route.fulfill({ json: { q_key: q.key, q_label: q.label, open: true, counts: { A: 3, B: 1, C: 0, D: 2 }, total: 6, ask_number: true } })
      case 'lesson_room_summary':
        return route.fulfill({ json: [] })
      case 'lesson_fill_read':
        return route.fulfill({ json: [] })
      case 'lesson_scores':
        // the widest top 3 there can be: a long name on every place and a big tie on the third
        return route.fulfill({ json: { ask_number: true, closed: [], students: PLAYERS } })
    }
    return route.fulfill({ json: null })
  })
}

/** Where the slide's parts sit against the window. */
function measure(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const box = (e: Element | null) => {
      if (!e) return null
      const r = e.getBoundingClientRect()
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), inside: r.top >= 0 && r.left >= 0 && r.bottom <= vh + 0.5 && r.right <= vw + 0.5 }
    }
    const code = document.querySelector('[data-testid="fill-code"]') as HTMLElement | null
    const opts = [...document.querySelectorAll('[data-testid^="opt-"]')].filter((e) => /^opt-[A-D]$/.test(e.getAttribute('data-testid') ?? ''))
    return {
      viewport: `${vw}x${vh}`,
      sideways: document.documentElement.scrollWidth > vw,
      code: code ? { visible: code.clientWidth, full: code.scrollWidth, cut: code.scrollWidth > code.clientWidth + 1, ...box(code) } : null,
      options: opts.map((e) => ({ id: e.getAttribute('data-testid'), ...box(e)! })),
      status: box(document.querySelector('.lesson-side-status')),
      qr: box(document.querySelector('[data-testid="vote-qr"]')),
      download: box(document.querySelector('[data-testid="scores-download"]')),
    }
  })
}

for (const z of [1, 1.25, 1.5]) {
  const pct = Math.round(z * 100)
  for (const theme of ['light', 'dark'] as const) {
    test(`projector 1366x768 at ${pct}%, ${theme}: fill code, vote options and Download scores fit one screen`, async ({ browser, baseURL }) => {
      const ctx = await browser.newContext({ baseURL, viewport: { width: Math.round(PROJECTOR.width / z), height: Math.round(PROJECTOR.height / z) }, deviceScaleFactor: z, serviceWorkers: 'block' })
      const page = await ctx.newPage()
      mkdirSync(OUT, { recursive: true })
      await page.addInitScript((t) => localStorage.setItem('stratalab.theme', t), theme)
      await mockRoom(page)
      await page.goto(`/#lesson=sql&plan=${PLAN}&i=${AT.d7}`)
      await page.getByTestId('room-ask-number').check()
      await page.getByTestId('room-start').click()
      await expect(page.getByTestId('room-code')).toHaveText('K7M2P')
      const go = async (i: number) => {
        await page.evaluate(([p, at]) => (location.hash = `#lesson=sql&plan=${p}&i=${at}`), [PLAN, i] as const)
        await page.waitForTimeout(500)
      }
      const shot = (name: string) => (theme === 'light' || z === 1.5 ? page.screenshot({ path: join(OUT, `zoom${pct}-${theme}-${name}.png`) }) : Promise.resolve())

      // vote slide d10 with the QR beside it
      await go(AT.d10)
      await expect(page.getByTestId('vote-qr')).toBeVisible()
      await expect(page.getByTestId('phone-total')).toBeVisible()
      const vote = await measure(page)
      await shot('vote-d10')
      // the same slide with the QR hidden: the options take the full width
      await page.getByTestId('room-hide').click()
      await expect(page.getByTestId('room-chip')).toBeVisible()
      const voteHidden = await measure(page)
      await shot('vote-d10-qr-hidden')
      await page.getByTestId('room-chip').click()
      await expect(page.getByTestId('vote-qr')).toBeVisible()

      // fill slides: f4 types words (no bank), f1-f3 choose from a bank
      const fills: Record<string, Awaited<ReturnType<typeof measure>>> = {}
      for (const [name, i] of [['f4', AT.f4], ['f3', AT.f3], ['f1', AT.f1], ['f2', AT.f2]] as const) {
        await go(i)
        await expect(page.getByTestId('fill-code')).toBeVisible()
        fills[name] = await measure(page)
        if (name === 'f4' || name === 'f1') await shot(`fill-${name}`)
      }

      // results slide
      await go(AT.r)
      await expect(page.getByTestId('results-slide')).toBeVisible()
      await expect(page.getByTestId('scores-count')).toHaveText('11 nicknames')
      const results = await measure(page)
      await shot('results')
      await page.getByTestId('top-toggle').click()
      await expect(page.getByTestId('top-three')).toBeVisible()
      const top = await page.getByTestId('top-three').evaluate((e) => {
        const r = e.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom, right: r.right, vw: innerWidth, vh: innerHeight, sideways: document.documentElement.scrollWidth > innerWidth }
      })
      await page.screenshot({ path: join(OUT, `zoom${pct}-${theme}-top3.png`) })
      writeFileSync(join(OUT, `measure-${pct}-${theme}.json`), JSON.stringify({ zoom: pct, theme, vote, voteHidden, fills, results }, null, 2))
      await ctx.close()

      for (const m of [vote, voteHidden, ...Object.values(fills), results]) expect(m.sideways, `sideways scroll at ${m.viewport}`).toBe(false)
      for (const [name, m] of Object.entries(fills)) expect(m.code!.cut, `${name}: code ${m.code!.visible}/${m.code!.full} px visible`).toBe(false)
      for (const o of vote.options) expect(o.inside, `vote ${o.id} at ${JSON.stringify(o)} in ${vote.viewport}`).toBe(true)
      for (const o of voteHidden.options) expect(o.inside, `vote, QR hidden: ${o.id} at ${JSON.stringify(o)} in ${voteHidden.viewport}`).toBe(true)
      expect(vote.qr!.inside, `QR ${JSON.stringify(vote.qr)}`).toBe(true)
      expect(vote.status!.inside, `vote count under the QR ${JSON.stringify(vote.status)} in ${vote.viewport}`).toBe(true)
      expect(top.sideways, `top 3: sideways scroll ${JSON.stringify(top)}`).toBe(false)
      expect(top.top >= 0 && top.bottom <= top.vh + 0.5 && top.right <= top.vw + 0.5, `top 3 on one screen ${JSON.stringify(top)}`).toBe(true)
      expect(results.download!.inside, `Download scores ${JSON.stringify(results.download)} in ${results.viewport}`).toBe(true)
    })
  }
}
