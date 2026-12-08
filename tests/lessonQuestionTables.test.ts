// Which tables stand under a question before Reveal (v0.103.0): from the query in its own text, so a question whose options are numbers
// or words has them too. Fixture: our own library questions, shaped like a class quiz (tests/fixtures/lesson-pack-stem.json).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readPack } from '../src/core/lessonPack'
import { packOwnTables, questionTables } from '../src/core/packSchema'
import { stemParts } from '../src/core/lesson'
import { stripTables } from '../src/ui/LessonPlanSlides'

const read = readPack(readFileSync('tests/fixtures/lesson-pack-stem.json', 'utf8'))
if (!read.ok) throw new Error(read.errors.join('; '))
const NAMES = ['AUTHORS', 'BOOKS', 'LOANS', 'SHELVES']
const of = (id: string) => {
  const q = read.pack.questions.find((x) => x.id === id)!
  return questionTables(q.question, q.options[q.right].sql, q.options.filter((_, i) => i !== q.right).map((o) => o.sql), NAMES)
}

describe('questionTables', () => {
  it('reads the query in the text when no option carries one', () => {
    expect(of('s1')).toEqual(['AUTHORS', 'BOOKS']) // NOT IN with a subquery
    expect(of('s2')).toEqual(['BOOKS']) // a self join names its table once
    expect(of('s3')).toEqual(['BOOKS']) // DELETE FROM
    expect(of('s4')).toEqual(['AUTHORS', 'BOOKS', 'LOANS']) // an apostrophe in the prose swallows nothing
    expect(of('s7')).toEqual(['AUTHORS'])
  })
  it('gives nothing when the question names no table', () => {
    expect(of('s6')).toEqual([])
  })
  it('keeps at most three, those of the text first', () => {
    expect(questionTables('SELECT * FROM SHELVES;', 'SELECT * FROM LOANS JOIN BOOKS ON 1 = 1;', ['SELECT * FROM AUTHORS'], NAMES)).toEqual(['SHELVES', 'LOANS', 'BOOKS'])
  })
  it('reads UPDATE and INSERT INTO', () => {
    expect(questionTables('UPDATE BOOKS ____ PAGES = 1', undefined, [], NAMES)).toEqual(['BOOKS'])
    expect(questionTables('INSERT INTO [dbo].[LOANS] VALUES (1, 1, ‘x’)', undefined, [], NAMES)).toEqual(['LOANS'])
  })
  it("a pack without a setup script still counts the tables its questions' own queries name as its own", () => {
    const sqls = read.pack.questions.flatMap((q) => stemParts(q.question).filter((p) => p.kind === 'code').map((p) => p.text))
    expect(packOwnTables(sqls, undefined, 'main').sort()).toEqual(['AUTHORS', 'BOOKS', 'LOANS'])
  })
})

describe('stripTables (built-in questions)', () => {
  it('never shows more than three tables', () => {
    for (let n = 1; n <= 40; n++) expect(stripTables({ kind: 'w', n }).tables.length).toBeLessThanOrEqual(3)
  })
})
