// A short messenger video of tour chapter 4 (Data Mining mock exam), from the shots of record.mjs (scripts/tour/out/):
//   node scripts/tour/video.mjs [--out=<folder>] [--sec=1.4]
// Writes dm-mock-tour.mp4 (1280x720) and dm-mock-tour-square.mp4 (1080x1080): quick cuts, the caption burned in, the red / blue box of
// the tour on each shot, ending on the address. H.264 + yuv420p + faststart, so WhatsApp and Telegram play it. Needs ffmpeg and a run of
// `record.mjs --only=4` (shots dm-NN.png). Frames are drawn in Chromium (Playwright), not by ffmpeg filters, so the text is crisp.
import { chromium } from '@playwright/test'
import { readFileSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? '').split('=').slice(1).join('=') || d
const OUT = arg('out', 'D:/docs/2. study/Claude/0. Claude code/22. Quaera/research/exam-bank/out')
const SEC = Number(arg('sec', '1.4'))
const END_SEC = 3
const URL = 'lab.quaera.app/#mock=dm'
const meta = JSON.parse(readFileSync(join(here, 'out', 'steps.json'), 'utf8'))
const step = (n) => meta.steps.filter((s) => s.chapter === 4)[n - 1] // n-th step of the chapter
// the shots of the tour and the short caption of each (the tour's own captions are longer than a cut of 1.5 s allows)
const CUTS = [
  [1, 'Open lab.quaera.app/#mock=dm'],
  [2, 'Two papers: Exam level, or Harder than the exam'],
  [3, 'Start: 30 questions, 45 minutes'],
  [4, 'Pick an answer'],
  [6, 'Figure questions, like this U-matrix'],
  [8, 'Enlarge a picture to read it'],
  [10, 'Submit when you are done'],
  [11, 'Your score out of 20, like the real exam'],
  [12, 'What to review, with the slides to reread'],
  [13, 'Every answer explained: the why'],
  [15, 'Study card and questions for each topic'],
]
const tmp = join(tmpdir(), 'dm-mock-tour-frames')
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true })
mkdirSync(OUT, { recursive: true })

const img = (s) => 'data:image/png;base64,' + readFileSync(join(here, 'out', 'img', s.img)).toString('base64') // a data URI: a page from setContent cannot open file:// pictures
const COL = { click: '#dc2626', choose: '#15803d', look: '#2563eb', edit: '#dc2626' }
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const page = (w, h, square, body) => `<!doctype html><meta charset=utf-8><style>
  *{box-sizing:border-box;margin:0}body{width:${w}px;height:${h}px;background:#0b1220;font-family:system-ui,'Segoe UI',sans-serif;color:#fff;position:relative;overflow:hidden}
  .shot{position:absolute;left:0;top:0;width:${w}px;height:${w * 9 / 16}px;overflow:hidden;background:#fff}
  .shot img{width:100%;height:100%;display:block}
  .box{position:absolute;border-radius:6px;border:4px solid var(--c);box-shadow:0 0 0 6px color-mix(in srgb,var(--c) 30%,transparent)}
  .box.look{box-shadow:0 0 0 3px var(--c),0 0 0 2000px rgba(15,23,42,.22)}
  .cap{position:absolute;left:0;right:0;${square ? `top:${w * 9 / 16}px;bottom:0;padding:44px 56px;display:flex;flex-direction:column;justify-content:center;font-size:62px;font-weight:700;line-height:1.2` : `bottom:0;height:112px;padding:0 44px;display:flex;align-items:center;background:rgba(11,18,32,.92);font-size:42px;font-weight:700`}}
  .cap small{display:block;font-size:30px;font-weight:500;color:#9ca3af;margin-top:22px}
  .end{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;height:100%;text-align:center;background:linear-gradient(135deg,#14532d,#15803d)}
  .end b{font-size:${square ? 76 : 70}px;line-height:1.15;padding:0 40px}.end span{font-size:${square ? 44 : 40}px;background:#fff;color:#14532d;font-weight:800;padding:14px 34px;border-radius:16px;font-family:ui-monospace,Consolas,monospace}.end i{font-style:normal;font-size:32px;opacity:.9}
</style>${body}`

const frames = []
const browser = await chromium.launch()
for (const [variant, w, h] of [['', 1280, 720], ['-square', 1080, 1080]]) {
  const sq = variant === '-square'
  const pg = await browser.newPage({ viewport: { width: w, height: h } })
  const list = []
  let i = 0
  for (const [n, cap] of CUTS) {
    const s = step(n)
    if (!s) throw new Error(`no shot ${n} of chapter 4: run record.mjs --only=4 first`)
    const b = s.box
    const box = b ? `<div class="box ${s.kind}" style="--c:${COL[s.kind] ?? '#dc2626'};left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%"></div>` : ''
    await pg.setContent(page(w, h, sq, `<div class="shot"><img src="${img(s)}">${box}</div><div class="cap"><span>${esc(cap)}</span></div>`))
    await pg.waitForFunction(() => document.images[0].complete)
    const f = join(tmp, `f${variant}-${String(++i).padStart(2, '0')}.png`)
    await pg.screenshot({ path: f }); list.push([f, SEC])
  }
  await pg.setContent(page(w, h, sq, `<div class="end"><b>The Data Mining mock exam is checked and fixed</b><span>${URL}</span><i>Quaera Lab · free, runs in your browser</i></div>`))
  const f = join(tmp, `f${variant}-end.png`)
  await pg.screenshot({ path: f }); list.push([f, END_SEC])
  await pg.close()
  // ffmpeg concat list: the last file is repeated (a known concat quirk, otherwise its duration is dropped)
  const txt = list.map(([p, d]) => `file '${p.replace(/\\/g, '/')}'\nduration ${d}`).join('\n') + `\nfile '${list.at(-1)[0].replace(/\\/g, '/')}'\n`
  writeFileSync(join(tmp, `list${variant}.txt`), txt)
  const out = join(OUT, `dm-mock-tour${variant}.mp4`)
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(tmp, `list${variant}.txt`), '-vf', `fps=25,scale=${w}:${h},format=yuv420p`, '-t', String(list.reduce((a, [, d]) => a + d, 0)), '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-movflags', '+faststart', '-an', out], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error('ffmpeg failed')
  frames.push(out)
}
await browser.close()
console.log(frames.join('\n'))
