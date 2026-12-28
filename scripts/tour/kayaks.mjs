// Shoots the River Kayaks tour (public/tour/kayaks/) from a running production build: seven 1600x900 WebP pictures and steps.js.
// The player, its styles and the page are the ones of /tour/ (public/tour/kayaks/index.html).
// Usage: node scripts/tour/kayaks.mjs [--base=http://localhost:4173] [--email=<file.png>]
// --email also writes the picture for a mail: rule 1 at See beside rule 1 at Blank. Needs ffmpeg for the WebP files.
import { chromium } from '@playwright/test'
import { writeFileSync, mkdirSync, rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const arg = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3)
const BASE = arg('base', 'http://localhost:4173')
const EMAIL = arg('email', '')
const DEST = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'tour', 'kayaks')
const TMP = mkdtempSync(join(tmpdir(), 'kayaks-tour-'))
const SCREEN = { width: 1920, height: 1080 }
const OUT = { width: 1600, height: 900 }
mkdirSync(DEST, { recursive: true })

const browser = await chromium.launch()
const errors = []

// A clean browser every time: no progress marks, nothing folded by an earlier shot.
async function open(step, viewport = SCREEN) {
  const context = await browser.newContext({ viewport, colorScheme: 'light' })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${BASE}/#project=kayaks&step=${step}`)
  await page.getByTestId('project-page').waitFor()
  await page.getByText(/(Loading|Starting) DuckDB/).waitFor({ state: 'detached', timeout: 90000 })
  await page.waitForTimeout(700)
  return page
}
async function level(page, name) {
  await page.getByTestId(`level-${name}`).click()
  await page.getByTestId('stage-5').click() // puts the code at the top of the screen
  await page.mouse.move(2, 2)
  await page.evaluate(() => document.activeElement?.blur())
  await page.waitForTimeout(1200)
}
const rect = async (locator) => locator.first().boundingBox()
const union = (...r) => {
  const x = Math.min(...r.map((a) => a.x)), y = Math.min(...r.map((a) => a.y))
  return { x, y, width: Math.max(...r.map((a) => a.x + a.width)) - x, height: Math.max(...r.map((a) => a.y + a.height)) - y }
}
const grow = (r, pad) => ({ x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad })
const pct = (r, of) => ({ x: +((100 * r.x) / of.width).toFixed(2), y: +((100 * r.y) / of.height).toFixed(2), w: +((100 * r.width) / of.width).toFixed(2), h: +((100 * r.height) / of.height).toFixed(2) })
const clipOf = async (page, r) => ({ data: (await page.screenshot({ clip: r })).toString('base64'), width: r.width, height: r.height })

const steps = []
function webp(png, n) {
  const file = `${String(n).padStart(2, '0')}.webp`
  const from = join(TMP, `${n}.png`)
  writeFileSync(from, png)
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', from, '-vf', `scale=${OUT.width}:${OUT.height}:flags=lanczos`, '-c:v', 'libwebp', '-quality', '92', '-compression_level', '6', join(DEST, file)], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error('ffmpeg failed')
  return file // relative to the page's own folder
}
function add(png, kind, box, of, caption, dwell) {
  const n = steps.length + 1
  steps.push({ n, chapter: 1, kind, caption, note: '', img: webp(png, n), box: pct(box, of), dwell })
}

// Pictures put together from pieces of the screen: rows of [label, piece] at one scale, on a plain page.
async function compose(width, height, rows, scale) {
  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent(`<style>
    body { margin: 0; height: 100vh; display: flex; flex-direction: column; justify-content: center; gap: 22px; background: #eef0f3; font: 16px system-ui, 'Segoe UI', sans-serif; color: #1f2937; }
    .row { display: flex; gap: 20px; align-items: center; padding: 0 24px; }
    .label { width: 190px; flex: none; }
    .label b { display: block; font-size: 30px; color: #166534; }
    .label span { font-size: 18px; line-height: 1.3; display: block; }
    img { display: block; border: 1px solid #d1d5db; border-radius: 10px; background: #fff; box-shadow: 0 2px 10px rgba(0, 0, 0, .12); }
  </style>${rows.map(([title, text, piece], i) => `<div class="row"><div class="label"><b>${title}</b><span>${text}</span></div><img id="p${i}" width="${Math.round(piece.width * scale)}" src="data:image/png;base64,${piece.data}"></div>`).join('')}`)
  await page.waitForFunction(() => [...document.images].every((i) => i.complete))
  const boxes = []
  for (let i = 0; i < rows.length; i++) boxes.push(await page.locator(`#p${i}`).boundingBox())
  const png = await page.screenshot()
  await page.close()
  return { png, boxes }
}

