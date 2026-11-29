// Who may see the right answers (supabase/0005_homework_reveal.sql, and the stand-in server of tests/helpers/fakeHomeServer.ts): the three
// rules, a browser with no answers on another device, a project that has not run 0005, and the topics list that shows a topic once.
import { describe, expect, it } from 'vitest'
import { FakeHomeServer, fetchFor } from './helpers/fakeHomeServer'
import { closeTest, createTest, fetchReveal, setReveal, submitAnswer, testStatus, type HomeKey } from '../src/core/homeApi'
import { freshLocal } from '../src/core/homeLocal'
import { plainTopic, topicsToPractise } from '../src/core/homeResult'
import { ADVANCED } from '../src/data/homework/advanced'
import { STARTER } from '../src/data/homework/starter'

const HASH = 'a'.repeat(64)
const KEY: Record<string, HomeKey> = {
  q1: { kind: 'choice', right: 'B' },
  q2: { kind: 'tap', accept: [['WHERE'], ['HAVING']] },
  q3: { kind: 'write', hash: HASH },
}
const T1 = '11111111-1111-4111-8111-111111111111'
const T2 = '22222222-2222-4222-8222-222222222222'
const make = (s: FakeHomeServer) => createTest({ set: 'starter', title: 'T', closesAt: null, key: KEY, scored: ['q1', 'q2'] }, fetchFor(s))

describe('the rule for showing right answers', () => {
  it('a new test shows them after it is closed; status carries the rule', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const t = await make(s)
    expect((await testStatus(t.code, f))?.reveal).toBe('close')
    expect(await fetchReveal(t.code, T1, f)).toEqual({ allowed: false, mode: 'close', answers: {} })
    expect(await closeTest(t.code, t.secret, true, f)).toBe('ok')
    // closed: any browser gets them, also one that never answered (another device); a write question has null, the page shows its reference
    expect(await fetchReveal(t.code, T2, f)).toEqual({ allowed: true, mode: 'close', answers: { q1: 'B', q2: ['WHERE', 'HAVING'], q3: null } })
  })
  it("'never' never shows them, closed or not", async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const t = await make(s)
    expect(await setReveal(t.code, t.secret, 'never', f)).toBe('ok')
    await closeTest(t.code, t.secret, true, f)
    expect(await fetchReveal(t.code, T1, f)).toEqual({ allowed: false, mode: 'never', answers: {} })
  })
  it("'finish' shows them to a browser that answered every scored question, and only to it", async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const t = await make(s)
    await setReveal(t.code, t.secret, 'finish', f)
    await submitAnswer(t.code, T1, 'q1', 'A', f)
    expect((await fetchReveal(t.code, T1, f))?.allowed).toBe(false)
    await submitAnswer(t.code, T1, 'q2', ['x', 'y'], f)
    expect(await fetchReveal(t.code, T1, f)).toMatchObject({ allowed: true, answers: { q1: 'B' } })
    expect((await fetchReveal(t.code, T2, f))?.allowed).toBe(false)
  })
  it('the lecturer changes the rule; a wrong key or a word that is not a rule changes nothing', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const t = await make(s)
    expect(await setReveal(t.code, '99999999-9999-4999-8999-999999999999', 'never', f)).toBe('unknown')
    expect(await setReveal(t.code, t.secret, 'always' as never, f)).toBe('invalid')
    expect((await testStatus(t.code, f))?.reveal).toBe('close')
    expect(await setReveal(t.code, t.secret, 'finish', f)).toBe('ok')
    expect((await testStatus(t.code, f))?.reveal).toBe('finish')
  })
  it('the verdict never carries the right answer, whatever an older server sends with it', async () => {
    for (const no0005 of [false, true]) {
      const s = new FakeHomeServer(), f = fetchFor(s)
      s.no0005 = no0005
      const t = await make(s)
      const r = await submitAnswer(t.code, T1, 'q1', 'A', f)
      expect(r).toEqual({ ok: true, correct: false, first: true, retries: 0 })
    }
  })
  it('a project that has only run 0004: no rule in the status, the calls say not-set-up, nothing is shown', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    s.no0005 = true
    const t = await make(s)
    expect((await testStatus(t.code, f))?.reveal).toBeUndefined()
    await expect(fetchReveal(t.code, T1, f)).rejects.toMatchObject({ kind: 'not-set-up' })
    await expect(setReveal(t.code, t.secret, 'never', f)).rejects.toMatchObject({ kind: 'not-set-up' })
  })
  it('an unknown test or an unreadable answer is null', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    expect(await fetchReveal('ZZZZZ', T1, f)).toBeNull()
  })
})

describe('topics to revisit are listed once', () => {
  it('a self-check that repeats a topic adds nothing; its own topic loses the "Self-check:" prefix', () => {
    const l = freshLocal(() => T1)
    const wrong = { ...l, first: { q1: false, q5: false, q6: false } }
    // advanced: q1 "LEFT JOIN as an anti-join" (scored), q5 "Self-check: anti-join" (same practice section), q6 "Self-check: joins across four tables"
    expect(topicsToPractise(ADVANCED, wrong).map((t) => t.topic)).toEqual(['LEFT JOIN as an anti-join', 'joins across four tables'])
    expect(topicsToPractise(ADVANCED, { ...l, first: { q5: false } }).map((t) => t.topic)).toEqual(['anti-join'])
    expect(plainTopic('Self-check: anti-join')).toBe('anti-join')
    expect(plainTopic('JOIN with GROUP BY')).toBe('JOIN with GROUP BY')
  })
  it('the same topic of two scored questions is one line', () => {
    const l = freshLocal(() => T1)
    const wrong = { ...l, first: { q6: false, q7: false } } // GROUP BY with COUNT, GROUP BY with HAVING (two topics), no repeat
    expect(topicsToPractise(STARTER, wrong).map((t) => t.topic)).toEqual(['GROUP BY with COUNT', 'GROUP BY with HAVING'])
    const jj = { ...l, first: { q1: false, q2: false } }
    expect(new Set(topicsToPractise(STARTER, jj).map((t) => t.topic)).size).toBe(topicsToPractise(STARTER, jj).length)
  })
})
