// Turns scripts/tour/out/img/*.png + steps.json into public/tour/: images (WebP when ffmpeg can, else PNG), steps.js and the quiz stills.
// Usage: node scripts/tour/encode.mjs [--quality=92]. Removes the old video files from public/tour/.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
const OUT = join(here, 'out')
const DEST = join(here, '..', '..', 'public', 'tour')
const quality = (process.argv.find((a) => a.startsWith('--quality=')) ?? '--quality=92').split('=')[1]
mkdirSync(DEST, { recursive: true })
for (const f of readdirSync(DEST)) if (/\.(mp4|webm|jpg|png|webp|json)$/.test(f)) rmSync(join(DEST, f))

const meta = JSON.parse(readFileSync(join(OUT, 'steps.json'), 'utf8'))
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
writeFileSync(join(DEST, 'steps.js'), `window.TOUR = ${JSON.stringify(meta)}\n`)
let total = 0
for (const f of readdirSync(DEST)) total += statSync(join(DEST, f)).size
console.log(`${meta.steps.length} steps, ${webp ? 'WebP' : 'PNG'}, ${(total / 1e6).toFixed(1)} MB in public/tour/`)
