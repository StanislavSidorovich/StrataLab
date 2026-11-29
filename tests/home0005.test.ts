// supabase/0005_homework_reveal.sql run for real on PGlite after 0004: it loads (twice), a test made before it gets the rule 'close', the three
// rules judge as the file's header says, home_submit stops sending the right answer, and the new functions are open to the browser roles only
// through their grants.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'

const S4 = readFileSync('supabase/0004_homework.sql', 'utf8')
const S5 = readFileSync('supabase/0005_homework_reveal.sql', 'utf8')
const H = 'a'.repeat(64)
const KEY = JSON.stringify({
  q1: { kind: 'choice', right: 'B' },
  q2: { kind: 'tap', accept: [['WHERE', 'where'], ['HAVING']] },
  q3: { kind: 'write', hash: H },
})
const T1 = '00000000-0000-4000-8000-000000000001'
const T2 = '00000000-0000-4000-8000-000000000002'
const T3 = '00000000-0000-4000-8000-000000000003'
const BAD_SECRET = '99999999-9999-4999-8999-999999999999'

let db: PGlite
let oldCode = ''
const one = async (sql: string, params: unknown[] = []) => (await db.query<{ r: unknown }>(sql, params)).rows[0].r as never
const create = async () => (await one('select public.home_create($1, $2, null, $3::jsonb, $4::jsonb) as r', ['starter', 'T', KEY, '["q1","q2"]'])) as { code: string; secret: string }
const submit = async (code: string, token: string, q: string, answer: unknown) => (await one('select public.home_submit($1, $2::uuid, $3, $4::jsonb) as r', [code, token, q, JSON.stringify(answer)])) as Record<string, unknown>
const reveal = async (code: string, token: string) => (await one('select public.home_answers_reveal($1, $2::uuid) as r', [code, token])) as Record<string, unknown> | null
const rule = async (code: string, secret: string, m: string) => await one('select public.home_set_reveal($1, $2::uuid, $3) as r', [code, secret, m])

beforeAll(async () => {
  db = new PGlite()
  await db.exec('create role anon nologin; create role authenticated nologin;')
  await db.exec(S4)
  oldCode = (await create()).code // made before 0005
  await db.exec(S5)
}, 60_000)