// 1. The tables of the shop
{
  const page = await open('tables')
  const title = page.getByText('Five tables', { exact: true })
  await page.mouse.move(960, 700)
  const top = (await rect(title)).y
  await page.mouse.wheel(0, top - 130)
  await page.waitForTimeout(900)
  await page.mouse.move(2, 2)
  const card = title.locator('xpath=ancestor::section[1] | ancestor::div[contains(@class,"mk-card")][1]').first()
  const r = await rect(card)
  add(await page.screenshot(), 'look', { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, SCREEN.height - r.y - 8) }, SCREEN, 'A small kayak shop: five tables, with made-up rows.', 4.5)
  await page.context().close()
}
// 2 and 3. The six rules, then rule 1 in simple words (one screen)
{
  const page = await open('only-in')
  await page.mouse.move(2, 2)
  const shot = await page.screenshot()
  add(shot, 'click', grow(await rect(page.getByTestId('project-steps').getByRole('link', { name: /Only a kayak that is in/ })), 2), SCREEN, 'Six rules, each kept by a trigger. Start with rule 1.', 4.5)
  add(shot, 'look', grow(await rect(page.getByTestId('project-simple')), 10), SCREEN, 'First, the rule in simple words.', 5)
  await page.context().close()
}
// 4. See
{
  const page = await open('only-in')
  await level(page, 'see')
  const code = union(await rect(page.getByTestId('annotated-code').last()), await rect(page.getByTestId('project-check')))
  add(await page.screenshot(), 'look', grow(code, 6), SCREEN, 'See: the finished trigger, with a note at every line.', 6)
  await page.context().close()
}
// 5. Tiles, Type, Lines
{
  const pieces = []
  for (const name of ['tiles', 'type', 'lines']) {
    const page = await open('only-in')
    await level(page, name)
    const board = await rect(page.getByTestId('level-board'))
    // Tiles keeps its pieces in the right column (the level button has the same test id, so the last one)
    const bank = name === 'tiles' ? await page.getByTestId('level-tiles').last().boundingBox() : null
    const right = bank ? bank.x + bank.width + 8 : board.x + board.width + 8
    pieces.push(await clipOf(page, { x: board.x - 8, y: board.y, width: right - board.x + 8, height: 322 }))
    await page.context().close()
  }
  const { png, boxes } = await compose(OUT.width, OUT.height, [
    ['Tiles', 'fill the gaps with ready pieces', pieces[0]],
    ['Type', 'more gaps, no pieces', pieces[1]],
    ['Lines', 'only the notes are left', pieces[2]],
  ], 0.78)
  add(png, 'look', grow(union(...boxes), 6), OUT, 'Then less help at each level: Tiles, Type, Lines.', 6)
}
// 6. Blank, and the cases Check runs
{
  const page = await open('only-in')
  const table = page.getByTestId('case-table')
  await table.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await page.mouse.move(2, 2)
  await page.waitForTimeout(900)
  const cases = await clipOf(page, grow(await rect(table), 8))
  await level(page, 'blank')
  const board = await rect(page.getByTestId('project-levels'))
  const check = await rect(page.getByTestId('project-check'))
  const top = board.y + board.height + 4
  const area = { x: check.x - 8, y: top, width: 1150, height: check.y + check.height + 10 - top }
  const editor = await clipOf(page, area)
  await page.context().close()
  const scale = 0.78
  const { png, boxes } = await compose(OUT.width, OUT.height, [
    ['Blank', 'an empty editor: write the whole trigger', editor],
    ['Check', 'runs your code on these cases', cases],
  ], scale)
  const b = boxes[0]
  add(png, 'click', grow({ x: b.x + (check.x - area.x) * scale, y: b.y + (check.y - area.y) * scale, width: check.width * scale, height: check.height * scale }, 3), OUT, 'Blank: write it all, then Check runs it on example cases.', 6)
}
// 7. Quick questions
{
  const page = await open('only-in')
  await page.getByTestId('stage-4').click()
  await page.waitForTimeout(900)
  const quiz = page.getByTestId('project-quiz')
  await quiz.locator('summary').click()
  await quiz.evaluate((e) => e.scrollIntoView({ block: 'end' }))
  await page.mouse.move(2, 2)
  await page.waitForTimeout(900)
  const r = await rect(quiz)
  const y = Math.max(r.y, 110)
  add(await page.screenshot(), 'look', { x: r.x, y, width: r.width, height: Math.min(r.y + r.height, SCREEN.height - 6) - y }, SCREEN, 'Short questions check that the idea is understood.', 5)
  await page.context().close()
}

