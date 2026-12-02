// The lecturer's page logic (src/core/homeStats.ts, homeTeacher.ts): views per question, order, average, topics to practise,
// anonymous labels, the CSV (commas, quotes, line breaks, accents, formulas), loading against the stand-in server, closing, scale.
import { describe, expect, it } from 'vitest'
import { FakeHomeServer, fetchFor } from './helpers/fakeHomeServer'
import { createTest, type HomeKey, type HomeStats } from '../src/core/homeApi'
import { ago, averageScore, csvField, questionViews, sameNames, sortQuestions, studentLabels, toCsv, topicsToPractise } from '../src/core/homeStats'
import { loadTeacher, setClosed } from '../src/core/homeTeacher'
import { submitAnswer, joinTest } from '../src/core/homeApi'
import { BASICS } from '../src/data/homework/basics'

const stats = (over: Partial<HomeStats> = {}): HomeStats => ({
  title: 'T', set: 'basics', closed: false, closes_at: '2030-01-01T00:00:00Z', students: 0, started: 0, finished: 0,
  scored: BASICS.questions.filter((q) => q.scored).map((q) => q.key),
  questions: BASICS.questions.map((q) => ({ q_key: q.key, n: 0, right: 0, share: null, top_wrong: [] })),
  distribution: Array.from({ length: 11 }, (_, score) => ({ score, students: 0 })), rows: [], ...over,
})

const tok = (n: number) => `${String(n).padStart(4, '0')}0000-0000-4000-8000-000000000000`

describe('questionViews', () => {
  it('a question nobody answered has a null share (a dash), not 0%', () => {
    const v = questionViews(stats(), BASICS)
    expect(v).toHaveLength(12)
    expect(v.every((x) => x.share === null && x.n === 0 && x.wrong.length === 0)).toBe(true)
    expect(v[10].scored).toBe(false) // q11 is a self-check
  })
  it('names the option of a wrong choice, the gaps of a gap question and the SQL of a write question', () => {
    const s = stats()
    s.questions[0] = { q_key: 'q1', n: 4, right: 1, share: 0.25, top_wrong: [{ answer: 'C', count: 3, example: 'C' }] }
    s.questions[2] = { q_key: 'q3', n: 2, right: 0, share: 0, top_wrong: [{ answer: 'where | having', count: 2, example: 'where | having' }] }
    s.questions[4] = { q_key: 'q5', n: 2, right: 0, share: 0, top_wrong: [{ answer: 'f'.repeat(64), count: 2, example: 'SELECT 1' }] }
    const v = questionViews(s, BASICS)
    expect(v[0].wrong[0].label.startsWith('C  ')).toBe(true)
    expect(v[0].wrong[0].label).toContain('SELECT')
    expect(v[0].share).toBe(0.25)
    expect(v[2].wrong[0]).toEqual({ label: 'where | having', sql: null, count: 2 })
    expect(v[4].wrong[0]).toEqual({ label: '', sql: 'SELECT 1', count: 2 })
  })
  it('works for a key the set does not know (a newer set): keeps the key as the topic', () => {
    const s = stats({ questions: [{ q_key: 'zz9', n: 1, right: 1, share: 1, top_wrong: [] }], scored: ['zz9'] })
    expect(questionViews(s, null)[0]).toMatchObject({ key: 'zz9', topic: 'zz9', scored: true })
  })
})

