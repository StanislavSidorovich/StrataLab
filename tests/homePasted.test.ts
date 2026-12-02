// The "pasted" signal and the median time on the lecturer's page: the rule in the editor, the share (answers without the signal are left out),
// the CSV column, the numbers from the stand-in server and from the SQL itself (0005 on PGlite).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { FakeHomeServer, fetchFor } from './helpers/fakeHomeServer'
import { createTest, fetchStats, submitAnswer, type HomeKey, type HomeStats } from '../src/core/homeApi'
import { addPasted, pastedMostly } from '../src/core/homeChips'
import { duration, pastedShare, questionViews, toCsv } from '../src/core/homeStats'
import { STARTER } from '../src/data/homework/starter'

describe('pastedMostly: the editor rule', () => {
  it('a paste longer than 40 characters is a signal; a short one is when it is half of the text or more', () => {
    expect(pastedMostly(41, 500)).toBe(true)
    expect(pastedMostly(40, 500)).toBe(false)
    expect(pastedMostly(30, 60)).toBe(true) // half of the final text
    expect(pastedMostly(30, 61)).toBe(false)
    expect(pastedMostly(5, 10)).toBe(true)
  })
  it('pastes and drops add up: three pastes of 20 characters are 60, a signal', () => {
    let total: number | undefined
    for (let i = 0; i < 3; i++) total = addPasted(total, 20)
    expect(total).toBe(60)
    expect(pastedMostly(total!, 70)).toBe(true)
    expect(pastedMostly(20, 70)).toBe(false) // one paste of 20 alone would not be
    expect(addPasted(5, 0)).toBe(5)
    expect(addPasted(5, Number.NaN)).toBe(5)
  })
  it('typing, chips and autocorrect (no paste) and an empty text are not pasted', () => {
    expect(pastedMostly(0, 120)).toBe(false)
    expect(pastedMostly(0, 0)).toBe(false)
    expect(pastedMostly(50, 0)).toBe(false)
  })
})

describe('shares and times', () => {
  it('the share leaves out answers without the signal; none with it is null, never 0%', () => {
    expect(pastedShare(1, 4)).toBe(0.25)
    expect(pastedShare(0, 3)).toBe(0)
    expect(pastedShare(0, 0)).toBeNull()
    expect(pastedShare(undefined, undefined)).toBeNull()
    expect(pastedShare(7, 4)).toBe(1) // never above 100%
  })
  it('durations in words', () => {
    expect([0, 45, 60, 130, 3600, 3900, 7200, -3].map(duration)).toEqual(['0 s', '45 s', '1 min', '2 min 10 s', '1 h', '1 h 5 min', '2 h', '0 s'])
  })
  const base = (): HomeStats => ({
    title: 'T', set: 'starter', closed: false, closes_at: '2030-01-01T00:00:00Z', students: 4, started: 4, finished: 0, scored: ['q8'],
    questions: STARTER.questions.map((q) => ({ q_key: q.key, n: 0, right: 0, share: null, top_wrong: [] })), distribution: [], rows: [],
  })
  it('a write question shows its share; other kinds and servers without 0005 show none', () => {
    const s = base()
    s.questions[7] = { q_key: 'q8', n: 4, right: 1, share: 0.25, top_wrong: [], pasted_n: 3, pasted: 1, median_s: 95 }
    s.questions[0] = { q_key: 'q1', n: 4, right: 1, share: 0.25, top_wrong: [], pasted_n: 0, pasted: 0, median_s: 12 }
    const v = questionViews(s, STARTER)
    expect(v[7]).toMatchObject({ pastedShare: 1 / 3, pastedN: 3, medianS: 95 })
    expect(v[0]).toMatchObject({ pastedShare: null, medianS: 12 })
    expect(v[1]).toMatchObject({ pastedShare: null, pastedN: 0, medianS: null }) // nobody answered, or no such number
    // answers from before the signal: the question has n = 4 but none carries it
    s.questions[7] = { q_key: 'q8', n: 4, right: 1, share: 0.25, top_wrong: [], pasted_n: 0, pasted: 0, median_s: 95 }
    expect(questionViews(s, STARTER)[7].pastedShare).toBeNull()
  })
  it('the CSV has a Pasted column: yes, no, and empty for an answer from before the signal', () => {
    const s = base()
    s.rows = [
      { name: 'Ana', student: 'aaaa', q_key: 'q8', answer: 'SELECT 1', correct: true, at: '2026-11-29T10:00:00Z', retries: 0, pasted: true },
      { name: 'Ana', student: 'aaaa', q_key: 'q1', answer: 'B', correct: true, at: '2026-11-29T10:01:00Z', retries: 0, pasted: null },
      { name: '', student: 'bbbb', q_key: 'q8', answer: 'SELECT 2', correct: false, at: '2026-11-29T10:02:00Z', retries: 1, pasted: false },
      { name: '', student: 'bbbb', q_key: 'q2', answer: 'C', correct: false, at: '2026-11-29T10:03:00Z', retries: 0 },
    ]
    const lines = toCsv(s, STARTER).replace(/^﻿/, '').trim().split('\r\n')
    expect(lines[0]).toMatch(/"Retries";"Pasted"$/)
    expect(lines.slice(1).map((l) => l.split(';').pop())).toEqual(['"yes"', '""', '"no"', '""'])
  })
})

