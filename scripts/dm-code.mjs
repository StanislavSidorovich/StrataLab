// Loads a batch of Code tab tasks (the AG-12 JSON shape) into the site:
//   npm run dm-code -- <batch.json>            checks it, then copies it to src/data/dmCode/ (and the table next to it)
//   npm run dm-code -- <batch.json> --check    checks only
// The check reads every file of the folder with the batch and runs every example, solution, starting code and
// option in Pyodide (tests/dmCode.test.ts). Needs public/pyodide (`npm run python-packages`).
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

const args = process.argv.slice(2)
const batch = args.find((a) => !a.startsWith('--'))
if (!batch || !existsSync(batch) || !batch.endsWith('.json')) {
  console.error('Usage: npm run dm-code -- <batch.json> [--check]')
  process.exit(2)
}
const file = resolve(batch)
const run = spawnSync(process.execPath, [join('node_modules', 'vitest', 'vitest.mjs'), 'run', 'tests/dmCode.test.ts', '--reporter=verbose'], {
  stdio: 'inherit',
  env: { ...process.env, DMCODE_FILE: file },
})
if (run.status !== 0) {
  console.error('\nThe batch did not pass: nothing was copied.')
  process.exit(1)
}
if (args.includes('--check')) process.exit(0)
mkdirSync(join('src', 'data', 'dmCode'), { recursive: true })
copyFileSync(file, join('src', 'data', 'dmCode', basename(file)))
const table = join(dirname(file), 'student_por_study.csv')
if (existsSync(table)) {
  mkdirSync(join('public', 'datasets', 'dm'), { recursive: true })
  copyFileSync(table, join('public', 'datasets', 'dm', 'student_por_study.csv'))
}
console.log(`\nLoaded: src/data/dmCode/${basename(file)}. Commit it; the Code tab shows its chapters.`)
