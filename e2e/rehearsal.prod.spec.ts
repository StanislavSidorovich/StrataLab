// The 2026-12-09 class lesson rehearsed on the LIVE site with real Supabase (part A of 22. Quaera/research/rehearsal-plan-2026-12-07.md).
// Run by hand only: `npx playwright test -c playwright.rehearsal.config.ts` (REHEARSAL_URL overrides https://lab.quaera.app). The default
// config ignores *.prod.spec.ts. Each run opens 2 live rooms (they live 24 h): keep reruns few.
//
// Room 1: the teacher at 1366x768 on plan=basics-join with "Ask for student number", four phone contexts at 375x812 with clearly fake
// numbers 20990001..3 (phone 4 repeats 20990001 to raise the "Same number on 2+ phones" flag; phone 3 joins late, after step 2).
// Votes (right letters in the basics set: d7 A, d8 B, d9 C):
//   d7: phone 1 A (right), phone 2 B by double click (wrong, one vote)
//   d8: phone 1 C (wrong), phone 2 B (right, sent once while offline, then again), phone 4 B later (right: the later answer of 20990001 counts)
//   d9: phone 1 D (wrong), phone 3 C (right, the late joiner), phone 2 skips (seen, so 0)
// Then the fill slide f4 is shown, the results slide downloads the scores, and the CSV is checked against these votes. Then the
// QR card, a vote slide, the fill slide and the results slide are shot at browser zoom 100/125/150% (1366x768 seen as 1366, 1093, 911
// CSS px wide). Room 2: the box left off, one phone, no number screen.
//
// Every step is recorded in test-results/rehearsal/report.json (+ report.md); a failing step gets a screenshot and the rest go on; the
// test fails at the end when any step failed.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = join('test-results', 'rehearsal')
const PLAN = 'basics-join'
const STEPS = 12 // s,d7,d8,d9,f4,d10,f3,d11,f1,d2,f2,r
const AT = { d7: 2, d8: 3, d9: 4, f4: 5, d10: 6, r: 12 } as const
const RIGHT = { d7: 'A', d8: 'B', d9: 'C' } as const
const N1 = '20990001'
const N2 = '20990002'
const N3 = '20990003'
const TEACHER = { width: 1366, height: 768 }
const PHONE = { width: 375, height: 812 }

interface StepResult {
  step: string
  ok: boolean
  ms: number
  note?: string
  error?: string
  shots?: string[]
}
const report: { started: string; base: string; steps: StepResult[]; latency: { what: string; ms: number }[]; roomCreate: { room: string; ms: number }[]; zoom: unknown[]; csv?: string } = {
  started: new Date().toISOString(),
  base: '',
  steps: [],
  latency: [],
  roomCreate: [],
  zoom: [],
}

const slug = (s: string) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60)

/** One step of the rehearsal: a failure is recorded with a screenshot of every page given, and the run goes on. */
async function step(name: string, pages: () => Page[], fn: () => Promise<string | void>): Promise<boolean> {
  const t0 = Date.now()
  try {
    const note = await fn()
    report.steps.push({ step: name, ok: true, ms: Date.now() - t0, ...(note ? { note } : {}) })
    return true
  } catch (e) {
    const shots: string[] = []
    for (const [i, p] of pages().entries()) {
      if (p.isClosed()) continue
      const path = join(OUT, `FAIL-${slug(name)}-${i}.png`)
      await p.screenshot({ path }).catch(() => undefined)
      shots.push(path)
    }
    report.steps.push({ step: name, ok: false, ms: Date.now() - t0, error: String(e instanceof Error ? e.message : e).split('\n').slice(0, 6).join(' | '), shots })
    return false
  }
}

const lessonUrl = (at: number) => `/#lesson=sql&plan=${PLAN}&i=${at}`

async function phone(browser: Browser, base: string): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block', baseURL: base })
  return { ctx, page: await ctx.newPage() }
}

