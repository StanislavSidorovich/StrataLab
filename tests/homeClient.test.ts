// The homework test's client against a stand-in for the RPC functions (tests/helpers/fakeHomeServer.ts, the rules of 0004_homework.sql):
// the calls, the sending with its queue, the edge cases (double send, offline, closed, unknown, full, retry limit, blocked storage).
import { describe, expect, it, vi } from 'vitest'
import { FakeHomeServer, fetchFor } from './helpers/fakeHomeServer'
import { closeTest, createTest, fetchStats, joinTest, submitAnswer, testStatus, HOME_LIMITS, type HomeKey } from '../src/core/homeApi'
import { buildAnswerKey } from '../src/core/homeKey'
import { flushQueue, freshLocal, HOME_KEY_PREFIX, HOME_TESTS_KEY, loadLocal, loadMyTests, parseLocal, rememberTest, saveLocal, sendAnswer } from '../src/core/homeLocal'
import { labQueriesHash, practiceHash, scoreOf, topicsToPractise } from '../src/core/homeResult'
import { safeStore } from '../src/core/voteStorage'
import { BASICS } from '../src/data/homework/basics'
import { decodeShare } from '../src/core/shareLink'

const HASH = 'a'.repeat(64)
const KEY: Record<string, HomeKey> = {
  q1: { kind: 'choice', right: 'B' },
  q2: { kind: 'tap', accept: [['WHERE'], ['HAVING']] },
  q3: { kind: 'type', accept: [['INNER', 'LEFT'], ['ON']] },
  q4: { kind: 'write', hash: HASH },
}
const make = async (s: FakeHomeServer, over: Partial<Parameters<typeof createTest>[0]> = {}) => createTest({ set: 'basics', title: 'T', closesAt: null, key: KEY, scored: ['q1', 'q2', 'q3'], ...over }, fetchFor(s))
const TOKEN = '11111111-1111-4111-8111-111111111111'
const memStore = () => {
  const m = new Map<string, string>()
  return safeStore(() => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }))
}

describe('create / status', () => {
  it('makes a test and tells its status without the key', async () => {
    const s = new FakeHomeServer()
    const t = await make(s)
    expect(t.code).toMatch(/^[A-HJKMNP-Z2-9]{5}$/)
    expect(t.secret).toMatch(/^[0-9a-f-]{36}$/)
    const st = await testStatus(t.code, fetchFor(s))
    expect(st).toMatchObject({ title: 'T', set: 'basics', closed: false })
    expect(JSON.stringify(st)).not.toContain('answer_key')
    expect(await testStatus('ZZZZZ', fetchFor(s))).toBeNull()
  })
  it('refuses a bad title, a date in the past or beyond 90 days, a damaged key', async () => {
    const s = new FakeHomeServer()
    await expect(make(s, { title: '  ' })).rejects.toMatchObject({ kind: 'server' })
    await expect(make(s, { title: 'x'.repeat(81) })).rejects.toBeTruthy()
    await expect(make(s, { closesAt: new Date(Date.now() - 1000) })).rejects.toBeTruthy()
    await expect(make(s, { closesAt: new Date(Date.now() + 91 * 86400_000) })).rejects.toBeTruthy()
    await expect(make(s, { key: { q1: { kind: 'choice', right: 'E' } } as never, scored: [] })).rejects.toBeTruthy()
    await expect(make(s, { scored: ['nope'] })).rejects.toBeTruthy()
    await expect(make(s, { closesAt: new Date(Date.now() + 89 * 86400_000) })).resolves.toBeTruthy()
  })
  it('says busy after 30 tests in an hour', async () => {
    const s = new FakeHomeServer()
    for (let i = 0; i < HOME_LIMITS.perHour; i++) await make(s)
    await expect(make(s)).rejects.toMatchObject({ kind: 'busy' })
  })
  it('deletes tests that closed more than 30 days ago when a new one is made', async () => {
    const s = new FakeHomeServer()
    const old = await make(s)
    s.now = () => Date.now() + 62 * 86400_000
    await make(s)
    expect(await testStatus(old.code, fetchFor(s))).toBeNull()
  })
  it('builds the key of the basics set: 12 questions, 10 scored, the self-checks left out', async () => {
    const { key, scored } = await buildAnswerKey(BASICS, async (q) => `hash-of-${q.key}`.padEnd(64, '0').replace(/[^0-9a-f]/g, 'a'))
    expect(Object.keys(key)).toHaveLength(12)
    expect(scored).toHaveLength(10)
    expect(scored).not.toContain('q11')
    expect(scored).not.toContain('q12')
    expect(key.q1).toEqual({ kind: 'choice', right: 'B' })
    expect(key.q3).toEqual({ kind: 'tap', accept: [['WHERE'], ['HAVING']] })
    expect(key.q5.kind).toBe('write')
    const s = new FakeHomeServer()
    await expect(createTest({ set: 'basics', title: BASICS.title, closesAt: null, key, scored }, fetchFor(s))).resolves.toBeTruthy()
  })
})

