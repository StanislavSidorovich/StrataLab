// The lecturer's gradebook (src/core/homeStats.ts gradebook / gradebookCsv): one line per student, a column per question, the roster of
// 0006 (a browser that opened and sent nothing) or, before it, the students who answered; names typed twice flagged; semicolons, a BOM
// and quotes for Excel in Portugal; 0 students gives a header only.
import { describe, expect, it } from 'vitest'
import type { HomeStats } from '../src/core/homeApi'
import { CSV_SEP, gradebook, gradebookCsv, sheetTime, toCsv } from '../src/core/homeStats'
import { BASICS } from '../src/data/homework/basics'

const SCORED = BASICS.questions.filter((q) => q.scored).map((q) => q.key)
const stats = (over: Partial<HomeStats> = {}): HomeStats => ({
  title: 'T', set: 'basics', closed: false, closes_at: '2030-01-01T00:00:00Z', students: 0, started: 0, finished: 0, scored: SCORED,
  questions: BASICS.questions.map((q) => ({ q_key: q.key, n: 0, right: 0, share: null, top_wrong: [] })),
  distribution: [], rows: [], ...over,
})
const row = (student: string, name: string, q_key: string, correct: boolean, at = '2026-12-09T13:40:00Z', extra: Partial<HomeStats['rows'][number]> = {}) => ({ name, student, q_key, answer: 'x', correct, at, retries: 0, ...extra })

/** The cells of a CSV made by csvField (every field quoted, `;` between them, no line breaks inside). */
const cells = (line: string) => [...line.matchAll(/"((?:[^"]|"")*)"(?:;|$)/g)].map((m) => m[1].replace(/""/g, '"'))
const parse = (csv: string) => csv.replace(/^﻿/, '').trimEnd().split('\r\n').map(cells)