/** The phone shows the open question of plan step `at` (the label is the projector's "Step 3 of 12"). */
async function phoneOnStep(p: Page, at: number) {
  await expect(p.getByTestId('vote-state')).toHaveAttribute('data-state', /^(open|voted)$/)
  await expect(p.locator('.vote-q')).toHaveText(`Step ${at} of ${STEPS}`)
}

async function giveNumber(p: Page, n: string) {
  await expect(p.getByTestId('vote-number-form')).toBeVisible()
  await p.getByTestId('vote-number-input').fill(n)
  await p.getByTestId('vote-number-send').click()
  await expect(p.getByTestId('vote-number')).toContainText(n)
}

/** Vote, and measure how long until the projector's count reaches `expectTotal` (the teacher polls every 2 s). */
async function voteAndTime(p: Page, teacher: Page, letter: string, expectTotal: number, what: string) {
  const t0 = Date.now()
  await p.getByTestId(`vote-${letter}`).click()
  await expect(p.getByTestId('vote-received')).toContainText(`Vote received: ${letter}`)
  await expect(teacher.getByTestId('phone-total')).toHaveText(new RegExp(`^Voted: ${expectTotal}( of \d+)?$`), { timeout: 15_000 })
  const ms = Date.now() - t0
  report.latency.push({ what, ms })
  return ms
}

async function reveal(teacher: Page) {
  await teacher.getByRole('button', { name: 'Reveal', exact: true }).click()
  await expect(teacher.getByTestId('lesson-answer-page')).toBeVisible()
}

/** The share an option shows after Reveal: "50%" and the count. */
async function shareOf(teacher: Page, letter: string): Promise<string | null> {
  const s = teacher.getByTestId(`opt-${letter}`).getByTestId('option-share')
  return (await s.count()) ? (await s.innerText()).replace(/\s+/g, ' ').trim() : null
}

/** Whether the QR and the page fit the window: no sideways scroll, the QR wholly on screen. */
async function fitCheck(p: Page) {
  return p.evaluate(() => {
    const qr = document.querySelector('[data-testid="vote-qr"]')
    const r = qr?.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    // the code of a fill slide scrolls sideways inside its box when its column is too narrow: the projector then shows it cut off
    const code = document.querySelector('[data-testid="fill-code"]') as HTMLElement | null
    // how far the slide's content (options, the fill code, the results table and scores, the live count under the QR) runs below the window
    const parts = [...document.querySelectorAll('[data-testid^="opt-"], [data-testid="fill-code"], .lesson-hardest, [data-testid="scores-block"], .lesson-side-status')]
    const bottom = Math.max(0, ...parts.map((e) => e.getBoundingClientRect().bottom))
    return {
      viewport: `${vw}x${vh}`,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      sideways: document.documentElement.scrollWidth > vw,
      qr: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), inside: r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh } : null,
      codeClipped: code ? code.scrollWidth > code.clientWidth + 1 : null,
      codeWidths: code ? `${code.clientWidth}/${code.scrollWidth}` : null,
      belowFold: Math.max(0, Math.round(bottom - vh)),
    }
  })
}

test.describe.configure({ mode: 'serial' })

