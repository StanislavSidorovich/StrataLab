// The checker behind `npm run bank:check` (scripts/bank-check.mjs): every rule of spec section 6. The file rules are
// src/core/examBank.ts; this adds the file reading, the report, and running the `sql.options` questions on a fresh exam
// library through the practice page's own T-SQL path (tests/helpers/examDb.ts uses src/core/examPrep.ts and the translator).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { FIGURE_MAX_BYTES, checkBank, mergeBanks, rightPositions, type BankQuestion, type ExamBank } from '../src/core/examBank'
import { EXAM_TABLES } from '../src/data/examPrep/schema'
import { openExamDb, type ExamDb } from '../tests/helpers/examDb'
import { courseOfFile } from '../src/data/examBanks'
import { checkFigureColours, type ColourDeclaration } from '../src/core/figureColours'

export const BANK_DIR = 'src/data/examBanks'

interface Outcome {
  error: string | null
  /** what the option leaves behind: the rows of the last result, or the state of every table when it wrote */
  rows: string
}

async function outcome(db: ExamDb, sql: string): Promise<Outcome> {
  db.restore()
  try {
    const r = await db.run(sql)
    const bad = r.messages.find((m) => /^Statement \d+:/.test(m))
    if (bad) return { error: bad, rows: '' }
    if (r.data) return { error: null, rows: JSON.stringify([...r.data.rows.map((x) => JSON.stringify(x))].sort()) }
    const states = db.states([...EXAM_TABLES])
    return { error: null, rows: JSON.stringify([r.output?.map((o) => o.text) ?? [], states]) }
  } catch (e) {
    return { error: String(e instanceof Error ? e.message : e).split('\n')[0], rows: '' }
  }
}

export async function checkSqlOptions(bank: ExamBank, errors: string[], log: (s: string) => void): Promise<number> {
  const list = bank.questions.filter((q): q is BankQuestion => q.kind === 'mcq' && !!q.sql?.options && Array.isArray(q.options) && q.options.length === 4)
  if (!list.length) return 0
  log(`Running the options of ${list.length} sql question${list.length === 1 ? '' : 's'} on a fresh exam library…`)
  const db = await openExamDb()
  for (const q of list) {
    if (q.sql!.dataset !== 'library') {
      errors.push(`${q.id}: sql.dataset "${q.sql!.dataset}" is not known (only "library").`)
      continue
    }
    const out = await Promise.all([]).then(async () => {
      const o: Outcome[] = []
      for (const opt of q.options!) o.push(await outcome(db, opt.text))
      return o
    })
    const right = q.options!.findIndex((o) => o.right)
    const L = (i: number) => 'ABCD'[i]
    if (out[right].error) errors.push(`${q.id}: the right option ${L(right)} fails: ${out[right].error}`)
    else
      out.forEach((o, i) => {
        if (i !== right && !o.error && o.rows === out[right].rows) errors.push(`${q.id}: wrong option ${L(i)} gives the same result as the right one ${L(right)}.`)
      })
  }
  db.restore()
  return list.length
}

/** Every `figure.src` must be a real file under public/ and small enough (the rule on its shape is checkBank's). */
export function checkFigureFiles(raw: unknown, errors: string[], dir = 'public') {
  const qs = (raw as { questions?: unknown })?.questions
  if (!Array.isArray(qs)) return
  for (const q of qs as { id?: string; figure?: { src?: unknown } }[]) {
    const src = q?.figure?.src
    if (typeof src !== 'string' || !/^figures\/[a-z0-9][a-z0-9/_-]*\.(svg|png)$/.test(src)) continue
    const path = join(dir, src)
    if (!existsSync(path)) errors.push(`${q.id}: figure file ${path} does not exist.`)
    else if (statSync(path).size > FIGURE_MAX_BYTES) errors.push(`${q.id}: figure file ${path} is ${Math.round(statSync(path).size / 1024)} KB (limit ${FIGURE_MAX_BYTES / 1024} KB).`)
    else if (statSync(path).size === 0) errors.push(`${q.id}: figure file ${path} is empty.`)
  }
}

/** What the colours of the DM figures mean (written with scripts/dm-figures.py, which asserts its colormaps match). */
export function figureColourDeclaration(file = 'scripts/dm-figures-colours.json'): ColourDeclaration {
  return (JSON.parse(readFileSync(file, 'utf8')) as { figures: ColourDeclaration }).figures
}

export async function runCheck(file: string, opts: { isPublic: boolean; sql: boolean }): Promise<number> {
  let text: string
  try {
    text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  } catch (e) {
    console.error(`Cannot read ${file}: ${e instanceof Error ? e.message : e}`)
    return 1
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (e) {
    console.error(`ERROR  ${file} is not valid JSON: ${e instanceof Error ? e.message : e}`)
    return 1
  }
  // the other public files of the same course: its exams may draw from them, and ids and topics must not clash
  const course = (raw as { course?: unknown })?.course
  const siblings: ExamBank[] = []
  if (opts.isPublic && typeof course === 'string') {
    for (const f of readdirSync(BANK_DIR).filter((f) => f.endsWith('.bank.json') && courseOfFile(f) === course && f !== basename(file))) {
      try {
        siblings.push(JSON.parse(readFileSync(join(BANK_DIR, f), 'utf8').replace(/^\uFEFF/, '')) as ExamBank)
      } catch {
        /* a broken sibling is reported by its own check */
      }
    }
  }
  const { errors, warnings } = checkBank(raw, opts.isPublic, siblings)
  if (siblings.length && errors.length === 0) {
    const m = mergeBanks([raw as ExamBank, ...siblings])
    errors.push(...m.errors.map((e) => `together with the other ${course} files: ${e}`))
  }
  checkFigureFiles(raw, errors)
  errors.push(...checkFigureColours(raw, figureColourDeclaration()))
  const log = (s: string) => console.log(s)
  log(`${file}: ${opts.isPublic ? 'public' : 'private'} bank`)
  let sqlRan = 0
  if (!errors.length && opts.sql) sqlRan = await checkSqlOptions(raw as ExamBank, errors, log)
  const bank = raw as ExamBank
  if (Array.isArray(bank.questions)) {
    const kinds = bank.questions.reduce<Record<string, number>>((n, q) => ((n[q.kind] = (n[q.kind] ?? 0) + 1), n), {})
    const pos = rightPositions(bank.questions)
    log(`${bank.questions.length} questions (${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(', ')}), ${bank.topics?.length ?? 0} topics, ${bank.exams?.length ?? 0} exams`)
    log(`Right answer in position A ${pos[0]}, B ${pos[1]}, C ${pos[2]}, D ${pos[3]}`)
    if (sqlRan) log(`${sqlRan} question${sqlRan === 1 ? '' : 's'} with runnable options checked`)
  }
  for (const w of warnings) log(`WARN   ${w}`)
  for (const e of errors) log(`ERROR  ${e}`)
  log(errors.length ? `FAILED: ${errors.length} error${errors.length === 1 ? '' : 's'}, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}` : `OK: no errors, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}`)
  return errors.length ? 1 : 0
}

/** `npm run bank:check` with no file: every public bank of src/data/examBanks, each on its own and with its siblings. */
export async function runAll(opts: { sql: boolean }): Promise<number> {
  const files = readdirSync(BANK_DIR).filter((f) => f.endsWith('.bank.json')).sort()
  let code = 0
  for (const f of files) {
    console.log('')
    code = Math.max(code, await runCheck(resolve(BANK_DIR, f).replace(/\\/g, '/'), { isPublic: true, sql: opts.sql }))
  }
  return code
}