writeFileSync(join(DEST, 'steps.js'), `window.TOUR = ${JSON.stringify({ width: OUT.width, height: OUT.height, chapters: [{ id: 1, title: 'River Kayaks' }], steps })}\n`)

// The picture for the mail: the same rule, read at See (without the notes) and written at Blank. A narrower window, so the code stays large.
if (EMAIL) {
  const narrow = { width: 900, height: 1080 }
  const see = await open('only-in', narrow)
  await level(see, 'see')
  await see.getByTestId('notes-toggle').last().click()
  await see.waitForTimeout(600)
  const left = await clipOf(see, grow(await rect(see.getByTestId('annotated-code').last()), 2))
  await see.context().close()
  const blank = await open('only-in', narrow)
  await level(blank, 'blank')
  const levels = await rect(blank.getByTestId('project-levels'))
  const check = await rect(blank.getByTestId('project-check'))
  const editor = await rect(blank.locator('.cm-editor').first())
  const right = await clipOf(blank, { x: editor.x - 2, y: editor.y - 2, width: editor.width + 4, height: check.y + check.height + 8 - editor.y })
  await blank.context().close()
  if (levels.width > narrow.width) throw new Error('the narrow window did not fit')
  const page = await browser.newPage({ viewport: { width: 1600, height: 200 } })
  await page.setContent(`<style>
    body { margin: 0; width: 1600px; background: #eef0f3; font: 16px system-ui, 'Segoe UI', sans-serif; color: #1f2937; }
    .cap { font-size: 30px; font-weight: 700; text-align: center; padding: 22px 24px 4px; }
    .two { display: flex; gap: 24px; padding: 16px 24px 28px; align-items: stretch; }
    .col { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    h2 { font-size: 24px; color: #166534; margin: 0 0 10px; }
    .box { flex: 1; background: #fff; border: 1px solid #d1d5db; border-radius: 12px; padding: 8px; overflow: hidden; }
    img { display: block; width: 100%; }
  </style><div class="cap">The same rule: first you read it, at the end you write it</div>
  <div class="two"><div class="col"><h2>See</h2><div class="box"><img src="data:image/png;base64,${left.data}"></div></div><div class="col"><h2>Blank</h2><div class="box"><img src="data:image/png;base64,${right.data}"></div></div></div>`)
  await page.waitForFunction(() => [...document.images].every((i) => i.complete))
  mkdirSync(dirname(resolve(EMAIL)), { recursive: true })
  await page.screenshot({ path: resolve(EMAIL), fullPage: true })
  await page.close()
}

await browser.close()
rmSync(TMP, { recursive: true, force: true })
if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`)
console.log(`${steps.length} steps in public/tour/kayaks/${EMAIL ? `, mail picture: ${EMAIL}` : ''}`)