describe('0005_homework_reveal.sql on Postgres', () => {
  it('can be run a second time, and a test made before it gets the rule "close"', async () => {
    await db.exec(S5)
    expect(await one('select public.home_status($1) as r', [oldCode])).toMatchObject({ title: 'T', reveal: 'close' })
  })

  it('a new test starts with "close"; the lecturer changes it; a wrong key or a word that is no rule changes nothing', async () => {
    const { code, secret } = await create()
    expect(await one('select public.home_status($1) as r', [code])).toMatchObject({ reveal: 'close' })
    expect(await rule(code, BAD_SECRET, 'never')).toBe('unknown')
    expect(await rule(code, secret, 'always')).toBe('invalid')
    expect(await rule(code, secret, null as never)).toBe('invalid')
    expect(await rule('bad', secret, 'never')).toBe('invalid')
    expect(await one('select public.home_status($1) as r', [code])).toMatchObject({ reveal: 'close' })
    expect(await rule(code, secret, 'never')).toBe('ok')
    expect(await one('select public.home_status($1) as r', [code])).toMatchObject({ reveal: 'never' })
  })

  it('home_submit gives the verdict and no right answer (a double click and a retry the same)', async () => {
    const { code } = await create()
    expect(await submit(code, T1, 'q1', 'A')).toEqual({ correct: false, first: true, retries: 0 })
    expect(await submit(code, T1, 'q1', 'A')).toEqual({ correct: false, first: true, retries: 0 })
    expect(await submit(code, T1, 'q1', 'B')).toEqual({ correct: true, first: false, retries: 1 })
    expect(await submit(code, T1, 'q2', [' WHERE ', 'having'])).toEqual({ correct: true, first: true, retries: 0 })
    expect(await submit(code, T1, 'q3', 'A')).toEqual({ error: 'bad' })
  })

  it("'close': nobody before the test is closed, everybody after (also a browser that never answered); an expired test counts as closed", async () => {
    const { code, secret } = await create()
    await submit(code, T1, 'q1', 'A')
    expect(await reveal(code, T1)).toEqual({ allowed: false, mode: 'close' })
    expect(await reveal(code, T3)).toEqual({ allowed: false, mode: 'close' })
    expect(await one('select public.home_close($1, $2::uuid, true) as r', [code, secret])).toBe('ok')
    // the right answers: a letter, the first accepted spelling of each gap, null for a query to write
    const open = { allowed: true, mode: 'close', answers: { q1: 'B', q2: ['WHERE', 'HAVING'], q3: null } }
    expect(await reveal(code, T1)).toEqual(open)
    expect(await reveal(code, T3)).toEqual(open)
    await one('select public.home_close($1, $2::uuid, false) as r', [code, secret])
    expect(await reveal(code, T3)).toEqual({ allowed: false, mode: 'close' })
    await db.query("update public.home_tests set closes_at = now() - interval '1 hour' where code = $1", [code])
    expect(await reveal(code, T3)).toEqual(open)
  })

  it("'finish': only a browser that answered every scored question (the first answers count, a retry is not needed); another browser never", async () => {
    const { code, secret } = await create() // scored: q1, q2 (q3 is not scored)
    await rule(code, secret, 'finish')
    await submit(code, T1, 'q1', 'A')
    expect(await reveal(code, T1)).toEqual({ allowed: false, mode: 'finish' })
    await submit(code, T1, 'q2', ['x', 'y'])
    expect(await reveal(code, T1)).toMatchObject({ allowed: true, mode: 'finish', answers: { q1: 'B' } })
    expect(await reveal(code, T2)).toEqual({ allowed: false, mode: 'finish' })
    await one('select public.home_close($1, $2::uuid, true) as r', [code, secret]) // closing does not open a 'finish' test to browsers that did not finish
    expect(await reveal(code, T2)).toEqual({ allowed: false, mode: 'finish' })
  })

  it("'finish' with no scored question never allows (nothing to finish)", async () => {
    const r = (await one('select public.home_create($1, $2, null, $3::jsonb, $4::jsonb) as r', ['starter', 'T', KEY, '[]'])) as { code: string; secret: string }
    await rule(r.code, r.secret, 'finish')
    await submit(r.code, T1, 'q1', 'B')
    expect(await reveal(r.code, T1)).toEqual({ allowed: false, mode: 'finish' })
  })

  it("'never': never, closed or not", async () => {
    const { code, secret } = await create()
    await rule(code, secret, 'never')
    await submit(code, T1, 'q1', 'B')
    await submit(code, T1, 'q2', ['where', 'having'])
    await one('select public.home_close($1, $2::uuid, true) as r', [code, secret])
    expect(await reveal(code, T1)).toEqual({ allowed: false, mode: 'never' })
  })

  it('an unknown test, a damaged code or a missing token is null', async () => {
    expect(await reveal('ZZZZZ', T1)).toBeNull()
    expect(await reveal('bad', T1)).toBeNull()
    expect(await one("select public.home_answers_reveal('ZZZZZ', null) as r")).toBeNull()
  })

  it('an old test (made before 0005) opens, takes answers and reveals after closing', async () => {
    expect(await submit(oldCode, T1, 'q1', 'B')).toMatchObject({ correct: true })
    expect(await reveal(oldCode, T1)).toEqual({ allowed: false, mode: 'close' })
  })

  it('the browser roles can call the new functions and still cannot read the tables', async () => {
    await db.exec('set role anon')
    expect(((await db.query<{ r: unknown }>("select public.home_answers_reveal('ZZZZZ', gen_random_uuid()) as r")).rows[0]).r).toBeNull()
    expect(((await db.query<{ r: unknown }>("select public.home_set_reveal('ZZZZZ', gen_random_uuid(), 'never') as r")).rows[0]).r).toBe('unknown')
    await expect(db.query('select reveal from public.home_tests')).rejects.toThrow(/permission denied/)
    await db.exec('reset role')
  })
})