test('class lesson rehearsal on the live site', async ({ browser, baseURL }) => {
  test.setTimeout(900_000)
  const base = baseURL!
  report.base = base
  mkdirSync(OUT, { recursive: true })
  const teacherCtx = await browser.newContext({ viewport: TEACHER, serviceWorkers: 'block', baseURL: base })
  let teacher = await teacherCtx.newPage()
  const phones: { ctx: BrowserContext; page: Page }[] = []
  const all = () => [teacher, ...phones.map((x) => x.page)]
  let code = ''
  let link = ''
  let no0007 = false
  const consoleErrors: string[] = []
  teacher.on('pageerror', (e) => consoleErrors.push(`teacher pageerror: ${e.message}`))

  try {
    // ------------------------------------------------------------ room 1, numbers on
    await step('1. Teacher 1366x768 opens basics-join, ticks "Ask for student number", starts voting (room create time)', all, async () => {
      await teacher.goto(lessonUrl(AT.d7))
      await expect(teacher.getByTestId('lesson')).toBeVisible()
      const box = teacher.getByTestId('room-ask-number')
      await expect(box).not.toBeChecked()
      await box.check()
      const t0 = Date.now()
      await teacher.getByTestId('room-start').click()
      await expect(teacher.getByTestId('room-code')).toHaveText(/^[A-Z0-9]{4,8}$/)
      const ms = Date.now() - t0
      report.roomCreate.push({ room: 'numbers on', ms })
      code = (await teacher.getByTestId('room-code').innerText()).trim()
      if (await teacher.getByTestId('room-numbers-note').isVisible().catch(() => false)) {
        const t = await teacher.getByTestId('room-numbers-note').innerText()
        if (/0007/.test(t)) no0007 = true
        throw new Error(`numbers note shown: ${t}`)
      }
      await expect(teacher.getByTestId('room-numbers')).toHaveText('Phones give a student number first.')
      // the link the QR holds (its label is the exact text encoded)
      const label = await teacher.getByTestId('vote-qr').getAttribute('aria-label')
      link = (label ?? '').replace(/^QR code for /, '')
      expect(link).toBe(`${new URL(base).origin}/#vote=${code}`)
      await teacher.getByTestId('lesson-qr').screenshot({ path: join(OUT, 'qr-card-1366.png') })
      await teacher.screenshot({ path: join(OUT, 'teacher-d7-start-1366.png') })
      return `room ${code}, created in ${ms} ms, QR link ${link}`
    })
    if (no0007) throw new Error('STOP: the teacher sees "Student numbers need supabase/0007…": migration 0007 is not applied on the live project.')
    if (!code) throw new Error('STOP: no room was created, nothing else can run.')

    // phones 1, 2, 4 join at step 2 (d7); phone 3 joins later
    for (let i = 0; i < 3; i++) phones.push(await phone(browser, base))
    const [p1, p2, p4] = phones.map((x) => x.page)
    for (const p of [p1, p2, p4]) await p.goto(link)

    await step('2. Invalid 7-digit number gets the hint, Send disabled', all, async () => {
      await expect(p1.getByTestId('vote-number-form')).toBeVisible()
      await p1.getByTestId('vote-number-input').fill('2099000')
      await expect(p1.getByTestId('vote-number-hint')).toHaveText('8 digits, you have 7.')
      await expect(p1.getByTestId('vote-number-send')).toBeDisabled()
      await p1.screenshot({ path: join(OUT, 'phone-number-hint-375.png') })
      expect(await p1.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    })

    await step(`3. Phones give numbers: 1 → ${N1}, 2 → ${N2}, 4 → ${N1} again (duplicate)`, all, async () => {
      await giveNumber(p1, N1)
      await giveNumber(p2, N2)
      await giveNumber(p4, N1)
      for (const p of [p1, p2, p4]) await phoneOnStep(p, AT.d7)
    })

    await step('4. Phone reload does not ask for the number again', all, async () => {
      await p1.reload()
      await phoneOnStep(p1, AT.d7)
      await expect(p1.getByTestId('vote-number-form')).toHaveCount(0)
      await expect(p1.getByTestId('vote-number')).toContainText(N1)
    })

    // ---- d7
    await step('5. d7: phone 1 votes A; latency to the projector', all, async () => {
      const ms = await voteAndTime(p1, teacher, 'A', 1, 'd7 phone 1 A')
      return `${ms} ms`
    })
    await step('6. d7: phone 2 double-clicks B: one vote on the projector', all, async () => {
      const t0 = Date.now()
      await p2.getByTestId('vote-B').dblclick()
      await expect(p2.getByTestId('vote-received')).toContainText('Vote received: B')
      await expect(teacher.getByTestId('phone-total')).toHaveText(/^Voted: 2( of \d+)?$/, { timeout: 15_000 })
      report.latency.push({ what: 'd7 phone 2 B (double click)', ms: Date.now() - t0 })
      // two more polls: the count must stay 2
      await teacher.waitForTimeout(5_000)
      await expect(teacher.getByTestId('phone-total')).toHaveText(/^Voted: 2( of \d+)?$/)
      await expect(teacher.getByTestId('phone-bar-B')).toHaveCount(0) // no split before Reveal
      await teacher.screenshot({ path: join(OUT, 'vote-slide-d7-live-1366.png') })
    })
    await step('7. d7 Reveal: shares on the options equal the votes (A 50% · 1, B 50% · 1)', all, async () => {
      await reveal(teacher)
      await expect(teacher.getByTestId('opt-A')).toHaveAttribute('data-right', 'true')
      await expect.poll(() => shareOf(teacher, 'A')).toBe('50% · 1')
      expect(await shareOf(teacher, 'B')).toBe('50% · 1')
      // an option nobody chose shows "0% · 0"
      expect(await shareOf(teacher, 'C')).toBe('0% · 0')
      expect(await shareOf(teacher, 'D')).toBe('0% · 0')
      await expect(teacher.locator('.lesson-answer')).toContainText('50% of 2 votes from phones chose it.')
      await expect(p1.getByTestId('vote-state')).toHaveAttribute('data-state', 'closed', { timeout: 15_000 })
      await teacher.screenshot({ path: join(OUT, 'reveal-d7-1366.png') })
      await p1.screenshot({ path: join(OUT, 'phone-closed-d7-375.png') })
    })

    // ---- d8
    await teacher.goto(lessonUrl(AT.d8))
    await step('8. d8: phones follow the screen; phone 1 votes C', all, async () => {
      for (const p of [p1, p2, p4]) await phoneOnStep(p, AT.d8)
      // Change is gone once the phone answered
      await expect(p1.getByTestId('vote-number-change')).toHaveCount(0)
      return `${await voteAndTime(p1, teacher, 'C', 1, 'd8 phone 1 C')} ms`
    })
    await step('9. d8: phone 2 offline for one vote gets a clear message, then votes B after reconnecting', all, async () => {
      await phones[1].ctx.setOffline(true)
      await p2.getByTestId('vote-B').click()
      await expect(p2.getByTestId('vote-problem').or(p2.getByTestId('vote-offline')).first()).toBeVisible({ timeout: 20_000 })
      const msg = await p2.getByTestId('vote-problem').or(p2.getByTestId('vote-offline')).first().innerText()
      await p2.screenshot({ path: join(OUT, 'phone-offline-375.png') })
      await expect(teacher.getByTestId('phone-total')).toHaveText(/^Voted: 1( of \d+)?$/)
      await phones[1].ctx.setOffline(false)
      await voteAndTime(p2, teacher, 'B', 2, 'd8 phone 2 B after offline')
      await expect(p2.getByTestId('vote-problem')).toHaveCount(0)
      return `offline message: "${msg}"`
    })
    await step('10. d8: phone 4 (same number as phone 1) votes B', all, async () => {
      return `${await voteAndTime(p4, teacher, 'B', 3, 'd8 phone 4 B')} ms`
    })
    await step('11. d8 Reveal: shares B 67% · 2, C 33% · 1', all, async () => {
      await reveal(teacher)
      await expect(teacher.getByTestId('opt-B')).toHaveAttribute('data-right', 'true')
      await expect.poll(() => shareOf(teacher, 'B')).toBe('67% · 2')
      expect(await shareOf(teacher, 'C')).toBe('33% · 1')
      expect(await shareOf(teacher, 'A')).toBe('0% · 0')
      expect(await shareOf(teacher, 'D')).toBe('0% · 0')
      await expect(p1.getByTestId('vote-state')).toHaveAttribute('data-state', 'closed', { timeout: 15_000 })
    })

    // ---- d9, the late joiner
    await teacher.goto(lessonUrl(AT.d9))
    phones.push(await phone(browser, base))
    const p3 = phones[3].page
    await step(`12. Late joiner (phone 3) enters after step 2 with ${N3}`, all, async () => {
      await p3.goto(link)
      await giveNumber(p3, N3)
      await phoneOnStep(p3, AT.d9)
      await p3.screenshot({ path: join(OUT, 'phone-late-d9-375.png') })
    })
    await step('13. d9: phone 1 votes D, phone 3 votes C, phone 2 skips', all, async () => {
      for (const p of [p1, p2, p4]) await phoneOnStep(p, AT.d9)
      const a = await voteAndTime(p1, teacher, 'D', 1, 'd9 phone 1 D')
      const b = await voteAndTime(p3, teacher, 'C', 2, 'd9 phone 3 C')
      return `${a} ms, ${b} ms`
    })
    await step('14. d9 Reveal: shares C 50% · 1, D 50% · 1', all, async () => {
      await reveal(teacher)
      await expect(teacher.getByTestId('opt-C')).toHaveAttribute('data-right', 'true')
      await expect.poll(() => shareOf(teacher, 'C')).toBe('50% · 1')
      expect(await shareOf(teacher, 'D')).toBe('50% · 1')
      expect(await shareOf(teacher, 'A')).toBe('0% · 0')
    })

    // ---- the fill slide f4 (shown, not answered)
    await teacher.goto(lessonUrl(AT.f4))
    await step('15. Fill slide f4 reaches the phones (fill pad shown)', all, async () => {
      await expect(teacher.getByTestId('lesson-qr')).toBeVisible()
      await teacher.screenshot({ path: join(OUT, 'fill-slide-f4-1366.png') })
      await expect(p1.getByTestId('vote-state')).toHaveAttribute('data-fill', /.+/, { timeout: 15_000 })
      await expect(p1.getByTestId('fill-pad')).toBeVisible()
      await p1.screenshot({ path: join(OUT, 'phone-fill-f4-375.png') })
    })

    // ---- results and the scores CSV
    await teacher.goto(lessonUrl(AT.r))
    let csv = ''
    await step('16. Results slide: "3 student numbers", Download scores', all, async () => {
      await expect(teacher.getByTestId('results-slide')).toBeVisible()
      await expect(teacher.getByTestId('scores-count')).toHaveText('3 student numbers', { timeout: 20_000 })
      await expect(teacher.getByTestId('result-votes-d7')).toContainText('2')
      await expect(teacher.getByTestId('result-votes-d8')).toContainText('3')
      await expect(teacher.getByTestId('result-votes-d9')).toContainText('2')
      await teacher.screenshot({ path: join(OUT, 'results-slide-1366.png') })
      const [dl] = await Promise.all([teacher.waitForEvent('download'), teacher.getByTestId('scores-download').click()])
      expect(dl.suggestedFilename()).toBe(`lesson-${code}-scores-${new Date().toISOString().slice(0, 10)}.csv`)
      const path = join(OUT, dl.suggestedFilename())
      await dl.saveAs(path)
      csv = (await (await dl.createReadStream()).toArray().then((b) => Buffer.concat(b))).toString('utf8')
      report.csv = path
      return path
    })
    await step('17. CSV: BOM, ";", CRLF, columns, percents, "yes (2)", the late joiner blank before it joined', all, async () => {
      expect(csv.charCodeAt(0)).toBe(0xfeff)
      expect(csv.endsWith('\r\n')).toBe(true)
      expect(csv.replace(/\r\n/g, '')).not.toMatch(/\n/)
      const lines = csv.slice(1).trimEnd().split('\r\n')
      const cells = (l: string) => l.split(';').map((c) => {
        expect(c).toMatch(/^".*"$/)
        return c.slice(1, -1)
      })
      const head = cells(lines[0])
      expect(head.slice(0, 5)).toEqual(['Student number', 'Correct', 'Answered', 'Seen', 'Percent'])
      expect(head.at(-1)).toBe('Same number on 2+ phones')
      const stepCols = head.slice(5, -1)
      // steps are numbered as on the projector (the schema slide is step 1), one column per vote and fill item of the plan
      expect(stepCols).toEqual(['Step 2 (d7)', 'Step 3 (d8)', 'Step 4 (d9)', 'Step 5 (f4)', 'Step 6 (d10)', 'Step 7 (f3)', 'Step 8 (d11)', 'Step 9 (f1)', 'Step 10 (d2)', 'Step 11 (f2)'])
      const want = (n: string, correct: number, answered: number, seen: number, pct: string, d7: string, d8: string, d9: string, same: string) => [n, String(correct), String(answered), String(seen), pct, d7, d8, d9, ...stepCols.slice(3).map(() => ''), same]
      const rows = lines.slice(1).map(cells)
      expect(rows).toEqual([
        // phone 1 + phone 4: d7 A right, d8 C then (later) B right, d9 D wrong
        want(N1, 2, 3, 3, '67', '1', '1', '0', 'yes (2)'),
        // phone 2: d7 B wrong, d8 B right, d9 skipped but seen
        want(N2, 1, 2, 3, '33', '0', '1', '0', ''),
        // phone 3 joined during d9: d7 and d8 not seen
        want(N3, 1, 1, 1, '100', '', '', '1', ''),
      ])
      return `${lines.length - 1} rows, ${head.length} columns`
    })

    // ------------------------------------------------------------ the projector at 100 / 125 / 150 % zoom
    // One teacher page only (two would fight over the room's question): the first is closed, the room carries over in localStorage.
    const state = await teacherCtx.storageState()
    await teacher.close()
    for (const z of [1, 1.25, 1.5]) {
      const pct = Math.round(z * 100)
      const ctx = await browser.newContext({ viewport: { width: Math.round(TEACHER.width / z), height: Math.round(TEACHER.height / z) }, deviceScaleFactor: z, storageState: state, serviceWorkers: 'block', baseURL: base })
      teacher = await ctx.newPage()
      for (const [what, at] of [['vote slide d10 + QR card', AT.d10], ['fill slide f4', AT.f4], ['results slide', AT.r]] as const) {
        await step(`18. Zoom ${pct}%: ${what} fits (no sideways scroll${at === AT.r ? '' : ', QR wholly visible'}${at === AT.f4 ? ', code not cut' : ''})`, all, async () => {
          await teacher.goto(lessonUrl(at))
          await teacher.reload() // a fresh load at this size, as the projector laptop would have
          if (at === AT.r) await expect(teacher.getByTestId('results-slide')).toBeVisible()
          else await expect(teacher.getByTestId('vote-qr')).toBeVisible()
          await expect(teacher.getByTestId('room-code').or(teacher.getByTestId('room-chip')).first()).toContainText(code)
          if (at === AT.r) await expect(teacher.getByTestId('scores-count')).toHaveText('3 student numbers', { timeout: 20_000 })
          await teacher.waitForTimeout(800)
          const file = join(OUT, `zoom${pct}-${slug(what)}.png`)
          await teacher.screenshot({ path: file })
          if (at === AT.d10) await teacher.getByTestId('lesson-qr').screenshot({ path: join(OUT, `zoom${pct}-qr-card.png`) })
          const fit = await fitCheck(teacher)
          report.zoom.push({ zoom: pct, what, file, ...fit })
          expect(fit.sideways, `sideways scroll ${fit.scrollW} > ${fit.viewport}`).toBe(false)
          if (at !== AT.r) expect(fit.qr?.inside, `QR ${JSON.stringify(fit.qr)} in ${fit.viewport}`).toBe(true)
          if (at === AT.f4) expect(fit.codeClipped, `fill code scrolls sideways inside its box (visible/full width ${fit.codeWidths} px)`).toBe(false)
          // running below the window is reported, not failed: the slide scrolls, but the class does not see that part without it
          return `${fit.viewport} css px, QR ${fit.qr ? `${fit.qr.w}px at ${fit.qr.x},${fit.qr.y}` : 'none'}, content ${fit.belowFold} px below the window`
        })
      }
      await ctx.close()
    }
    for (const x of phones) await x.ctx.close()
    phones.length = 0

    // ------------------------------------------------------------ room 2, box off
    const ctx2 = await browser.newContext({ viewport: TEACHER, serviceWorkers: 'block', baseURL: base })
    teacher = await ctx2.newPage()
    let code2 = ''
    await step('19. Box off: a new room, no number note (room create time)', all, async () => {
      await teacher.goto(lessonUrl(AT.d7))
      await expect(teacher.getByTestId('room-ask-number')).not.toBeChecked()
      const t0 = Date.now()
      await teacher.getByTestId('room-start').click()
      await expect(teacher.getByTestId('room-code')).toHaveText(/^[A-Z0-9]{4,8}$/)
      const ms = Date.now() - t0
      report.roomCreate.push({ room: 'numbers off', ms })
      code2 = (await teacher.getByTestId('room-code').innerText()).trim()
      await expect(teacher.getByTestId('room-numbers')).toHaveCount(0)
      return `room ${code2}, created in ${ms} ms`
    })
    if (code2) {
      phones.push(await phone(browser, base))
      const pa = phones[0].page
      await step('20. Box off: the phone goes straight to the letters (no number screen), votes, count arrives', all, async () => {
        await pa.goto(`/#vote=${code2}`)
        await phoneOnStep(pa, AT.d7)
        await expect(pa.getByTestId('vote-number-form')).toHaveCount(0)
        await expect(pa.getByTestId('vote-number')).toHaveCount(0)
        await pa.screenshot({ path: join(OUT, 'phone-anonymous-375.png') })
        return `${await voteAndTime(pa, teacher, 'A', 1, 'room 2 anonymous A')} ms`
      })
      await step('21. Box off: the results slide offers no scores', all, async () => {
        await teacher.goto(lessonUrl(AT.r))
        await expect(teacher.getByTestId('results-slide')).toBeVisible()
        await expect(teacher.getByTestId('result-votes-d7')).toContainText('1')
        // the box off is today's flow: no scores block and no "no scores" line either
        await expect(teacher.getByTestId('scores-block')).toHaveCount(0)
        await expect(teacher.getByTestId('scores-none')).toHaveCount(0)
      })
    }
  } finally {
    const lat = report.latency.map((l) => l.ms)
    const summary = lat.length ? { n: lat.length, min: Math.min(...lat), max: Math.max(...lat), median: [...lat].sort((a, b) => a - b)[Math.floor(lat.length / 2)], over3s: lat.filter((m) => m >= 3000).length } : null
    writeFileSync(join(OUT, 'report.json'), JSON.stringify({ ...report, latencySummary: summary, consoleErrors }, null, 2))
    const md = [
      `# Rehearsal ${report.started} on ${report.base}`,
      '',
      '| Step | Result | Time | Note |',
      '|---|---|---|---|',
      ...report.steps.map((s) => `| ${s.step} | ${s.ok ? 'pass' : '**FAIL**'} | ${s.ms} ms | ${(s.ok ? (s.note ?? '') : `${s.error} ${s.shots?.join(', ') ?? ''}`).replace(/\|/g, '/')} |`),
      '',
      `Room create: ${report.roomCreate.map((r) => `${r.room} ${r.ms} ms`).join(', ')}`,
      `Vote → projector: ${report.latency.map((l) => `${l.what} ${l.ms} ms`).join('; ')}`,
      summary ? `Summary: n=${summary.n}, min ${summary.min}, median ${summary.median}, max ${summary.max} ms, ${summary.over3s} at 3 s or more` : '',
      consoleErrors.length ? `Page errors: ${consoleErrors.join('; ')}` : 'Page errors (teacher): none',
    ].join('\n')
    writeFileSync(join(OUT, 'report.md'), md)
    for (const x of phones) await x.ctx.close().catch(() => undefined)
  }
  const failed = report.steps.filter((s) => !s.ok).map((s) => s.step)
  expect(failed, 'failed steps (see test-results/rehearsal/report.md)').toEqual([])
})