describe('submit: the server judges', () => {
  it('judges each kind; gaps ignore case and spaces; the first answer counts', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const { code } = await make(s)
    expect(await submitAnswer(code, TOKEN, 'q1', 'B', f)).toEqual({ ok: true, correct: true, first: true, retries: 0, right: 'B' })
    expect(await submitAnswer(code, TOKEN, 'q2', [' where ', 'Having'], f)).toMatchObject({ ok: true, correct: true, first: true })
    expect(await submitAnswer(code, TOKEN, 'q3', ['left', 'ON'], f)).toMatchObject({ correct: true })
    expect(await submitAnswer(code, TOKEN, 'q4', { sql: 'select 1', hash: HASH }, f)).toMatchObject({ correct: true, right: undefined })
    const other = '22222222-2222-4222-8222-222222222222'
    expect(await submitAnswer(code, other, 'q4', { sql: 'select 2', hash: 'b'.repeat(64) }, f)).toMatchObject({ correct: false, first: true })
    expect(await submitAnswer(code, other, 'q3', ['', 'on'], f)).toMatchObject({ correct: false })
  })
  it('a retry is not counted and does not change the first answer; the same answer twice is one attempt', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const { code } = await make(s)
    expect(await submitAnswer(code, TOKEN, 'q1', 'A', f)).toMatchObject({ correct: false, first: true, retries: 0, right: 'B' })
    expect(await submitAnswer(code, TOKEN, 'q1', 'A', f)).toMatchObject({ correct: false, first: true, retries: 0 }) // double click, lost reply
    expect(await submitAnswer(code, TOKEN, 'q1', 'B', f)).toMatchObject({ correct: true, first: false, retries: 1 })
    const other = await make(s)
    expect((await fetchStats(other.code, other.secret, f))?.rows).toEqual([]) // another test: nothing to see there
    const mine = [...s.answers.entries()][0][1]
    expect(mine.answer).toBe('A')
    expect(mine.correct).toBe(false)
  })
  it('stops at 20 retries', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const { code } = await make(s)
    await submitAnswer(code, TOKEN, 'q2', ['x', 'y'], f)
    for (let i = 0; i < 20; i++) expect(await submitAnswer(code, TOKEN, 'q2', [`a${i}`, 'y'], f)).toMatchObject({ ok: true, first: false, retries: i + 1 })
    expect(await submitAnswer(code, TOKEN, 'q2', ['zz', 'y'], f)).toEqual({ ok: false, error: 'limit' })
  })
  it('refuses unknown, closed, expired, bad shape, unknown question', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const { code, secret } = await make(s)
    expect(await submitAnswer('ZZZZZ', TOKEN, 'q1', 'A', f)).toEqual({ ok: false, error: 'unknown' })
    expect(await submitAnswer(code, TOKEN, 'q9', 'A', f)).toEqual({ ok: false, error: 'bad' })
    expect(await submitAnswer(code, TOKEN, 'q1', 'E', f)).toEqual({ ok: false, error: 'bad' })
    expect(await submitAnswer(code, TOKEN, 'q2', ['only one'], f)).toEqual({ ok: false, error: 'bad' })
    expect(await submitAnswer(code, TOKEN, 'q4', { sql: 'x', hash: 'short' }, f)).toEqual({ ok: false, error: 'bad' })
    expect(await closeTest(code, secret, true, f)).toBe('ok')
    expect(await submitAnswer(code, TOKEN, 'q1', 'B', f)).toEqual({ ok: false, error: 'closed' })
    expect(await testStatus(code, f)).toMatchObject({ closed: true })
    expect(await closeTest(code, secret, false, f)).toBe('ok')
    expect(await submitAnswer(code, TOKEN, 'q1', 'B', f)).toMatchObject({ ok: true })
    s.now = () => Date.now() + 40 * 86400_000
    expect(await submitAnswer(code, TOKEN, 'q2', ['a', 'b'], f)).toEqual({ ok: false, error: 'closed' })
    expect(await joinTest(code, TOKEN, '', f)).toBe('closed')
  })
  it('says full for the 501st browser, but lets a known one in', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    s.browserCap = 3
    const { code } = await make(s)
    for (const t of ['1', '2', '3']) expect(await joinTest(code, `tok-${t}`, '', f)).toBe('ok')
    expect(await joinTest(code, 'tok-4', '', f)).toBe('full')
    expect(await submitAnswer(code, 'tok-4', 'q1', 'B', f)).toEqual({ ok: false, error: 'full' })
    expect(await submitAnswer(code, 'tok-2', 'q1', 'B', f)).toMatchObject({ ok: true })
    expect(HOME_LIMITS.browsers).toBe(500)
  })
  it('join: a name is optional, trimmed, at most 60 characters', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const { code } = await make(s)
    expect(await joinTest(code, 'a', '  Ada  ', f)).toBe('ok')
    expect(await joinTest(code, 'b', '', f)).toBe('ok')
    expect(await joinTest(code, 'c', 'x'.repeat(61), f)).toBe('bad')
    expect(await joinTest('ZZZZZ', 'a', '', f)).toBe('unknown')
    expect(s.calls.find((c) => c.args.p_token === 'b')?.args.p_name).toBeNull()
  })
})