describe('through the stand-in server', () => {
  const KEY: Record<string, HomeKey> = { q1: { kind: 'choice', right: 'B' }, q8: { kind: 'write', hash: 'a'.repeat(64) } }
  const T = (n: number) => `0000000${n}-0000-4000-8000-000000000000`
  it('counts pasted answers per question, keeps old answers out, and gives a median', async () => {
    const s = new FakeHomeServer(), f = fetchFor(s)
    const t = await createTest({ set: 'starter', title: 'T', closesAt: null, key: KEY, scored: ['q1', 'q8'] }, f)
    await submitAnswer(t.code, T(1), 'q8', { sql: 'select 1', hash: 'b'.repeat(64), pasted: true }, f)
    await submitAnswer(t.code, T(2), 'q8', { sql: 'select 2', hash: 'a'.repeat(64), pasted: false }, f)
    await submitAnswer(t.code, T(3), 'q8', { sql: 'select 3', hash: 'a'.repeat(64) }, f) // an older page: no signal
    await submitAnswer(t.code, T(1), 'q1', 'B', f)
    const st = (await fetchStats(t.code, t.secret, f))!
    const q8 = st.questions.find((q) => q.q_key === 'q8')!
    expect(q8).toMatchObject({ n: 3, pasted_n: 2, pasted: 1 })
    expect(typeof q8.median_s).toBe('number')
    expect(st.rows.filter((r) => r.q_key === 'q8').map((r) => r.pasted)).toEqual([true, false, null])
    expect(questionViews(st, STARTER).find((v) => v.key === 'q8')!.pastedShare).toBe(0.5)
  })
})

describe('0005 on Postgres: the signal and the median', () => {
  const H = 'a'.repeat(64)
  it('accepts pasted as a boolean (or none), refuses another type, and the stats count it', async () => {
    const db = new PGlite()
    await db.exec('create role anon nologin; create role authenticated nologin;')
    await db.exec(readFileSync('supabase/0004_homework.sql', 'utf8'))
    await db.exec(readFileSync('supabase/0005_homework_reveal.sql', 'utf8'))
    const one = async (sql: string, p: unknown[] = []) => (await db.query<{ r: unknown }>(sql, p)).rows[0].r as never
    const t = (await one("select public.home_create('starter', 'T', null, $1::jsonb, '[\"q1\",\"q8\"]'::jsonb) as r", [JSON.stringify({ q1: { kind: 'choice', right: 'B' }, q8: { kind: 'write', hash: H } })])) as { code: string; secret: string }
    const sub = async (tok: string, q: string, a: unknown) => (await one('select public.home_submit($1, $2::uuid, $3, $4::jsonb) as r', [t.code, tok, q, JSON.stringify(a)])) as Record<string, unknown>
    const T = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
    expect(await sub(T(1), 'q8', { sql: 'select 1', hash: H, pasted: true })).toMatchObject({ correct: true })
    expect(await sub(T(2), 'q8', { sql: 'select 2', hash: 'b'.repeat(64), pasted: false })).toMatchObject({ correct: false })
    expect(await sub(T(3), 'q8', { sql: 'select 3', hash: H })).toMatchObject({ correct: true }) // no signal: an older page
    expect(await sub(T(4), 'q8', { sql: 'select 4', hash: H, pasted: 'yes' })).toEqual({ error: 'bad' })
    await sub(T(1), 'q1', 'B')
    // the students joined a minute ago, they answered now: the median is about a minute
    await db.exec("update public.home_students set created_at = now() - interval '60 seconds'")
    const st = (await one('select public.home_stats($1, $2::uuid) as r', [t.code, t.secret])) as { questions: Record<string, unknown>[]; rows: Record<string, unknown>[] }
    const q8 = st.questions.find((q) => q.q_key === 'q8')!
    expect(q8).toMatchObject({ n: 3, pasted_n: 2, pasted: 1 })
    expect(Number(q8.median_s)).toBeGreaterThanOrEqual(59)
    expect(Number(q8.median_s)).toBeLessThan(75)
    expect(st.questions.find((q) => q.q_key === 'q1')).toMatchObject({ pasted_n: 0, pasted: 0 })
    expect(st.rows.filter((r) => r.q_key === 'q8').map((r) => r.pasted)).toEqual([true, false, null])
    expect(st.rows.find((r) => r.q_key === 'q1')).toMatchObject({ pasted: null })
  }, 60_000)
})