describe('gradebook', () => {
  it('0 students: the CSV is only the header, with a column per question', () => {
    const csv = gradebookCsv(stats(), BASICS)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    const t = parse(csv)
    expect(t).toHaveLength(1)
    expect(t[0].slice(0, 8)).toEqual(['Student', 'Student id', 'Same name in another browser', 'Opened', 'Status', 'Answered', `Score (of ${SCORED.length})`, 'Score %'])
    expect(t[0]).toHaveLength(12 + BASICS.questions.length)
    expect(t[0][12]).toMatch(/^Q1 /)
    expect(t[0].some((h) => h.endsWith('(self-check)'))).toBe(true)
    expect(gradebookCsv(stats({ roster: [] }), BASICS)).toBe(csv)
  })

  it('with the roster: a browser that opened and sent nothing is a line of its own; the first answer counts, retries and pastes are summed', () => {
    const s = stats({
      roster: [
        { name: 'Ana', student: 'aaaa1111', joined: '2026-12-09T13:30:00Z' },
        { name: '', student: 'bbbb2222', joined: '2026-12-09T13:31:00Z' },
        { name: '', student: 'cccc3333', joined: '2026-12-09T13:32:00Z' },
      ],
      rows: [
        row('aaaa1111', 'Ana', 'q1', true, '2026-12-09T13:41:00Z', { retries: 2 }),
        row('aaaa1111', 'Ana', 'q2', false, '2026-12-09T13:45:00Z', { pasted: true }),
        row('cccc3333', '', 'q1', false, '2026-12-09T13:50:00Z'),
      ],
    })
    const g = gradebook(s, BASICS)
    expect(g.map((x) => [x.label, x.student, x.status])).toEqual([['Ana', 'aaaa1111', 'started'], ['Anonymous 1', 'bbbb2222', 'opened, nothing sent'], ['Anonymous 2', 'cccc3333', 'started']])
    expect(g[0]).toMatchObject({ answered: 2, score: 1, pct: Math.round(100 / SCORED.length), pasted: 1, retries: 2, first: '2026-12-09T13:41:00Z', last: '2026-12-09T13:45:00Z' })
    expect(g[0].byQuestion.slice(0, 3)).toEqual([true, false, undefined])
    expect(g[1]).toMatchObject({ answered: 0, score: 0, pct: 0, first: '', last: '' })
    // the long CSV numbers the anonymous the same way (the roster first), so the two files agree
    expect(toCsv(s, BASICS)).toContain('"Anonymous 2";"cccc3333"')
    const t = parse(gradebookCsv(s, BASICS, 'Europe/Lisbon'))
    expect(t[1].slice(0, 12)).toEqual(['Ana', 'aaaa1111', '', '2026-12-09 13:30', 'started', '2', '1', String(Math.round(100 / SCORED.length)), '1', '2', '2026-12-09 13:41', '2026-12-09 13:45'])
    expect(t[1].slice(12, 15)).toEqual(['1', '0', ''])
    expect(t[2][4]).toBe('opened, nothing sent')
  })

  it('finished: every scored question answered (a self-check left open does not matter)', () => {
    const rows = SCORED.map((k, i) => row('dddd4444', 'Rui', k, i % 2 === 0))
    const g = gradebook(stats({ rows }), BASICS)[0]
    expect(g.status).toBe('finished')
    expect(g.score).toBe(Math.ceil(SCORED.length / 2))
    expect(g.pct).toBe(Math.round((Math.ceil(SCORED.length / 2) / SCORED.length) * 100))
  })

  it('before 0006 (no roster): the students who answered, in order; no Opened time', () => {
    const g = gradebook(stats({ rows: [row('aaaa', 'Ana', 'q1', true), row('bbbb', '', 'q1', false), row('aaaa', 'Ana', 'q2', true)] }), BASICS)
    expect(g.map((x) => [x.label, x.student, x.joined])).toEqual([['Ana', 'aaaa', ''], ['Anonymous 1', 'bbbb', '']])
  })

  it('one name in two browsers (a private window): two lines, both flagged', () => {
    const s = stats({ roster: [{ name: 'Maria', student: 'aaaa1111', joined: '2026-12-09T13:30:00Z' }, { name: 'maria ', student: 'bbbb2222', joined: '2026-12-09T13:35:00Z' }, { name: 'Rui', student: 'cccc3333', joined: '2026-12-09T13:36:00Z' }] })
    const t = parse(gradebookCsv(s, BASICS))
    expect(t.slice(1).map((r) => [r[0], r[1], r[2]])).toEqual([['Maria', 'aaaa1111', 'yes'], ['maria', 'bbbb2222', 'yes'], ['Rui', 'cccc3333', '']])
  })

  it('names with ; " , accents, Cyrillic and a leading = stay in one cell, as typed', () => {
    const names = ['Silva; Ana', 'Jo "JJ" Lee', 'Inês, João', 'Иван Петров', '=HYPERLINK("x")']
    const s = stats({ roster: names.map((name, i) => ({ name, student: `${i}aaa0000`, joined: '2026-12-09T13:30:00Z' })) })
    const t = parse(gradebookCsv(s, BASICS))
    expect(t.slice(1).map((r) => r[0])).toEqual(['Silva; Ana', 'Jo "JJ" Lee', 'Inês, João', 'Иван Петров', `'=HYPERLINK("x")`])
    expect(t.every((r) => r.length === t[0].length)).toBe(true)
    expect(CSV_SEP).toBe(';')
  })

  it('500 students x 12 questions: fast', () => {
    const roster = Array.from({ length: 500 }, (_, i) => ({ name: i % 3 ? '' : `N ${i}`, student: String(i).padStart(8, '0'), joined: '2026-12-09T13:30:00Z' }))
    const rows = roster.flatMap((r, i) => BASICS.questions.map((q) => row(r.student, r.name, q.key, i % 2 === 0)))
    const t0 = performance.now()
    const csv = gradebookCsv(stats({ roster, rows }), BASICS)
    expect(performance.now() - t0).toBeLessThan(1000)
    expect(parse(csv)).toHaveLength(501)
  })
})

describe('sheetTime', () => {
  it('Lisbon in winter and summer; nothing for nothing', () => {
    expect(sheetTime('2026-12-09T13:42:10Z', 'Europe/Lisbon')).toBe('2026-12-09 13:42')
    expect(sheetTime('2026-07-01T13:42:00Z', 'Europe/Lisbon')).toBe('2026-07-01 14:42')
    expect(sheetTime('', 'Europe/Lisbon')).toBe('')
    expect(sheetTime('not a time', 'Europe/Lisbon')).toBe('')
  })
})
