// The query behind a number or word answer (v0.103.0): the pack's answerSql, else the question's own query.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { answerQuery } from '../src/core/lessonAnswer'
import { packLinkText, readPack } from '../src/core/lessonPack'

const read = readPack(readFileSync('tests/fixtures/lesson-pack-stem.json', 'utf8'))
if (!read.ok) throw new Error(read.errors.join('; '))
const q = (id: string) => read.pack.questions.find((x) => x.id === id)!
const opts = [{ text: '1', why: '' }]
const of = (question: string, extra: Partial<Parameters<typeof answerQuery>[0]> = {}) => answerQuery({ question, options: opts, right: 0, ...extra })

describe('answerQuery', () => {
  it("takes the query from the question's text", () => {
    expect(answerQuery(q('s1'))).toEqual({ sql: 'SELECT NAME\nFROM AUTHORS\nWHERE IDAUTHOR NOT IN (SELECT IDEDITOR FROM BOOKS);', from: 'stem', write: false })
    expect(answerQuery(q('s3'))).toMatchObject({ write: true, from: 'stem' })
  })
  it('fills a blank with the right words', () => {
    expect(answerQuery(q('s5'))?.sql).toBe('DELETE FROM LOANS\nWHERE IDBOOK = 1;')
  })
  it("prefers the pack's answerSql, which survives a pack link", () => {
    expect(answerQuery(q('s8'))).toMatchObject({ from: 'pack', sql: 'SELECT COUNT(*) AS ada_books FROM BOOKS WHERE IDAUTHOR = 1;' })
    const again = readPack(packLinkText(read.pack))
    expect(again.ok && again.pack.questions.find((x) => x.id === 's8')!.answerSql).toBe(q('s8').answerSql)
  })
  it('derives nothing where it cannot be sure or safe', () => {
    expect(answerQuery(q('s6'))).toBeNull() // no query in the text
    expect(answerQuery(q('s7'))).toBeNull() // the answer is an error
    expect(of('Q\nSELECT 1;', { options: [{ text: '1', sql: 'SELECT 1', why: '' }] })).toBeNull() // the option runs itself
    expect(of('Q\nDELETE FROM a;\nDELETE FROM b;')).toBeNull() // two statements
    expect(of('Q\nDROP TABLE a;')).toBeNull()
    expect(of('SELECT 1 in one line of prose')).toBeNull()
  })
  it('an answer that is an error never runs a change, even from answerSql; a SELECT the author wrote does', () => {
    const options = [{ text: 'None: error', why: '' }]
    expect(of('Q', { options, answerSql: 'DELETE FROM a;' })).toBeNull()
    expect(of('Q', { options, answerSql: 'SELECT * FROM a;' })).toMatchObject({ from: 'pack', write: false })
  })
  it('a semicolon inside a string is not a second statement; WITH ... DELETE counts as a change', () => {
    expect(of("Q\nSELECT 'a;b';")).not.toBeNull()
    expect(of('Q\nWITH x AS (SELECT 1)\nDELETE FROM a;')).toMatchObject({ write: true })
  })
  it('a wrong type is refused when the pack opens', () => {
    const r = readPack(JSON.stringify({ format: 'quaera-lesson-pack', version: 1, id: 'x', title: 't', questions: [{ id: 'a', question: 'q', right: 0, answerSql: 5, options: [{ text: 'A' }, { text: 'B' }] }] }))
    expect(r).toMatchObject({ ok: false, errors: ['Question 1 (a): "answerSql" should be text.'] })
  })
})
