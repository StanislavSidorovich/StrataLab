// The checker behind `npm run bank:check` (scripts/bank-check.mjs): every rule of spec section 6. The file rules are
// src/core/examBank.ts; this adds the file reading, the report, and running the `sql.options` questions on a fresh exam
// library through the practice page's own T-SQL path (tests/helpers/examDb.ts uses src/core/examPrep.ts and the translator).
import { readFileSync } from 'node:fs'
import { checkBank, rightPositions, type BankQuestion, type ExamBank } from '../src/core/examBank'
import { EXAM_TABLES } from '../src/data/examPrep/schema'
import { openExamDb, type ExamDb } from '../tests/helpers/examDb'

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
  const { errors, warnings } = checkBank(raw, opts.isPublic)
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
