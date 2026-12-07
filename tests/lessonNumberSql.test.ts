// supabase/0007_lesson_student_number.sql run on PGlite (real Postgres) after 0001 and 0003, the way the owner runs it in the Supabase
// SQL editor: the teacher's switch, the phone's number (spaces, lock after the first answer, the same number on two phones), the
// teacher-only scores read, the 24 h retention, and 30 phones at once. The scores are checked end to end with src/core/lessonScores.ts.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { computeScores, parseScores } from '../src/core/lessonScores'
import type { ResultItem } from '../src/core/lessonResults'

const sql = (f: string) => readFileSync(`supabase/${f}`, 'utf8')
const TOKEN = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const WRONG = '00000000-0000-4000-8000-999999999999'

describe('0007_lesson_student_number.sql', () => {
  let db: PGlite
  let code = ''
  let secret = ''
  const one = async <T = unknown>(q: string, params: unknown[] = []) => ((await db.query<{ v: T }>(`select ${q} as v`, params)).rows[0]?.v) as T
  const ask = (on: boolean, sec = secret, room = code) => one<string>('public.lesson_set_ask_number($1, $2::uuid, $3)', [room, sec, on])
  const give = (token: string, n: string, room = code) => one<string>('public.lesson_set_number($1, $2::uuid, $3)', [room, token, n])
  const go = (key: string | null) => one<string>('public.lesson_set_question($1, $2::uuid, $3, $4)', [code, secret, key, 'Step'])
  const reveal = (key: string) => one<string>('public.lesson_reveal($1, $2::uuid, $3)', [code, secret, key])
  const vote = (token: string, key: string, l: string) => one<string>('public.lesson_cast_vote($1, $2, $3::uuid, $4)', [code, key, token, l])
  const fill = (token: string, key: string, a: string[]) => one<string>('public.lesson_cast_fill($1, $2, $3::uuid, $4::text[])', [code, key, token, a])
  const scores = (sec = secret) => one<unknown>('public.lesson_scores($1, $2::uuid)', [code, sec])
  const state = () => one<{ ask_number?: boolean; q_key: string | null }>('public.lesson_room_state($1)', [code])

  beforeAll(async () => {
    db = new PGlite()
    await db.exec('create role anon; create role authenticated;')
    await db.exec(sql('0001_lesson_voting.sql'))
    await db.exec(sql('0003_lesson_fill.sql'))
    // a revealed question from before 0007: closed_at is filled in by the column default
    const old = await one<{ code: string; secret: string }>('public.lesson_create_room()')
    await db.query('select public.lesson_set_question($1, $2::uuid, $3, $4)', [old.code, old.secret, 'd7', 'x'])
    await db.query('select public.lesson_reveal($1, $2::uuid, $3)', [old.code, old.secret, 'd7'])
    await db.exec(sql('0007_lesson_student_number.sql'))
    const room = await one<{ code: string; secret: string }>('public.lesson_create_room()')
    code = room.code
    secret = room.secret
  }, 60_000)

  it('is safe to run again', async () => {
    await db.exec(sql('0007_lesson_student_number.sql'))
    await db.exec(sql('0007_lesson_student_number.sql'))
  })

  it('keeps the new table closed: RLS on, no policies, no grants', async () => {
    const t = await db.query<{ rls: boolean }>("select relrowsecurity as rls from pg_class where relname = 'lesson_students'")
    expect(t.rows[0].rls).toBe(true)
    expect((await db.query("select 1 from pg_policies where tablename = 'lesson_students'")).rows).toHaveLength(0)
    const g = await db.query("select 1 from information_schema.role_table_grants where table_name = 'lesson_students' and grantee in ('anon', 'authenticated', 'PUBLIC')")
    expect(g.rows).toHaveLength(0)
  })

  it('a room does not ask by default; a phone number is then refused as not asked', async () => {
    expect((await state()).ask_number).toBe(false)
    expect(await give(TOKEN(1), '20260001')).toBe('not_asked')
  })

  it('only the room secret switches it on', async () => {
    expect(await ask(true, WRONG)).toBe('unknown')
    expect(await ask(true)).toBe('ok')
    expect((await state()).ask_number).toBe(true)
  })

  it('a number: spaces dropped, the NOVA shape only', async () => {
    expect(await give(TOKEN(1), '2026 0001')).toBe('ok')
    expect(await give(TOKEN(1), '20260001')).toBe('ok') // the same again
    expect(await give(TOKEN(2), '1234')).toBe('invalid')
    expect(await give(TOKEN(2), '19260001')).toBe('invalid')
    expect(await give(TOKEN(2), "20260001'; drop table x;--")).toBe('invalid')
    expect(await give(TOKEN(2), '20260002', 'ZZZZZ')).toBe('unknown')
  })

  it('can be changed until the first answer, then it is locked', async () => {
    expect(await give(TOKEN(1), '20260011')).toBe('ok')
    expect(await give(TOKEN(1), '20260001')).toBe('ok')
    await go('d7')
    expect(await vote(TOKEN(1), 'd7', 'B')).toBe('ok')
    expect(await give(TOKEN(1), '20260099')).toBe('locked')
    expect(await give(TOKEN(1), '20260001')).toBe('ok')
  })

  it('scores: null for a wrong secret; the phone sees no number anywhere', async () => {
    expect(await scores(WRONG)).toBeNull()
    expect(JSON.stringify(await state())).not.toContain('20260001')
    const summary = await one<unknown>('public.lesson_room_summary($1)', [code]).catch(() => null)
    expect(JSON.stringify(summary)).not.toContain('20260001')
  })

  it('a whole lesson end to end: last vote before reveal, a fill, a late joiner, one number on two phones', async () => {
    // TOKEN(1) is 20260001 and voted B on d7; now it changes its mind before the reveal
    expect(await give(TOKEN(2), '20260002')).toBe('ok')
    expect(await vote(TOKEN(1), 'd7', 'A')).toBe('ok')
    expect(await vote(TOKEN(1), 'd7', 'B')).toBe('ok')
    expect(await vote(TOKEN(2), 'd7', 'C')).toBe('ok')
    expect(await reveal('d7')).toBe('ok')
    expect(await vote(TOKEN(1), 'd7', 'D')).toBe('closed') // after Reveal nothing changes
    await go('f3')
    expect(await fill(TOKEN(1), 'f3', ['where', 'order by'])).toBe('ok')
    // a late joiner, and the same number on a second phone
    expect(await give(TOKEN(3), '20260003')).toBe('ok')
    expect(await give(TOKEN(4), '20260002')).toBe('ok')
    expect(await fill(TOKEN(4), 'f3', ['WHERE', 'GROUP BY'])).toBe('ok')
    expect(await reveal('f3')).toBe('ok')

    const data = parseScores(await scores(), 'number')!
    expect(data.askNumber).toBe(true)
    expect(Object.keys(data.closed).sort()).toEqual(['d7', 'f3'])
    expect(data.devices.map((d) => [d.device, d.number])).toEqual([[1, '20260001'], [2, '20260002'], [3, '20260003'], [4, '20260002']])
    expect(JSON.stringify(data)).not.toMatch(/00000000-0000-4000/) // no tokens leave

    const items: ResultItem[] = [
      { step: 1, key: 'd7', text: '', right: 'B' },
      { step: 2, key: 'f3', text: '', fill: [['WHERE'], ['ORDER BY']] },
    ]
    const rows = computeScores(items, data, 'number')
    expect(rows.map((r) => [r.number, r.steps, r.devices])).toEqual([
      ['20260001', [true, true], 1],
      ['20260002', [false, false], 2],
      ['20260003', [null, false], 1],
    ])
  })

  it('numbers go with the room after 24 h', async () => {
    await db.query("update public.lesson_rooms set created_at = now() - interval '25 hours' where code = $1", [code])
    expect(await scores()).toBeNull()
    const other = await one<{ code: string; secret: string }>('public.lesson_create_room()')
    await ask(true, other.secret, other.code)
    await give(TOKEN(9), '20260009', other.code) // any phone giving a number clears the expired rooms
    const left = await db.query('select 1 from public.lesson_students where room = $1', [code])
    expect(left.rows).toHaveLength(0)
  })

  it('30 phones give numbers and vote at once', async () => {
    const r = await one<{ code: string; secret: string }>('public.lesson_create_room()')
    code = r.code
    secret = r.secret
    await ask(true)
    await go('d8')
    const tokens = Array.from({ length: 30 }, (_, i) => TOKEN(100 + i))
    const given = await Promise.all(tokens.map((t, i) => give(t, String(20260100 + i))))
    expect(given.every((x) => x === 'ok')).toBe(true)
    const votes = await Promise.all(tokens.map((t, i) => vote(t, 'd8', 'ABCD'[i % 4])))
    expect(votes.every((x) => x === 'ok')).toBe(true)
    const data = parseScores(await scores(), 'number')!
    expect(data.devices).toHaveLength(30)
    expect(new Set(data.devices.map((d) => d.number)).size).toBe(30)
  })
})