describe('stats and close (the teacher side, screen in part 2)', () => {
  it('counts first answers, top wrong answers, the distribution of scored questions and the CSV rows', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const { code, secret } = await make(s)
    const tok = (n: number) => `0000000${n}-0000-4000-8000-000000000000`
    for (let n = 1; n <= 4; n++) await joinTest(code, tok(n), n === 1 ? 'Ada' : '', f)
    await submitAnswer(code, tok(1), 'q1', 'B', f)
    await submitAnswer(code, tok(2), 'q1', 'A', f)
    await submitAnswer(code, tok(3), 'q1', 'A', f)
    await submitAnswer(code, tok(4), 'q1', 'C', f)
    await submitAnswer(code, tok(2), 'q1', 'B', f) // a retry: not counted
    await submitAnswer(code, tok(1), 'q4', { sql: 'select wrong', hash: 'c'.repeat(64) }, f)
    const st = (await fetchStats(code, secret, f))!
    const q1 = st.questions.find((q) => q.q_key === 'q1')!
    expect(q1).toMatchObject({ n: 4, right: 1, share: 0.25 })
    expect(q1.top_wrong).toEqual([{ answer: 'A', count: 2, example: 'A' }, { answer: 'C', count: 1, example: 'C' }])
    expect(st.questions.find((q) => q.q_key === 'q4')!.top_wrong[0]).toMatchObject({ count: 1, example: 'select wrong' })
    expect(st.students).toBe(4)
    expect(st.started).toBe(4)
    expect(st.finished).toBe(0)
    expect(st.scored).toEqual(['q1', 'q2', 'q3'])
    expect(st.distribution).toEqual([{ score: 0, students: 3 }, { score: 1, students: 1 }, { score: 2, students: 0 }, { score: 3, students: 0 }]) // q4 is not scored
    expect(st.rows.find((r) => r.name === 'Ada' && r.q_key === 'q1')).toMatchObject({ correct: true, retries: 0 })
    expect(st.rows).toHaveLength(5)
  })
  it('a wrong key looks like a wrong code, and closing needs the key', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const { code } = await make(s)
    expect(await fetchStats(code, '33333333-3333-4333-8333-333333333333', f)).toBeNull()
    expect(await closeTest(code, '33333333-3333-4333-8333-333333333333', true, f)).toBe('unknown')
    expect(await testStatus(code, f)).toMatchObject({ closed: false })
  })
})