describe('sortQuestions', () => {
  const s = stats()
  s.questions[0] = { q_key: 'q1', n: 10, right: 9, share: 0.9, top_wrong: [] }
  s.questions[1] = { q_key: 'q2', n: 10, right: 2, share: 0.2, top_wrong: [] }
  s.questions[2] = { q_key: 'q3', n: 10, right: 2, share: 0.2, top_wrong: [] }
  const v = questionViews(s, BASICS)
  it('keeps the order of the test', () => expect(sortQuestions(v, 'order').map((x) => x.no)).toEqual(v.map((x) => x.no)))
  it('hardest first: lowest share first, ties by position, unanswered last', () => {
    const k = sortQuestions(v, 'hard').map((x) => x.key)
    expect(k.slice(0, 3)).toEqual(['q2', 'q3', 'q1'])
    expect(k.slice(3)).toEqual(['q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'q11', 'q12'])
  })
})

describe('average and topics', () => {
  it('no students: null (no division by zero)', () => expect(averageScore(stats())).toBeNull())
  it('one student with everything right, and one with everything wrong', () => {
    const d = stats().distribution.map((x) => ({ ...x }))
    d[10].students = 1
    expect(averageScore(stats({ distribution: d }))).toEqual({ students: 1, mean: 10 })
    d[10].students = 0
    d[0].students = 1
    expect(averageScore(stats({ distribution: d }))).toEqual({ students: 1, mean: 0 })
  })
  it('mean over several students', () => {
    const d = stats().distribution.map((x) => ({ ...x }))
    d[4].students = 2
    d[7].students = 1
    expect(averageScore(stats({ distribution: d }))?.mean).toBeCloseTo(5, 5)
  })
  it('three hardest topics, unanswered and self-check questions and 100% topics are left out', () => {
    const s = stats()
    const set = (i: number, n: number, right: number) => (s.questions[i] = { q_key: s.questions[i].q_key, n, right, share: n ? right / n : null, top_wrong: [] })
    set(0, 10, 9) // q1 SELECT, WHERE and ORDER BY 90%
    set(1, 10, 3) // q2 WHERE with NULL 30%
    set(2, 10, 5) // q3 GROUP BY 50%
    set(3, 10, 10) // q4 100%: not listed
    set(7, 10, 1) // q8 10%
    set(10, 10, 0) // q11 self-check: not listed
    set(5, 0, 0) // q6 nobody
    const t = topicsToPractise(questionViews(s, BASICS), BASICS)
    expect(t.map((x) => x.share)).toEqual([0.1, 0.3, 0.5])
    expect(t[0].practiceAt).toBe('null')
  })
  it('nothing to practise with no answers', () => expect(topicsToPractise(questionViews(stats(), BASICS), BASICS)).toEqual([]))
})

describe('anonymous labels', () => {
  const row = (student: string, name = '') => ({ name, student, q_key: 'q1', answer: 'A', correct: true, at: '2026-11-29T10:00:00Z', retries: 0 })
  it('numbers the unnamed in order of arrival and keeps the numbers when more rows come', () => {
    const rows = [row('aaaa'), row('aaaa'), row('bbbb', 'Rita'), row('cccc')]
    const l = studentLabels(rows)
    expect(l.get('aaaa|')).toBe('Anonymous 1')
    expect(l.get('bbbb|Rita')).toBe('Rita')
    expect(l.get('cccc|')).toBe('Anonymous 2')
    const l2 = studentLabels([...rows, row('dddd')])
    expect(l2.get('aaaa|')).toBe('Anonymous 1')
    expect(l2.get('cccc|')).toBe('Anonymous 2')
  })
  it('a name of only spaces counts as unnamed', () => expect(studentLabels([row('aaaa', '   ')]).get('aaaa|   ')).toBe('Anonymous 1'))
})

describe('sameNames', () => {
  const row = (student: string, name = '') => ({ name, student, q_key: 'q1', answer: 'A', correct: true, at: '2026-11-29T10:00:00Z', retries: 0 })
  const ros = (student: string, name = '') => ({ name, student, joined: '2026-11-29T10:00:00Z' })
  it('one name from two browsers (a private window): both ids, in order of arrival; spaces and letter case do not hide it', () => {
    expect(sameNames({ rows: [row('aaaa1111', 'Maria'), row('aaaa1111', 'Maria'), row('bbbb2222', ' maria '), row('cccc3333', 'Rui')] })).toEqual([{ name: 'Maria', students: ['aaaa1111', 'bbbb2222'] }])
  })
  it('the roster (0006) counts a browser that never answered; anonymous browsers are never the same name', () => {
    expect(sameNames({ rows: [row('aaaa1111', 'Inês')], roster: [ros('aaaa1111', 'Inês'), ros('bbbb2222', 'Inês'), ros('cccc3333'), ros('dddd4444')] })).toEqual([{ name: 'Inês', students: ['aaaa1111', 'bbbb2222'] }])
  })
  it('accents and Cyrillic: the same letters in two Unicode forms are one name, different letters are not', () => {
    expect(sameNames({ rows: [row('a1', 'José'), row('b2', 'José'), row('c3', 'Jose'), row('d4', 'Иван'), row('e5', 'иван')] }).map((g) => g.students)).toEqual([['a1', 'b2'], ['d4', 'e5']])
  })
  it('nothing for 0 students and for distinct names', () => {
    expect(sameNames({ rows: [] })).toEqual([])
    expect(sameNames({ rows: [], roster: [] })).toEqual([])
    expect(sameNames({ rows: [row('aaaa', 'A'), row('bbbb', 'B')] })).toEqual([])
  })
})

describe('CSV', () => {
  it('quotes, doubles quotes, protects formulas', () => {
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('=SUM(A1)')).toBe('"\'=SUM(A1)"')
    expect(csvField('-1')).toBe('"\'-1"')
    expect(csvField('Inês, João')).toBe('"Inês, João"')
  })
  it('starts with a BOM, has a header and keeps line breaks of SQL inside one quoted field', () => {
    const s = stats({
      rows: [
        { name: 'Smith, "Jo"', student: 'aaaa', q_key: 'q5', answer: 'SELECT a,\n  b\nFROM t', correct: false, at: '2026-11-29T10:00:00Z', retries: 2 },
        { name: 'Inês', student: 'bbbb', q_key: 'q1', answer: 'B', correct: true, at: '2026-11-29T10:01:00Z', retries: 0 },
        { name: '', student: 'cccc', q_key: 'q1', answer: 'A', correct: false, at: '2026-11-29T10:02:00Z', retries: 0 },
      ],
    })
    const csv = toCsv(s, BASICS)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe('"Student","Student id","Question","Topic","Answer","Correct","Answered at","Retries","Pasted"')
    expect(csv).toContain('"Smith, ""Jo""","aaaa","Q5","WHERE with AND / OR","SELECT a,\n  b\nFROM t","no","2026-11-29T10:00:00Z","2"')
    expect(csv).toContain('"Inês","bbbb","Q1"')
    expect(csv).toContain('"Anonymous 1","cccc","Q1"')
    expect(csv.endsWith('\r\n')).toBe(true)
  })
  it('only a header when there are no answers', () => expect(toCsv(stats(), BASICS).slice(1).trim().split('\r\n')).toHaveLength(1))
  it('200 students x 12 questions: 2400 data rows, fast', () => {
    const rows = []
    for (let i = 0; i < 200; i++) for (const q of BASICS.questions) rows.push({ name: i % 3 ? '' : `Name, ${i}`, student: tok(i).slice(0, 4), q_key: q.key, answer: 'x', correct: i % 2 === 0, at: '2026-11-29T10:00:00Z', retries: 0 })
    const t0 = performance.now()
    const csv = toCsv(stats({ rows }), BASICS)
    expect(performance.now() - t0).toBeLessThan(500)
    expect(csv.trim().split('\r\n')).toHaveLength(2401)
  })
})

describe('ago', () => {
  it('words', () => {
    expect(ago(0)).toBe('just now')
    expect(ago(12_000)).toBe('12 s ago')
    expect(ago(125_000)).toBe('2 min ago')
    expect(ago(-5000)).toBe('just now')
  })
})

describe('against the stand-in server', () => {
  const KEY: Record<string, HomeKey> = { q1: { kind: 'choice', right: 'B' }, q2: { kind: 'choice', right: 'A' } }
  const make = async (s: FakeHomeServer) => createTest({ set: 'basics', title: 'T', closesAt: null, key: KEY, scored: ['q1', 'q2'] }, fetchFor(s))

  it('loads a test with no answers: started 0, share null', async () => {
    const s = new FakeHomeServer()
    const t = await make(s)
    const r = await loadTeacher(t.code, t.secret, fetchFor(s))
    expect(r.kind).toBe('ok')
    if (r.kind === 'ok') {
      expect(r.stats.started).toBe(0)
      expect(r.stats.questions.every((q) => q.share === null)).toBe(true)
    }
  })
  it('wrong key and unknown code are told apart', async () => {
    const s = new FakeHomeServer()
    const t = await make(s)
    expect((await loadTeacher(t.code, '33333333-3333-4333-8333-333333333333', fetchFor(s))).kind).toBe('wrong-key')
    expect((await loadTeacher('ZZZZZ', t.secret, fetchFor(s))).kind).toBe('unknown')
  })
  it('offline and a missing migration', async () => {
    const s = new FakeHomeServer()
    const t = await make(s)
    s.offline = true
    expect((await loadTeacher(t.code, t.secret, fetchFor(s))).kind).toBe('offline')
    s.offline = false
    s.missing = true
    expect((await loadTeacher(t.code, t.secret, fetchFor(s))).kind).toBe('not-set-up')
  })
  it('counts first answers; a retry does not change the share', async () => {
    const s = new FakeHomeServer()
    const f = fetchFor(s)
    const t = await make(s)
    const A = '11111111-1111-4111-8111-111111111111'
    const B = '22222222-2222-4222-8222-222222222222'
    await joinTest(t.code, A, 'Inês, "Jo"', f)
    await submitAnswer(t.code, A, 'q1', 'C', f)
    await submitAnswer(t.code, A, 'q1', 'B', f) // retry: right now, but the first attempt counts
    await submitAnswer(t.code, B, 'q1', 'B', f)
    const r = await loadTeacher(t.code, t.secret, f)
    if (r.kind !== 'ok') throw new Error('not ok')
    const q1 = r.stats.questions[0]
    expect(q1).toMatchObject({ n: 2 })
    expect(r.stats.started).toBe(2)
    const csv = toCsv(r.stats, null)
    expect(csv).toContain('Inês, ""Jo""')
  })
  it('close and reopen; a student then sees closed; a double click is two identical calls', async () => {
    const s = new FakeHomeServer()
    const f = fetchFor(s)
    const t = await make(s)
    expect(await setClosed(t.code, t.secret, true, f)).toBe('ok')
    expect(await setClosed(t.code, t.secret, true, f)).toBe('ok') // harmless
    expect(await submitAnswer(t.code, '11111111-1111-4111-8111-111111111111', 'q1', 'A', f)).toEqual({ ok: false, error: 'closed' })
    const r = await loadTeacher(t.code, t.secret, f)
    expect(r.kind === 'ok' && r.stats.closed).toBe(true)
    expect(await setClosed(t.code, t.secret, false, f)).toBe('ok')
    expect((await submitAnswer(t.code, '11111111-1111-4111-8111-111111111111', 'q1', 'A', f)).ok).toBe(true)
    expect(await setClosed(t.code, '33333333-3333-4333-8333-333333333333', true, f)).toBe('unknown')
    s.offline = true
    expect(await setClosed(t.code, t.secret, true, f)).toBe('offline')
  })
  it('200 students, 12 questions: the numbers add up', async () => {
    const s = new FakeHomeServer()
    s.browserCap = 500
    const f = fetchFor(s)
    const key: Record<string, HomeKey> = {}
    for (let i = 1; i <= 12; i++) key['q' + i] = { kind: 'choice', right: 'A' }
    const t = await createTest({ set: 'basics', title: 'Big', closesAt: null, key, scored: Object.keys(key).slice(0, 10) }, f)
    for (let i = 0; i < 200; i++) for (let q = 1; q <= 12; q++) await submitAnswer(t.code, tok(i + 1).replace(/^0*/, '') ? `${String(i + 1).padStart(8, '0')}-1111-4111-8111-111111111111` : '', 'q' + q, i % 4 === 0 ? 'B' : 'A', f)
    const r = await loadTeacher(t.code, t.secret, f)
    if (r.kind !== 'ok') throw new Error('not ok')
    expect(r.stats.started).toBe(200)
    expect(r.stats.rows).toHaveLength(2400)
    expect(r.stats.distribution.reduce((a, d) => a + d.students, 0)).toBe(200)
    expect(averageScore(r.stats)?.mean).toBeCloseTo(7.5, 5)
    expect(toCsv(r.stats, BASICS).trim().split('\r\n')).toHaveLength(2401)
  })
})
