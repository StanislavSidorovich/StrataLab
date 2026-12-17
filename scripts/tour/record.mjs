// Shoots the guided tour of the live site, one PNG per step, taken just before the action:
//   node scripts/tour/record.mjs [--only=1,2,3] [--site=https://lab.quaera.app]
// Output in scripts/tour/out/: img/NN.png and steps.json (chapter, caption, note, action kind, box as % of the image, edit words).
// Then: node scripts/tour/encode.mjs  (WebP + steps.js into public/tour/).
// A step that fails (a selector changed on the live site) stops the run with its name and writes nothing.
import { chromium } from '@playwright/test'
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? '').split('=')[1] ?? d
const SITE = arg('site', 'https://lab.quaera.app')
const ONLY = arg('only', '1,2,3').split(',').map(Number)
const OUT = join(here, 'out')
const IMG = join(OUT, 'img')
const QUIZ_DIR = process.env.TOUR_IMG ?? 'C:/Users/gl502vs/Desktop/Quaera class 2026-12-17/img'
const W = 1600, H = 900
rmSync(IMG, { recursive: true, force: true })
mkdirSync(IMG, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const QUIZ = ['lab-quiz-board.jpg', 'lab-quiz-phone.jpg']
for (const f of QUIZ) if (!existsSync(join(QUIZ_DIR, f))) { console.error(`Missing image ${join(QUIZ_DIR, f)} (set TOUR_IMG to the folder)`); process.exit(1) }

// the only thing injected into the page: the quiz still (no cursor, no caption: the player draws those)
const overlay = () => {
  window.__tour = {
    still: (srcs) => {
      const d = document.createElement('div'); d.id = 'tour-still'
      d.style.cssText = 'position:fixed;inset:0;background:#111827;z-index:2147483644;display:flex;align-items:center;justify-content:center;gap:28px;padding:20px'
      for (const s of srcs) { const i = document.createElement('img'); i.src = s; i.style.cssText = 'max-height:100%;max-width:48%;object-fit:contain;border-radius:10px;box-shadow:0 6px 30px rgba(0,0,0,.5)'; d.append(i) }
      document.documentElement.append(d)
    },
    unstill: () => document.getElementById('tour-still')?.remove(),
  }
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: W, height: H }, locale: 'en-GB' })
await context.addInitScript(overlay)
await context.route('**/__tour/*', (route) => route.fulfill({ path: join(QUIZ_DIR, new URL(route.request().url()).pathname.split('/').pop()), contentType: 'image/jpeg' }))
const page = await context.newPage()
// "Solution" asks confirm(); Playwright dismisses a dialog by default, which cancelled it
page.on('dialog', (d) => d.accept())

const steps = []
const chapters = []
let current = null
let lastStep = '(start)'
const T = (id) => page.getByTestId(id)
const task = () => page.locator('.ps-task:visible').first()

async function fail(err) {
  console.error(`\nTOUR FAILED at step "${lastStep}":\n${err?.message ?? err}\n`)
  await page.screenshot({ path: join(OUT, 'FAIL.png') }).catch(() => {})
  await browser.close().catch(() => {})
  process.exit(1)
}

/** Scrolls every scrolling ancestor so the element is comfortably inside (instant: only the shot matters). */
async function intoView(loc, block = 'center') {
  const el = loc.first()
  await el.waitFor({ state: 'visible', timeout: 20000 })
  const moved = await el.evaluate((node, block) => {
    let moved = false
    const r = node.getBoundingClientRect()
    let p = node.parentElement, dy = 0
    while (p && p !== document.body) {
      const o = getComputedStyle(p).overflowY
      if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 4) {
        const c = p.getBoundingClientRect()
        const top = r.top - dy, bottom = r.bottom - dy
        const inside = top >= c.top + 6 && bottom <= c.bottom - 6
        if (block === 'start' || !inside) {
          const want = block === 'start' ? c.top + 10 : c.top + Math.max(6, (c.height - r.height) / 2)
          const delta = top - want
          p.scrollBy({ top: delta, behavior: 'instant' }); dy += delta; moved = true
        }
      }
      p = p.parentElement
    }
    if (!moved && document.querySelector('[data-testid="mock-result"],[data-testid="mock-attempt"],[data-testid="mock-start"]')) {
      const vh = window.innerHeight
      if (block === 'start' || r.top < 100 || r.bottom > vh - 20) { window.scrollBy({ top: r.top - (block === 'start' ? 100 : Math.max(20, (vh - r.height) / 2)), behavior: 'instant' }); moved = true }
    }
    return moved
  }, block)
  if (moved) await sleep(250)
  return el
}
/**
 * The editor of a task cell mounts lazily (IntersectionObserver, 600 px margin) and the task panel scrolls on its own,
 * so below the fold there is no `.cm-editor` yet. Scrolls the panel down in small steps until the editor exists.
 */