describe('sending: the queue and the edge cases', () => {
  const code = 'K7M2P'
  it('shows a verdict only when the server gave one; offline queues the answer, a second tap on the same question queues nothing new', async () => {
    const s = new FakeHomeServer()
    const real = await make(s)
    s.offline = true
    const f = fetchFor(s)
    let l = freshLocal(() => TOKEN)
    let r = await sendAnswer(real.code, l, 'q1', 'A', 'A', f)
    expect(r.outcome.kind).toBe('queued')
    expect(r.local.queue).toEqual([{ q: 'q1', answer: 'A', sql: 'A' }])
    expect(r.local.first.q1).toBeUndefined()
    expect(r.local.answers.q1).toBeUndefined()
    r = await sendAnswer(real.code, r.local, 'q1', 'B', 'B', f)
    expect(r.local.queue).toEqual([{ q: 'q1', answer: 'A', sql: 'A' }]) // the first one is the one that counts
    s.offline = false
    const flushed = await flushQueue(real.code, r.local, fetchFor(s))
    expect(flushed.sent).toBe(1)
    expect(flushed.local.queue).toEqual([])
    expect(flushed.local.first.q1).toBe(false)
    expect(flushed.local.answers.q1).toMatchObject({ counted: true, correct: false, right: 'B' })
    l = flushed.local
    expect(l.joined).toBe(true)
  })
  it('a flush that still gets no reply keeps the queue and stops', async () => {
    const s = new FakeHomeServer()
    const { code: c } = await make(s)
    s.offline = true
    let l = freshLocal(() => TOKEN)
    l = (await sendAnswer(c, l, 'q1', 'A', '', fetchFor(s))).local
    l = (await sendAnswer(c, l, 'q2', ['a', 'b'], '', fetchFor(s))).local
    const out = await flushQueue(c, l, fetchFor(s))
    expect(out.sent).toBe(0)
    expect(out.local.queue).toHaveLength(2)
    expect(out.closed).toBe(false)
  })
  it('a queued answer for a test that closed meanwhile is dropped and the test is reported closed', async () => {
    const s = new FakeHomeServer()
    const { code: c, secret } = await make(s)
    s.offline = true
    const l = (await sendAnswer(c, freshLocal(() => TOKEN), 'q1', 'B', '', fetchFor(s))).local
    s.offline = false
    await closeTest(c, secret, true, fetchFor(s))
    const out = await flushQueue(c, l, fetchFor(s))
    expect(out.closed).toBe(true)
    expect(out.local.queue).toEqual([])
    expect(out.local.first.q1).toBeUndefined()
  })
  it('an unknown code and a missing migration are told apart from a network failure', async () => {
    const s = new FakeHomeServer()
    const l = freshLocal(() => TOKEN)
    const a = await sendAnswer(code, l, 'q1', 'A', '', fetchFor(s))
    expect(a.outcome).toEqual({ kind: 'refused', error: 'unknown' })
    expect(a.local.queue).toEqual([])
    s.missing = true
    expect((await sendAnswer(code, l, 'q1', 'A', '', fetchFor(s))).outcome.kind).toBe('not-set-up')
  })
  it('a server error is treated like no reply (queued), never as a verdict', async () => {
    const f = vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}), text: async () => 'boom' }) as unknown as typeof fetch
    const r = await sendAnswer(code, freshLocal(() => TOKEN), 'q1', 'A', '', f)
    expect(r.outcome.kind).toBe('queued')
  })
  it('a double send while the first call is out gives one stored answer (the database key) and the same first result', async () => {
    const s = new FakeHomeServer()
    const { code: c } = await make(s)
    const f = fetchFor(s, 5)
    const l = freshLocal(() => TOKEN)
    const [a, b] = await Promise.all([sendAnswer(c, l, 'q1', 'C', 'C', f), sendAnswer(c, l, 'q1', 'C', 'C', f)])
    expect(a.local.answers.q1).toMatchObject({ counted: true, retries: 0 })
    expect(b.local.answers.q1).toMatchObject({ counted: true, retries: 0 })
    expect(s.answers.size).toBe(1)
  })
  it('a retry after the first answer keeps the counted verdict', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const { code: c } = await make(s)
    let l = freshLocal(() => TOKEN)
    l = (await sendAnswer(c, l, 'q1', 'A', 'A', f)).local
    l = (await sendAnswer(c, l, 'q1', 'B', 'B', f)).local
    expect(l.first.q1).toBe(false)
    expect(l.answers.q1).toMatchObject({ counted: false, correct: true, retries: 1 })
  })
})

