// supabase/0004_homework.sql run for real on PGlite (Postgres in WebAssembly): the file loads, can be run twice, and the six functions
// behave as the client and tests/helpers/fakeHomeServer.ts expect. Supabase's `anon` and `authenticated` roles are made first.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'

const SQL = readFileSync('supabase/0004_homework.sql', 'utf8')
const H = 'a'.repeat(64)
const KEY = JSON.stringify({
  q1: { kind: 'choice', right: 'B' },
  q2: { kind: 'tap', accept: [['WHERE'], ['HAVING']] },
  q3: { kind: 'type', accept: [['INNER', 'LEFT'], ['ON']] },
  q4: { kind: 'write', hash: H },
})
const T1 = '00000000-0000-4000-8000-000000000001'
const T2 = '00000000-0000-4000-8000-000000000002'

let db: PGlite
const one = async (sql: string, params: unknown[] = []) => (await db.query<{ r: unknown }>(sql, params)).rows[0].r as never
const create = async (over: { title?: string; closes?: string | null; key?: string; scored?: string } = {}) =>
  (await one('select public.home_create($1, $2, $3::timestamptz, $4::jsonb, $5::jsonb) as r', ['basics', over.title ?? 'T', over.closes ?? null, over.key ?? KEY, over.scored ?? '["q1","q2","q3"]'])) as { code?: string; secret?: string; error?: string }
const submit = async (code: string, token: string, q: string, answer: unknown) =>
  (await one('select public.home_submit($1, $2::uuid, $3, $4::jsonb) as r', [code, token, q, JSON.stringify(answer)])) as Record<string, unknown>

beforeAll(async () => {
  db = new PGlite()
  await db.exec('create role anon nologin; create role authenticated nologin;')
  await db.exec(SQL)
}, 60_000)

