// supabase/0006_homework_ids.sql run for real on PGlite after 0004 and 0005: home_stats gives 8-character student ids (two browsers
// whose tokens share the first 4 characters stay two students), a roster with every browser that opened the test (also one that never
// answered), loads twice, and leaves the rest of home_stats as 0005 had it.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'

const S4 = readFileSync('supabase/0004_homework.sql', 'utf8')
const S5 = readFileSync('supabase/0005_homework_reveal.sql', 'utf8')
const S6 = readFileSync('supabase/0006_homework_ids.sql', 'utf8')
const KEY = JSON.stringify({ q1: { kind: 'choice', right: 'B' }, q2: { kind: 'choice', right: 'C' } })
// the same first 4 characters: 0005 gave both the id "abcd"
const T1 = 'abcd1111-0000-4000-8000-000000000001'
const T2 = 'abcd2222-0000-4000-8000-000000000002'
const T3 = 'ffff3333-0000-4000-8000-000000000003'

let db: PGlite
const one = async (sql: string, params: unknown[] = []) => (await db.query<{ r: unknown }>(sql, params)).rows[0].r as never
type Stats = { rows: { student: string; name: string; q_key: string }[]; roster?: { student: string; name: string; joined: string }[]; started: number; students: number }
const stats = async (code: string, secret: string) => (await one('select public.home_stats($1, $2::uuid) as r', [code, secret])) as Stats

let code = ''
let secret = ''
beforeAll(async () => {
  db = new PGlite()
  await db.exec('create role anon nologin; create role authenticated nologin;')
  await db.exec(S4)
  await db.exec(S5)
  ;({ code, secret } = (await one('select public.home_create($1, $2, null, $3::jsonb, $4::jsonb) as r', ['starter', 'T', KEY, '["q1","q2"]'])) as { code: string; secret: string })
  await one('select public.home_join($1, $2::uuid, $3) as r', [code, T1, 'Maria'])
  await one('select public.home_join($1, $2::uuid, $3) as r', [code, T2, 'Maria'])
  await one('select public.home_join($1, $2::uuid, null) as r', [code, T3])
  await one('select public.home_submit($1, $2::uuid, $3, $4::jsonb) as r', [code, T1, 'q1', '"B"'])
  await one('select public.home_submit($1, $2::uuid, $3, $4::jsonb) as r', [code, T2, 'q1', '"A"'])
}, 60_000)

describe('0006_homework_ids.sql on Postgres', () => {
  it('before it: 4-character ids, so the two browsers look like one, and no roster', async () => {
    const s = await stats(code, secret)
    expect(s.rows.map((r) => r.student)).toEqual(['abcd', 'abcd'])
    expect(s.roster).toBeUndefined()
  })

  it('after it (run twice): 8-character ids, two students; the same counts as before', async () => {
    await db.exec(S6)
    await db.exec(S6)
    const s = await stats(code, secret)
    expect(s.rows.map((r) => [r.student, r.name])).toEqual([['abcd1111', 'Maria'], ['abcd2222', 'Maria']])
    expect(s.started).toBe(2)
    expect(s.students).toBe(3)
  })

  it('the roster lists every browser that opened the test in order of arrival, also the one that never answered', async () => {
    const s = await stats(code, secret)
    expect(s.roster?.map((r) => [r.student, r.name])).toEqual([['abcd1111', 'Maria'], ['abcd2222', 'Maria'], ['ffff3333', '']])
    expect(s.roster?.every((r) => !Number.isNaN(Date.parse(r.joined)))).toBe(true)
  })

  it('a test nobody opened: empty roster and rows; a wrong key: null', async () => {
    const t = (await one('select public.home_create($1, $2, null, $3::jsonb, $4::jsonb) as r', ['starter', 'Empty', KEY, '["q1"]'])) as { code: string; secret: string }
    const s = await stats(t.code, t.secret)
    expect(s.roster).toEqual([])
    expect(s.rows).toEqual([])
    expect(await one('select public.home_stats($1, $2::uuid) as r', [t.code, '99999999-9999-4999-8999-999999999999'])).toBeNull()
  })

  it('the browser roles reach home_stats only through the grant', async () => {
    const g = await db.query<{ grantee: string }>("select grantee from information_schema.routine_privileges where routine_name = 'home_stats' order by grantee")
    expect(g.rows.map((r) => r.grantee)).toEqual(expect.arrayContaining(['anon', 'authenticated']))
    expect(g.rows.map((r) => r.grantee)).not.toContain('PUBLIC')
  })
})