async function mountEditor(cell) {
  const ed = cell.locator('.cm-editor').first()
  for (let i = 0; i < 20; i++) {
    if (await ed.count()) return ed
    await cell.evaluate((node) => {
      let p = node
      while (p && p !== document.body) {
        const o = getComputedStyle(p).overflowY
        if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 4) p.scrollBy({ top: 400, behavior: 'instant' })
        p = p.parentElement
      }
    })
    await sleep(250)
  }
  await ed.waitFor({ state: 'attached', timeout: 20000 }) // loud failure with the step name
  return ed
}
const pct = (b) => ({ x: +(b.x / W * 100).toFixed(2), y: +(b.y / H * 100).toFixed(2), w: +(b.width / W * 100).toFixed(2), h: +(b.height / H * 100).toFixed(2) })

/**
 * One step; the shot is taken before the action, the next step's shot shows its result.
 * kind: click | choose | edit | look.  opts: target (locator of the box), view, pad, note, dwell (s), before(), act(), settle (ms), edit {old, neu}.
 */
async function step(kind, caption, opts = {}) {
  lastStep = `${current.id}: ${caption}`
  try {
    let box = null
    const extra = {}
    if (opts.target) {
      const el = await intoView(opts.target, opts.view ?? 'center')
      if (opts.before) await opts.before()
      await sleep(200)
      if (kind === 'edit') {
        // the box of the word that changes, from the DOM (a Range over the line's text)
        box = await el.evaluate((node, old) => {
          const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
          for (let t = w.nextNode(); t; t = w.nextNode()) {
            const i = t.data.indexOf(old)
            if (i >= 0) { const g = document.createRange(); g.setStart(t, i); g.setEnd(t, i + old.length); const b = g.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }
          }
          return null
        }, opts.edit.old)
        if (!box) throw new Error(`word "${opts.edit.old}" not found in the line`)
        extra.edit = { old: opts.edit.old, neu: opts.edit.neu }
      } else box = await el.boundingBox()
      if (opts.pad) box = { x: box.x - opts.pad, y: box.y - opts.pad, width: box.width + 2 * opts.pad, height: box.height + 2 * opts.pad }
      // opts.clip: the box stops at the top of this element (the sticky Run / Check bar covers the lower part of an editor taller than the panel)
      const lim = opts.clip ? await opts.clip.boundingBox() : null
      const x0 = Math.max(0, box.x), y0 = Math.max(0, box.y), x1 = Math.min(W, box.x + box.width), y1 = Math.min(H, box.y + box.height, lim ? lim.y - 4 : H)
      box = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
    } else if (opts.before) await opts.before()
    const n = steps.length + 1
    const file = `${String(n).padStart(2, '0')}.png`
    await page.screenshot({ path: join(IMG, file) })
    steps.push({ n, chapter: current.id, kind, caption, ...(opts.note ? { note: opts.note } : {}), img: file, box: box ? pct(box) : null, ...extra, ...(opts.dwell ? { dwell: opts.dwell } : {}) })
    if (opts.act) await opts.act()
    await sleep(opts.settle ?? 400)
  } catch (e) { e.message = `${lastStep}\n${e.message}`; throw e }
}
const chapter = (id, title) => { current = { id, title }; chapters.push(current) }
const click = (loc) => async () => { await loc.first().click() }
const shownResult = async () => { await task().getByText(/\d+ rows? · \d+ ms/).waitFor({ timeout: 120000 }); await sleep(400) }
const answers = () => page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio')

