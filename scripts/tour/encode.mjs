// Turns scripts/tour/out/img/*.png + steps.json into public/tour/: images (WebP when ffmpeg can, else PNG), steps.js and the quiz stills.
// Usage: node scripts/tour/encode.mjs [--quality=92]. Removes the old video files from public/tour/.
// A run that shot only some chapters (record.mjs --only=4) is merged into the tour already in public/tour/: the chapters in
// out/steps.json replace their old versions (and their old pictures), every other chapter and picture stays as it is.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
const OUT = join(here, 'out')
const DEST = join(here, '..', '..', 'public', 'tour')
const quality = (process.argv.find((a) => a.startsWith('--quality=')) ?? '--quality=92').split('=')[1]
mkdirSync(DEST, { recursive: true })
for (const f of readdirSync(DEST)) if (/\.(mp4|webm|jpg|png|json)$/.test(f)) rmSync(join(DEST, f))

const meta = JSON.parse(readFileSync(join(OUT, 'steps.json'), 'utf8'))
// what is already published
let old = null
try { old = JSON.parse(readFileSync(join(DEST, 'steps.js'), 'utf8').replace(/^window\.TOUR = /, '')) } catch { /* first run */ }
const fresh = new Set(meta.chapters.map((c) => c.id))
const kept = old ? old.steps.filter((s) => !fresh.has(s.chapter)) : []
const keptImgs = new Set(kept.map((s) => s.img))
for (const f of readdirSync(DEST)) if (f.endsWith('.webp') && !keptImgs.has(f)) rmSync(join(DEST, f)) // pictures of the chapters being replaced
for (const s of meta.steps) if (keptImgs.has(s.img.replace(/\.png$/, '.webp'))) throw new Error(`picture ${s.img} of chapter ${s.chapter} has the name of a picture of another chapter: shoot the chapters together or give it a prefix`)
let webp = true
for (const s of meta.steps) {
  const from = join(OUT, 'img', s.img)
  const to = s.img.replace(/\.png$/, '.webp')
  if (webp) {
    const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', from, '-c:v', 'libwebp', '-quality', quality, '-compression_level', '6', join(DEST, to)], { stdio: 'inherit' })
    if (r.status === 0) { s.img = to; continue }
    webp = false
  }
  copyFileSync(from, join(DEST, s.img))
}
for (const c of meta.chapters) delete c.prefix
if (old) {
  meta.chapters = [...old.chapters.filter((c) => !fresh.has(c.id)), ...meta.chapters].sort((a, b) => a.id - b.id)
  meta.steps = [...kept, ...meta.steps].sort((a, b) => a.chapter - b.chapter) // stable: the order inside a chapter stays
}
writeFileSync(join(DEST, 'steps.js'), `window.TOUR = ${JSON.stringify(meta)}\n`)
let total = 0
for (const f of readdirSync(DEST)) total += statSync(join(DEST, f)).size
console.log(`${meta.steps.length} steps, ${webp ? 'WebP' : 'PNG'}, ${(total / 1e6).toFixed(1)} MB in public/tour/`)
