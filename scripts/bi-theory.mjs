// npm run bi:theory -- <file.md> [--out <folder>] [--partial] [--forbidden <file> | --no-forbidden]
// Writes src/data/biShort/{theory,titles,sprint}.json from the Markdown of "Theory in short" (the form is at the top of
// src/core/biTheoryImport.ts). Nothing is written when it does not pass. `--partial`: a text of another size is written too.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'vite'
import { readForbidden } from './bi-forbidden.mjs'

const args = process.argv.slice(2)
const outAt = args.indexOf('--out')
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : 'src/data/biShort'
const partialAt = args.indexOf('--partial')
const partial = partialAt >= 0 && args.splice(partialAt, 1).length > 0

const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
let code = 1
try {
  const imp = await server.ssrLoadModule('/src/core/biTheoryImport.ts')
  const shared = await server.ssrLoadModule('/src/core/biImportShared.ts')
  const forbidden = readForbidden(args, shared.parseForbidden)
  if (!forbidden) throw new Error('No list of forbidden names found: give --forbidden <file> (or --no-forbidden).')
  const file = args.find((a) => !a.startsWith('--'))
  if (!file) throw new Error('Usage: npm run bi:theory -- <file.md>')
  const { chapters, sprint, errors, counts, warnings } = imp.parseBiTheory(readFileSync(file, 'utf8'), forbidden)
  if (partial) warnings.push(...counts)
  else errors.push(...counts)
  console.log(`${chapters.length} chapters, ${sprint.facts.length} sprint cards, ${sprint.signals.length} "If the question says" rows`)
  for (const c of chapters) console.log(`  ch${c.n} "${c.title}": ${c.minutes} min, ${c.ideas.length} ideas, ${c.tabs.length} tabs, ${c.mix.length} mix-ups, ${c.tasks.length} tasks, ${c.reminder.length} concepts`)
  const figures = chapters.flatMap((c) => c.ideas.map((_, i) => `ch${c.n}-idea${i + 1}`))
  const missing = figures.filter((f) => !existsSync(join(out, 'figures', `${f}.svg`)))
  console.log(`Idea pictures not drawn yet: ${missing.length} of ${figures.length}`)
  for (const w of warnings) console.log(`WARN   ${w}`)
  for (const e of errors) console.log(`ERROR  ${e}`)
  if (errors.length) console.log('Nothing written.')
  else {
    const write = (name, value) => writeFileSync(join(out, name), `${JSON.stringify(value, null, 1)}\n`)
    mkdirSync(out, { recursive: true })
    write('theory.json', chapters)
    write('titles.json', chapters.map((c) => c.title))
    write('sprint.json', sprint)
    console.log(`Written: ${out}/theory.json, titles.json, sprint.json`)
    code = 0
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  console.log('Nothing written.')
} finally {
  await server.close()
}
process.exit(code)