try {
  // ---------- boot: fresh profile, wait for the engine ----------
  lastStep = 'open the site'
  await page.goto(`${SITE}/#practice=exam&task=ex2-fix-left-join`)
  await page.getByText(/saved in this browser/).waitFor({ timeout: 90000 })
  await task().getByText(/Task 2\.3/).waitFor({ timeout: 30000 })
  await sleep(1200)

  // ================= 1 In class =================
  if (ONLY.includes(1)) {
    chapter(1, 'In class')
    const run = task().getByRole('button', { name: 'Run', exact: true })
    const check = task().getByRole('button', { name: 'Check', exact: true })
    const line3 = task().locator('.cm-line', { hasText: /^JOIN exam\.loans/ })
    await step('look', 'A task with a bug: the report should list every Lisbon member, zero loans included', { target: task().getByText(/Task 2\.3/), view: 'start', pad: 8, note: 'One task at a time: the question, an editor and a Check button', dwell: 3.4 })
    await step('look', 'The expected answer is shown next to the editor: 4 rows, Kátia Reis with 0 loans', { target: task().getByTestId('expected-rows'), view: 'start', pad: 6, note: 'The target is on screen, so you know when you are done', dwell: 3.4 })
    await step('click', 'Run the query as it is', { target: run, act: click(run), settle: 500 })
    await step('look', 'It runs, but one member is missing: 3 rows, not 4', { target: task().getByText(/\d+ rows? · \d+ ms/).locator('xpath=..'), before: shownResult, pad: 4, note: '3 rows: Kátia Reis is missing, she has no loans', dwell: 3.4 })
    await step('edit', 'One word is wrong: JOIN drops members with no loans. Change it to LEFT JOIN on line 3', {
      target: line3, edit: { old: 'JOIN', neu: 'LEFT JOIN' }, note: 'INNER JOIN keeps only matching pairs; LEFT JOIN keeps every member', dwell: 4.6,
      act: async () => { await line3.first().click({ position: { x: 4, y: 6 } }); await page.keyboard.press('Home'); await page.keyboard.type('LEFT ', { delay: 20 }) },
    })
    await step('click', 'Run it again', { target: run, act: click(run), settle: 500 })
    await step('look', 'Now Kátia Reis is back, with 0 loans: 4 rows', { target: task().getByText(/\d+ rows? · \d+ ms/).locator('xpath=..'), before: shownResult, pad: 4, note: 'Same result as the expected answer', dwell: 3.2 })
    await step('click', 'Check compares it with the right answer', { target: check, act: click(check), settle: 800 })
    await step('look', 'Right: all 4 rows match', { target: task().getByText(/^Correct/).first(), pad: 8, note: 'Right: LEFT JOIN keeps members with no loans', dwell: 3.2 })
    const rail = page.locator('[data-testid="rail-test"][data-section="joins"]')
    await step('click', 'Now the end-of-section test: "Test this section" in the sidebar', { target: rail, act: async () => { await rail.click(); await T('mock-attempt').waitFor({ timeout: 15000 }); await sleep(600) } })
    await step('choose', 'Question 1: pick an answer', { target: answers().first(), note: 'Seven questions, no timer, one point each', act: click(answers().first()) })
    await step('click', 'Next question', { target: T('mock-next'), act: click(T('mock-next')) })
    await step('choose', 'Question 2: pick an answer', { target: answers().nth(1), act: click(answers().nth(1)) })
    await step('click', 'Submit the test', { target: T('mock-submit'), act: async () => { await T('mock-submit').click(); await T('mock-submit-final').click({ timeout: 4000 }).catch(() => {}); await T('mock-result').waitFor({ timeout: 15000 }); await sleep(500) } })
    await step('look', 'The score, and what to review', { target: T('mock-result'), view: 'start', note: 'Score, then the topics to review, each with its tasks', dwell: 3.6 })
    await step('look', 'Every topic you missed comes with a link back to its lesson and tasks', { target: T('mock-review'), view: 'start', dwell: 3.4 })
    await step('look', 'In class the same test runs as a live quiz: phones by QR', {
      before: async () => { await page.evaluate((s) => window.__tour.still(s), QUIZ.map((f) => '/__tour/' + f)); await sleep(1200) }, dwell: 4,
      act: async () => { await page.evaluate(() => window.__tour.unstill()) },
    })
  }

  // ================= 2 At home =================
  if (ONLY.includes(2)) {
    chapter(2, 'At home')
    await page.goto(`${SITE}/#practice=exam`); await sleep(1500)
    const all = T('rail-all').or(page.getByRole('button', { name: /^All topics/ })).first()
    await step('click', 'At home: open All topics, in your own order', { target: all, act: click(all), note: 'All 110 tasks, section by section', settle: 900 })
    const joins = page.getByRole('button', { name: /^2\s*JOINs/ }).or(page.getByRole('link', { name: /^2\s*JOINs/ })).last()
    await step('click', 'Pick a section: 2 JOINs', { target: joins, act: click(joins), settle: 1000 })
    const cov = page.getByRole('button', { name: /Course coverage/ }).first()
    await step('click', 'Course coverage: does this section cover the course?', { target: cov, act: click(cov), settle: 700 })
    await step('look', 'It lists the lecture topics the section covers: 100% here', { target: page.getByText(/Course coverage \d+%/).locator('xpath=..'), pad: 6, note: 'You can see what the exam can ask, and what you have not practised', dwell: 3.6 })
    await page.keyboard.press('Escape')
    const s8 = page.getByRole('link', { name: /^8\s*Triggers/ }).or(page.getByRole('button', { name: /^8\s*Triggers/ })).first()
    await step('click', 'Section 8: triggers, cursors and views', { target: s8, act: click(s8), settle: 1500 })
    const card = page.getByTestId('why-card').and(page.locator(':visible')).first()
    await step('look', '"Why this topic": what it is for, in a short story', { target: card.getByTestId('why-problem').or(card).first(), view: 'start', note: 'Every section starts with what it is for', dwell: 3.6 })
    await step('look', 'Then input, query and the refused result: the rule at work', { target: card.getByTestId('why-strip'), view: 'center', note: 'The database refuses the second loan of the same book', dwell: 3.6 })
    const hint = task().getByRole('button', { name: /^Hint/ })
    await step('click', 'A trigger task: stuck? Open the hint', { target: hint, act: click(hint), settle: 600 })
    const sol = task().getByRole('button', { name: 'Solution' })
    await step('click', 'Still stuck? Show the solution', { target: sol, act: click(sol), settle: 900 })
    const solEditor = await mountEditor(task())
    await step('look', 'The solution is the full query, ready to read and compare', { target: solEditor, view: 'start', pad: 4, clip: task().getByRole('button', { name: 'Run', exact: true }), dwell: 3.4 })
    const gd = page.getByTestId('go-deeper-toggle').first()
    await step('look', 'Go deeper: a short lesson on the hard topic, step by step', { target: gd, view: 'center', pad: 6, note: 'Hard topics come with a few minutes of lesson and examples you can run', dwell: 3.4 })
  }

  // ================= 3 Before the exam =================
  if (ONLY.includes(3)) {
    chapter(3, 'Before the exam')
    await page.goto(`${SITE}/#practice=exam&at=joins`); await page.evaluate(() => window.scrollTo(0, 0)); await sleep(1500)
    await step('click', 'Before the exam: the green Mock exam button', { target: T('rail-mock'), act: async () => { await T('rail-mock').click(); await T('mock-start').waitFor({ timeout: 15000 }); await sleep(500) }, note: 'Questions in the style of the exam, from the lecture slides' })
    await step('click', 'Choose topics: one lecture is enough', { target: T('topics-choose'), act: async () => { await T('topics-choose').click(); await T('topics-clear').click(); await sleep(300) } })
    const lec = T('mock-units').getByRole('checkbox', { name: /^Lecture 10/ })
    await step('choose', 'Tick Lecture 10: joins, subqueries, GROUP BY', { target: lec, act: async () => { await lec.check() } })
    await step('click', 'Quick 10: ten questions, no timer', { target: T('preset-quick'), act: async () => { await T('preset-quick').click(); await T('mock-attempt').waitFor({ timeout: 15000 }); await sleep(500) }, note: 'Standard has 20 questions and a timer; Exam-like has 30' })
    await step('choose', 'Answer a question', { target: answers().first(), act: click(answers().first()) })
    await step('click', 'Not sure? Flag it for review', { target: T('mock-flag'), act: click(T('mock-flag')) })
    await step('click', 'Next question', { target: T('mock-next'), act: click(T('mock-next')) })
    await step('choose', 'Answer the next one', { target: answers().nth(1), act: click(answers().nth(1)) })
    await step('click', 'Submit', { target: T('mock-submit'), note: 'Unanswered and flagged questions are listed before you confirm', act: async () => { await T('mock-submit').click(); await sleep(600) } })
    await step('click', 'Confirm: submit the attempt', { target: T('mock-submit-final'), act: async () => { await T('mock-submit-final').click(); await T('mock-result').waitFor({ timeout: 15000 }); await sleep(500) } })
    await step('look', 'The score, and what to review first', { target: T('mock-result'), view: 'start', note: 'Weakest topics first, with the slides to reread', dwell: 3.6 })
    const link = T('mock-review').locator('li', { hasText: /^CROSS JOIN & INNER JOIN/ }).first().getByRole('link', { name: /^Task 2\.3/ })
    await step('click', 'One click from a weak topic to its tasks', { target: link, view: 'center', act: async () => { await link.click(); await task().getByText(/Task 2\.3/).waitFor({ timeout: 15000 }); await sleep(600) } })
    await step('look', 'You land on the task, ready to practise', { target: task().getByText(/Task 2\.3/), view: 'start', pad: 8, dwell: 3 })
  }
} catch (e) { await fail(e) }

await browser.close()
writeFileSync(join(OUT, 'steps.json'), JSON.stringify({ width: W, height: H, chapters, steps }, null, 2))
console.log(`OK ${steps.length} steps in ${chapters.length} chapters`)