describe('what is kept in the browser', () => {
  it('round-trips and survives damage', () => {
    const st = memStore()
    let l = freshLocal(() => TOKEN)
    l = { ...l, name: 'Ada', first: { q1: true }, answers: { q1: { answer: 'B', sql: 'x', correct: true, counted: true, retries: 0 } }, queue: [{ q: 'q2', answer: ['a', 'b'], sql: '' }], flags: { q1: true } }
    expect(saveLocal(st, 'K7M2P', l)).toBe(true)
    expect(loadLocal(st, 'K7M2P')).toEqual({ ...l })
    expect(HOME_KEY_PREFIX + 'K7M2P').toBe('lab.home.K7M2P')
    for (const bad of ['{{', 'null', '[]', '{"token":"not-a-uuid"}', '']) expect(parseLocal(bad, () => TOKEN).answers).toEqual({})
    const damaged = parseLocal(JSON.stringify({ token: TOKEN, answers: { q1: { answer: 5, correct: true }, q2: { answer: 'A', correct: 'yes' } }, first: { q1: 'y' }, queue: [{ q: 1 }] }), () => 'x')
    expect(damaged.token).toBe(TOKEN)
    expect(damaged.answers).toEqual({})
    expect(damaged.first).toEqual({})
    expect(damaged.queue).toEqual([])
  })
  it('works when localStorage throws: held in memory for this page load, and says so', () => {
    const boom = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
    const st = safeStore(() => boom)
    const l = freshLocal(() => TOKEN)
    expect(saveLocal(st, 'K7M2P', l)).toBe(false)
    expect(st.persistent()).toBe(false)
    expect(loadLocal(st, 'K7M2P').token).toBe(TOKEN)
  })
  it('remembers the lecturer\'s tests, newest first, one per code', () => {
    const st = memStore()
    const t = (code: string, title = 'T') => ({ code, secret: TOKEN, title, set: 'basics', createdAt: 1, closesAt: '' })
    rememberTest(st, t('AAAAA'))
    rememberTest(st, t('BBBBB'))
    rememberTest(st, t('AAAAA', 'again'))
    expect(loadMyTests(st).map((x) => x.code + x.title)).toEqual(['AAAAAagain', 'BBBBBT'])
    st.set(HOME_TESTS_KEY, 'nonsense')
    expect(loadMyTests(st)).toEqual([])
  })
})

describe('the end of the test', () => {
  it('scores the first answers of the scored questions and lists topics to practise once', () => {
    let l = freshLocal(() => TOKEN)
    l = { ...l, first: { q1: true, q2: false, q3: true, q5: false, q6: false, q11: false } }
    const r = scoreOf(BASICS, l)
    expect(r.score).toBe(2)
    expect(r.total).toBe(10)
    expect(r.open.map((q) => q.key)).toEqual(['q4', 'q7', 'q8', 'q9', 'q10', 'q12'])
    const t = topicsToPractise(BASICS, l)
    expect(t.map((x) => x.topic)).toEqual(['WHERE with NULL', 'WHERE with AND / OR', 'JOIN with GROUP BY', 'Self-check: anti-join'])
    expect(practiceHash('null')).toBe('#practice=sql&at=null')
    expect(practiceHash()).toBe('#practice=sql')
  })
  it('opens the student\'s own queries in Lab as T-SQL tabs on the demo shop', async () => {
    let l = freshLocal(() => TOKEN)
    expect(await labQueriesHash(BASICS, l)).toBeNull()
    l = { ...l, answers: { q5: { answer: { sql: 'select 1', hash: HASH }, sql: 'select 1', correct: false, counted: true, retries: 0 }, q1: { answer: 'B', sql: BASICS.questions[0].kind === 'choice' ? BASICS.questions[0].sqls[1] : '', correct: true, counted: true, retries: 0 } } }
    const h = (await labQueriesHash(BASICS, l))!
    expect(h.startsWith('#s=')).toBe(true)
    const share = await decodeShare(h.slice(3))
    expect(share.demo).toBe(true)
    expect(share.tabs.map((x) => x.title)).toEqual(['1. SELECT, WHERE and ORDER BY', '5. WHERE with AND / OR'])
    expect(share.tabs.every((x) => x.dialect === 'tsql')).toBe(true)
  })
})