describe('0004_homework.sql on Postgres', () => {
  it('can be run a second time without a change', async () => {
    const c = await create()
    await db.exec(SQL)
    expect((await one('select public.home_status($1) as r', [c.code])) as { title: string }).toMatchObject({ title: 'T' })
  })

  it('creates a test, shows its status without the key, refuses bad arguments', async () => {
    const c = await create()
    expect(c.code).toMatch(/^[A-HJKMNP-Z2-9]{5}$/)
    expect(c.secret).toMatch(/^[0-9a-f-]{36}$/)
    expect(await one('select public.home_status($1) as r', [c.code])).toMatchObject({ title: 'T', set: 'basics', closed: false })
    expect(await one("select public.home_status('ZZZZZ') as r")).toBeNull()
    expect(await one("select public.home_status('bad') as r")).toBeNull()
    expect(await create({ title: '   ' })).toEqual({ error: 'bad' })
    expect(await create({ title: 'x'.repeat(81) })).toEqual({ error: 'bad' })
    expect(await create({ closes: new Date(Date.now() - 1000).toISOString() })).toEqual({ error: 'bad' })
    expect(await create({ closes: new Date(Date.now() + 91 * 86400_000).toISOString() })).toEqual({ error: 'bad' })
    expect(await create({ scored: '["nope"]' })).toEqual({ error: 'bad' })
    expect(await create({ key: '{"q1":{"kind":"choice","right":"E"}}', scored: '[]' })).toEqual({ error: 'bad' })
    expect(await create({ key: '{"q1":{"kind":"tap","accept":[]}}', scored: '[]' })).toEqual({ error: 'bad' })
    expect(await create({ key: '{"q1":{"kind":"write","hash":"short"}}', scored: '[]' })).toEqual({ error: 'bad' })
    expect(await create({ key: '{}', scored: '[]' })).toEqual({ error: 'bad' })
    expect(await create({ closes: new Date(Date.now() + 89 * 86400_000).toISOString() })).toHaveProperty('code')
  })

  it('judges every kind; the first answer is kept, a retry only counts', async () => {
    const { code } = await create()
    expect(await submit(code!, T1, 'q1', 'B')).toEqual({ correct: true, first: true, retries: 0, right: 'B' })
    expect(await submit(code!, T1, 'q2', [' where ', 'Having'])).toMatchObject({ correct: true, first: true, right: ['WHERE', 'HAVING'] })
    expect(await submit(code!, T1, 'q3', ['left', 'ON'])).toMatchObject({ correct: true })
    expect(await submit(code!, T1, 'q4', { sql: 'select 1', hash: H })).toEqual({ correct: true, first: true, retries: 0 })
    expect(await submit(code!, T2, 'q4', { sql: 'select 2', hash: 'b'.repeat(64) })).toMatchObject({ correct: false, first: true })
    expect(await submit(code!, T2, 'q3', ['', 'on'])).toMatchObject({ correct: false })
    // a wrong first answer, the same again (a double click), then a retry
    expect(await submit(code!, T2, 'q1', 'A')).toEqual({ correct: false, first: true, retries: 0, right: 'B' })
    expect(await submit(code!, T2, 'q1', 'A')).toMatchObject({ correct: false, first: true, retries: 0 })
    expect(await submit(code!, T2, 'q1', 'B')).toEqual({ correct: true, first: false, retries: 1, right: 'B' })
    const row = await db.query<{ answer: unknown; correct: boolean; retries: number }>("select answer, correct, retries from public.home_answers where code = $1 and token = $2 and q_key = 'q1'", [code, T2])
    expect(row.rows).toEqual([{ answer: 'A', correct: false, retries: 1 }])
  })

  it('refuses unknown tests, bad shapes, unknown questions; stops at 20 retries', async () => {
    const { code } = await create()
    expect(await submit('ZZZZZ', T1, 'q1', 'A')).toEqual({ error: 'unknown' })
    expect(await submit(code!, T1, 'q9', 'A')).toEqual({ error: 'bad' })
    expect(await submit(code!, T1, 'q1', 'E')).toEqual({ error: 'bad' })
    expect(await submit(code!, T1, 'q2', ['one'])).toEqual({ error: 'bad' })
    expect(await submit(code!, T1, 'q4', { sql: 'x', hash: 'short' })).toEqual({ error: 'bad' })
    expect(await submit(code!, T1, 'bad key!', 'A')).toEqual({ error: 'bad' })
    await submit(code!, T1, 'q2', ['x', 'y'])
    for (let i = 0; i < 20; i++) expect(await submit(code!, T1, 'q2', [`a${i}`, 'y'])).toMatchObject({ first: false, retries: i + 1 })
    expect(await submit(code!, T1, 'q2', ['zz', 'y'])).toEqual({ error: 'limit' })
  })

  it('join: optional name, trimmed, at most 60; a known browser only renames; 500 browsers per test', async () => {
    const { code } = await create()
    const join = async (t: string, name: string | null) => (await one('select public.home_join($1, $2::uuid, $3) as r', [code, t, name])) as Record<string, unknown>
    expect(await join(T1, '  Ada  ')).toEqual({ ok: true })
    expect(await join(T2, null)).toEqual({ ok: true })
    expect(await join(T2, '')).toEqual({ ok: true })
    expect(await join('00000000-0000-4000-8000-000000000003', 'x'.repeat(61))).toEqual({ error: 'bad' })
    expect((await db.query<{ name: string | null }>('select name from public.home_students where code = $1 order by name nulls last', [code])).rows).toEqual([{ name: 'Ada' }, { name: null }])
    expect((await one("select public.home_join('ZZZZZ', $1::uuid, null) as r", [T1])) as unknown).toEqual({ error: 'unknown' })
    await db.exec(`insert into public.home_students (code, token) select '${code}', gen_random_uuid() from generate_series(1, 498)`)
    expect(await join('00000000-0000-4000-8000-0000000000aa', null)).toEqual({ error: 'full' })
    expect(await submit(code!, '00000000-0000-4000-8000-0000000000ab', 'q1', 'B')).toEqual({ error: 'full' })
    expect(await join(T1, 'Ada L.')).toEqual({ ok: true }) // a known browser is not turned away
    expect(await submit(code!, T1, 'q1', 'B')).toMatchObject({ correct: true })
  })

  it('stats: first answers only, top wrong, distribution, rows; a wrong key looks like a wrong code', async () => {
    const { code, secret } = await create()
    const tok = (n: number) => `0000000${n}-0000-4000-8000-000000000000`
    await db.query('select public.home_join($1, $2::uuid, $3)', [code, tok(1), 'Ada'])
    await submit(code!, tok(1), 'q1', 'B')
    await submit(code!, tok(2), 'q1', 'A')
    await submit(code!, tok(3), 'q1', 'A')
    await submit(code!, tok(4), 'q1', 'C')
    await submit(code!, tok(2), 'q1', 'B') // a retry: not counted
    await submit(code!, tok(1), 'q4', { sql: 'select wrong', hash: 'c'.repeat(64) })
    const st = (await one('select public.home_stats($1, $2::uuid) as r', [code, secret])) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
    const q1 = st.questions.find((q: { q_key: string }) => q.q_key === 'q1')
    expect(st.questions.map((q: { q_key: string }) => q.q_key)).toEqual(['q1', 'q2', 'q3', 'q4'])
    expect(q1).toMatchObject({ n: 4, right: 1 })
    expect(Number(q1.share)).toBeCloseTo(0.25)
    expect(q1.top_wrong).toEqual([{ answer: 'A', count: 2, example: 'A' }, { answer: 'C', count: 1, example: 'C' }])
    expect(st.questions.find((q: { q_key: string }) => q.q_key === 'q4').top_wrong[0]).toMatchObject({ count: 1, example: 'select wrong' })
    expect(st.questions.find((q: { q_key: string }) => q.q_key === 'q2')).toMatchObject({ n: 0, share: null, top_wrong: [] })
    expect(st).toMatchObject({ students: 4, started: 4, finished: 0, scored: ['q1', 'q2', 'q3'], closed: false })
    expect(st.distribution).toEqual([{ score: 0, students: 3 }, { score: 1, students: 1 }, { score: 2, students: 0 }, { score: 3, students: 0 }])
    expect(st.rows).toHaveLength(5)
    expect(st.rows.find((r: { name: string; q_key: string }) => r.name === 'Ada' && r.q_key === 'q1')).toMatchObject({ correct: true, retries: 0, student: '0000' })
    expect(await one('select public.home_stats($1, gen_random_uuid()) as r', [code])).toBeNull()
    expect(await one("select public.home_stats('ZZZZZ', $1::uuid) as r", [secret])).toBeNull()
  })

  it('close and reopen need the key; closed and expired tests take no answers', async () => {
    const { code, secret } = await create()
    expect(await one('select public.home_close($1, gen_random_uuid(), true) as r', [code])).toBe('unknown')
    expect(await one('select public.home_close($1, $2::uuid, null) as r', [code, secret])).toBe('invalid')
    expect(await one('select public.home_close($1, $2::uuid, true) as r', [code, secret])).toBe('ok')
    expect(await submit(code!, T1, 'q1', 'B')).toEqual({ error: 'closed' })
    expect(await one('select public.home_status($1) as r', [code])).toMatchObject({ closed: true })
    expect((await one('select public.home_join($1, $2::uuid, null) as r', [code, T1])) as unknown).toEqual({ error: 'closed' })
    expect(await one('select public.home_close($1, $2::uuid, false) as r', [code, secret])).toBe('ok')
    expect(await submit(code!, T1, 'q1', 'B')).toMatchObject({ correct: true })
    await db.query("update public.home_tests set closes_at = now() - interval '1 hour' where code = $1", [code])
    expect(await submit(code!, T1, 'q2', ['a', 'b'])).toEqual({ error: 'closed' })
  })

  it('deletes tests that closed more than 30 days ago, with their students and answers, when a test is made; says busy after 30 an hour', async () => {
    const { code } = await create()
    await submit(code!, T1, 'q1', 'B')
    await db.query("update public.home_tests set closes_at = now() - interval '31 days', created_at = now() - interval '40 days' where code = $1", [code])
    await create()
    expect((await db.query('select 1 from public.home_tests where code = $1', [code])).rows).toHaveLength(0)
    expect((await db.query('select 1 from public.home_answers where code = $1', [code])).rows).toHaveLength(0)
    expect((await db.query('select 1 from public.home_students where code = $1', [code])).rows).toHaveLength(0)
    await db.exec("update public.home_tests set created_at = now()")
    const made = (await db.query<{ n: number }>("select count(*)::int as n from public.home_tests where created_at > now() - interval '1 hour'")).rows[0].n
    for (let i = made; i < 30; i++) expect(await create()).toHaveProperty('code')
    expect(await create()).toEqual({ error: 'busy' })
  })

  it('the tables are closed to the browser roles; only the six functions are open', async () => {
    await db.exec('set role anon')
    await expect(db.query('select * from public.home_tests')).rejects.toThrow(/permission denied/)
    await expect(db.query('select * from public.home_answers')).rejects.toThrow(/permission denied/)
    await expect(db.query("select public.home_norm('x')")).rejects.toThrow(/permission denied/)
    expect(((await db.query<{ r: unknown }>("select public.home_status('ZZZZZ') as r")).rows[0]).r).toBeNull()
    await db.exec('reset role')
  })
})
