// The free-practice starter sheets: every answer is run in Lab's engine (the library as the exam prep page runs it, the demo
// shop through the T-SQL translator) and must give the row count the sheet states, so a sheet cannot drift from its data.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openExamDb, type ExamDb } from './helpers/examDb'
import { DEMO_SQL, EXAM_SCHEMA_SQL, SEARCH_PATH_SQL } from '../src/data/demo'
import { SHEETS, SHEET_IDS, type SheetTask } from '../src/data/starterSheets'
import { sheetText, answerBlock, SHEET_HEADER_LINES } from '../src/core/starterSheets'
import { statementRanges } from '../src/core/statementAt'

let db: ExamDb
beforeAll(async () => {
  db = await openExamDb()
  db.rows(DEMO_SQL)
  db.rows(EXAM_SCHEMA_SQL)
  db.rows(SEARCH_PATH_SQL)
}, 120_000)
beforeEach(() => db.restore())

/** The demo shop's tasks: T-SQL translated, run statement by statement; the last result's row count. */
function demoRows(sql: string): number {
  let last = -1
  for (const st of db.translate(sql)) {
    if (st.error || !st.target) throw new Error(`${st.error ?? 'not translated'}: ${st.source}`)
    last = db.rows(st.target).length
  }
  return last
}

describe('the sheets: what they promise', () => {
  it('library has about 15 tasks and demo 10 to 12, each with a level', () => {
    expect(SHEETS.library.tasks.length).toBeGreaterThanOrEqual(14)
    expect(SHEETS.library.tasks.length).toBeLessThanOrEqual(17)
    expect(SHEETS.demo.tasks.length).toBeGreaterThanOrEqual(10)
    expect(SHEETS.demo.tasks.length).toBeLessThanOrEqual(12)
    for (const id of SHEET_IDS) for (const t of SHEETS[id].tasks) expect(['Basic', 'Core', 'Exam+']).toContain(t.level)
  })
  it('a task states rows for a SELECT and a check for a change, never both', () => {
    for (const id of SHEET_IDS) for (const t of SHEETS[id].tasks) expect(t.check ? t.checkRows !== undefined && t.rows === undefined : t.rows !== undefined).toBe(true)
  })
})

describe('library sheet: every answer gives the rows it says', () => {
  for (const [i, t] of SHEETS.library.tasks.entries()) {
    it(`${i + 1}. ${t.text.slice(0, 50)}`, async () => {
      const r = await db.run(t.answer)
      expect(r.messages.filter((m) => /Msg \d+/.test(m)), r.messages.join('\n')).toEqual([])
      if (t.check) {
        const c = await db.run(t.check)
        expect(c.data?.rows.length, 'rows of the check').toBe(t.checkRows)
      } else expect(r.data?.rows.length, 'rows of the answer').toBe(t.rows)
    })
  }
  it('a wrong first answer to the trap tasks is really wrong (the Exam+ level is honest)', async () => {
    // 2: <> alone loses the book with no genre; 11: AVG(fine) skips NULL; 14: no IS NULL overwrites the old returns
    expect((await db.run("SELECT title FROM exam.books WHERE genre <> 'Crime'")).data?.rows.length).toBe(12)
    expect((await db.run('SELECT AVG(fine) FROM exam.loans')).data?.rows[0][0]).not.toEqual((await db.run('SELECT AVG(ISNULL(fine, 0)) FROM exam.loans')).data?.rows[0][0])
    await db.run('UPDATE exam.loans SET returned_at = GETDATE() WHERE member_id = 2')
    expect((await db.run("SELECT loan_id FROM exam.loans WHERE member_id = 2 AND returned_at < '2026-02-01'")).data?.rows.length).toBe(0)
  })
})

describe('demo sheet: every answer gives the rows it says', () => {
  for (const [i, t] of SHEETS.demo.tasks.entries()) {
    it(`${i + 1}. ${t.text.slice(0, 50)}`, () => {
      expect(demoRows(t.answer)).toBe(t.rows)
    })
  }
})

describe('the sheet text', () => {
  const all = SHEET_IDS.flatMap((id) => SHEETS[id].tasks.map((t) => [id, t] as [string, SheetTask]))
  it('has no blank line inside an answer, so a pasted answer is one statement per ; or GO', () => {
    for (const [, t] of all) expect(/\n[ \t]*\n/.test(t.answer + (t.check ?? ''))).toBe(false)
  })
  it('numbers tasks, tags levels, states the rows, and keeps the answers in a block comment', () => {
    for (const id of SHEET_IDS) {
      const text = sheetText(id)
      SHEETS[id].tasks.forEach((t, i) => {
        expect(text).toContain(`-- ${i + 1}. [${t.level}]`)
        expect(text).toContain(`${t.rows ?? t.checkRows} row`)
      })
      expect(text).toContain('ANSWERS')
      expect(text).toContain('More task sets coming soon')
      // F5 or "run all" must not run the answers: they are inside /* … */
      const block = answerBlock(SHEETS[id])
      expect(block.startsWith('/*') && block.trimEnd().endsWith('*/')).toBe(true)
      expect(block.slice(2, -2)).not.toContain('*/')
    }
  })
  it('has room under each task: Ctrl+Enter on the empty space finds no statement of the sheet’s own tasks to run', () => {
    for (const id of SHEET_IDS) {
      // no statement at all outside the answers: every line before the block is a comment
      const text = sheetText(id)
      expect(statementRanges(text)).toEqual([])
      expect(text.split('\n').length).toBeGreaterThan(SHEET_HEADER_LINES)
    }
  })
})
